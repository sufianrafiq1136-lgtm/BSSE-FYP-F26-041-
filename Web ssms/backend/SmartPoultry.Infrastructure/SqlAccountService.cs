using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Infrastructure;

public sealed class SqlAccountService(SqlPlatformDbContext db, UserManager<SqlUser> users, IPasswordResetService reset) : IAccountService
{
    private static UserProfile Profile(SqlUser u) => new UserProfile(u.Uid, u.FullName, u.Email, u.PhoneNumber,
        Enum.Parse<UserRole>(u.Role), u.PreferredLanguage, u.IsActive, u.MustChangePassword) { SessionVersion = u.SecurityStamp };

    internal static void Require(IdentityResult result)
    {
        if (result.Succeeded) return;
        var errors = result.Errors.ToArray();
        var code = errors.Any(e => e.Code == "DuplicateUserName") ? "account_exists" : "validation_error";
        throw new DomainRuleException(code, string.Join(" ", errors.Select(e => e.Description)));
    }

    private async Task<SqlUser> CreateAsync(string name, string email, string? phone, UserRole role, string? password)
    {
        if (!Enum.IsDefined(role) || role == UserRole.SuperAdmin || !System.Net.Mail.MailAddress.TryCreate(email, out var address)
            || address.Address != email.Trim() || email.Length > 254 || (phone?.Length ?? 0) > 40)
            throw new DomainRuleException("validation_error", "Choose a farm role and enter valid contact details.");
        var row = new SqlUser { Uid = Guid.NewGuid().ToString("N"), FullName = InputRules.Required(name,"Name",120),
            Email = email.Trim(), PhoneNumber = string.IsNullOrWhiteSpace(phone) ? null : phone.Trim(), Role = role.ToString(),
            IsActive = true, MustChangePassword = password == null, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        if (password != null)
        {
            if (password.Length != 6 || !password.All(char.IsAsciiDigit))
                throw new DomainRuleException("validation_error", "Enter exactly 6 digits for your password.");
            row.PasswordHash = users.PasswordHasher.HashPassword(row, password);
        }
        Require(await users.CreateAsync(row));
        return row;
    }

    public async Task<UserProfile> RegisterOwnerAsync(string fullName,string email,string? phoneNumber,string password,CancellationToken ct)
        => Profile(await CreateAsync(fullName,email,phoneNumber,UserRole.FarmOwner,password));

    public async Task<UserProfile?> AuthenticateAsync(string email,string password,CancellationToken ct)
    {
        var row = await users.FindByNameAsync(email.Trim());
        if (row == null || !row.IsActive || row.MustChangePassword || string.IsNullOrEmpty(row.PasswordHash)
            || !await users.CheckPasswordAsync(row,password)) return null;
        return Profile(row);
    }
    public async Task<UserProfile> CreateManagedUserAsync(string fullName,string email,string? phoneNumber,UserRole role,CancellationToken ct)
    {
        var user = await CreateAsync(fullName,email,phoneNumber,role,null);
        await reset.RequestAsync(user.Email,ct);
        return Profile(user);
    }
    public async Task<UserProfile> ProvisionTeamMemberAsync(string farmId,string fullName,string email,string phoneNumber,UserRole role,string assignedBy,CancellationToken ct)
    {
        if (role is not (UserRole.FarmManager or UserRole.FarmStaff)) throw new DomainRuleException("validation_error","Choose manager or staff.");
        await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        if (!await db.Farms.AnyAsync(f => f.Id == farmId && f.IsActive,ct)) throw new DomainRuleException("conflict","Choose an active farm.");
        var user = await CreateAsync(fullName,email,phoneNumber,role,null);
        db.ManagerAssignments.Add(new SqlFarmManagerAssignment { Id = farmId+"_"+user.Uid, FarmId=farmId, ManagerUid=user.Uid,
            AssignedBy=assignedBy, AssignedAt=DateTime.UtcNow, IsActive=true });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        await reset.RequestAsync(user.Email,ct);
        return Profile(user);
    }
    public async Task<UserProfile> ChangePasswordAsync(string uid,string currentPassword,string newPassword,CancellationToken ct)
    {
        var row = await users.FindByIdAsync(uid) ?? throw new DomainRuleException("not_found","Account unavailable.");
        Require(await users.ChangePasswordAsync(row,currentPassword,newPassword));
        return Profile(row);
    }
    public async Task<IReadOnlyList<UserProfile>> ListUsersAsync(CancellationToken ct)
        => (await db.Users.AsNoTracking().OrderBy(u=>u.FullName).ToListAsync(ct)).Select(Profile).ToArray();
    public async Task<Page<UserProfile>> SearchUsersAsync(string? search,string? role,bool? active,int page,int size,CancellationToken ct)
    {
        var query = db.Users.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query=query.Where(u=>u.FullName.Contains(term) || u.Email.Contains(term) || (u.PhoneNumber!=null && u.PhoneNumber.Contains(term)));
        }
        if (!string.IsNullOrWhiteSpace(role)) query=query.Where(u=>u.Role==role);
        if (active.HasValue) query=query.Where(u=>u.IsActive==active.Value);
        var count=await query.CountAsync(ct);
        page=Math.Clamp(page,1,Math.Max(1,(int)Math.Ceiling(count/(double)size)));
        var rows=await query.OrderBy(u=>u.FullName).ThenBy(u=>u.Uid).Skip((page-1)*size).Take(size).ToListAsync(ct);
        return new(rows.Select(Profile).ToArray(),page,size,count);
    }
    public async Task<UserProfile> EditMemberContactAsync(string actor,string farmId,string member,string name,string? phone,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var memberships=from a in db.ManagerAssignments join f in db.Farms on a.FarmId equals f.Id
                        where a.ManagerUid==member && a.IsActive select new {f.Id,f.OwnerId,f.IsActive};
        if(!await memberships.AnyAsync(m=>m.Id==farmId && m.IsActive,ct))
            throw new DomainRuleException("conflict","Choose an active farm membership.");
        var admin=await db.Users.AnyAsync(u=>u.Uid==actor && u.Role=="SuperAdmin" && u.IsActive,ct);
        if(!admin && await memberships.AnyAsync(m=>m.OwnerId!=actor,ct))
            throw new DomainRuleException("forbidden","An administrator manages contact details for members shared by different owners.");
        var row=await db.Users.SingleAsync(u=>u.Uid==member,ct);
        if(row.Role is not ("FarmManager" or "FarmStaff"))throw new DomainRuleException("conflict","Choose a farm team member.");
        await UpdateContact(row,name,phone,ct);
        Require(await users.UpdateAsync(row));
        await tx.CommitAsync(ct);
        return Profile(row);
    }
    private async Task UpdateContact(SqlUser row,string name,string? phone,CancellationToken ct)
    {
        if((phone?.Length??0)>40)throw new DomainRuleException("validation_error","Phone must be at most 40 characters.");
        row.FullName=InputRules.Required(name,"Name",120);
        row.PhoneNumber=string.IsNullOrWhiteSpace(phone)?null:phone.Trim();
        if(row.PhoneNumber!=null && await db.Users.AnyAsync(u=>u.Uid!=row.Uid && u.PhoneNumber==row.PhoneNumber,ct))
            throw new DomainRuleException("conflict","This phone number is already registered.");
    }
    public async Task<UserProfile> EditManagedUserAsync(string uid,string name,string? phone,UserRole role,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var row=await db.Users.SingleOrDefaultAsync(u=>u.Uid==uid,ct) ?? throw new DomainRuleException("not_found","Account unavailable.");
        if (!Enum.IsDefined(role) || (phone?.Length??0)>40) throw new DomainRuleException("validation_error","Enter valid account details.");
        var changing = row.Role!=role.ToString();
        if(changing && (row.Role=="SuperAdmin" || role==UserRole.SuperAdmin ||
            await db.Farms.AnyAsync(f=>f.OwnerId==uid,ct) || await db.ManagerAssignments.AnyAsync(a=>a.ManagerUid==uid && a.IsActive,ct)))
            throw new DomainRuleException("conflict","Administrator roles are protected. Transfer owned farms and remove active memberships before changing a farm role.");
        await UpdateContact(row,name,phone,ct);
        row.Role=role.ToString();
        Require(changing ? await users.UpdateSecurityStampAsync(row) : await users.UpdateAsync(row));
        await tx.CommitAsync(ct);
        return Profile(row);
    }
    public async Task<UserProfile?> SetActiveAsync(string uid,bool active,CancellationToken ct)
    {
        var row = await db.Users.SingleOrDefaultAsync(u=>u.Uid==uid,ct);
        if (row == null) return null;
        if (row.IsActive != active) { row.IsActive=active; Require(await users.UpdateSecurityStampAsync(row)); }
        return Profile(row);
    }
}
