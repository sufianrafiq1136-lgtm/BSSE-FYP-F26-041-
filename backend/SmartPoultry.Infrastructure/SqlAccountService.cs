using Microsoft.EntityFrameworkCore;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Infrastructure;

public sealed class SqlAccountService(SqlPlatformDbContext db,IPlatformRepository repository) : IAccountService
{
    private static string Normalize(string email)=>email.Trim().ToUpperInvariant();
    private static UserProfile Profile(SqlUser x)=>new(x.Uid,x.FullName,x.Email,x.PhoneNumber,Enum.Parse<UserRole>(x.Role),x.PreferredLanguage,x.IsActive,x.MustChangePassword);
    private static void ValidatePassword(string value){if(value.Length is < 8 or > 128)throw new DomainRuleException("validation_error","Use a password between 8 and 128 characters.");}
    public async Task<UserProfile> RegisterOwnerAsync(string fullName,string email,string? phoneNumber,string password,bool bootstrapAdmin,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(fullName)||fullName.Trim().Length>120||string.IsNullOrWhiteSpace(email)||email.Trim().Length>254||!email.Contains('@')||(phoneNumber?.Length??0)>40)throw new DomainRuleException("validation_error","Provide a valid name, email and optional phone number.");ValidatePassword(password);
        var normalized=Normalize(email);if(await db.Users.AnyAsync(x=>x.NormalizedEmail==normalized,ct))throw new DomainRuleException("account_exists","An account with that email already exists.");
        var makeAdmin=bootstrapAdmin&&!await db.Users.AnyAsync(x=>x.Role==UserRole.SuperAdmin.ToString(),ct);
        var now=DateTime.UtcNow;var user=new SqlUser{Uid=Guid.NewGuid().ToString("N"),FullName=fullName.Trim(),Email=email.Trim(),NormalizedEmail=normalized,PhoneNumber=phoneNumber?.Trim(),Role=makeAdmin?UserRole.SuperAdmin.ToString():UserRole.FarmOwner.ToString(),PreferredLanguage="en",IsActive=true,CreatedAt=now,UpdatedAt=now,PasswordHash=PasswordHashing.Hash(password)};db.Users.Add(user);
        try{await db.SaveChangesAsync(ct);}catch(DbUpdateException){throw new DomainRuleException("account_exists","An account with that email already exists.");}return Profile(user);
    }
    public async Task<UserProfile?> AuthenticateAsync(string email,string password,CancellationToken ct)
    {var user=await db.Users.FirstOrDefaultAsync(x=>x.NormalizedEmail==Normalize(email),ct);if(user is null||!user.IsActive||string.IsNullOrEmpty(user.PasswordHash)||!PasswordHashing.Verify(user.PasswordHash,password))return null;return Profile(user);}
    public async Task<UserProfile> ProvisionTeamMemberAsync(string farmId,string fullName,string email,string phoneNumber,UserRole role,string assignedBy,string initialPassword,CancellationToken ct)
    {ValidatePassword(initialPassword);await using var tx=await db.Database.BeginTransactionAsync(ct);var user=await repository.CreateFarmTeamMemberAsync(farmId,Guid.NewGuid().ToString("N"),fullName,email,phoneNumber,role,assignedBy,ct);var row=await db.Users.FirstAsync(x=>x.Uid==user.Uid,ct);row.PasswordHash=PasswordHashing.Hash(initialPassword);row.UpdatedAt=DateTime.UtcNow;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Profile(row);}
    public async Task<UserProfile> CreateManagedUserAsync(string fullName,string email,string? phoneNumber,UserRole role,string initialPassword,CancellationToken ct)
    {if(role is not (UserRole.FarmOwner or UserRole.FarmManager or UserRole.FarmStaff))throw new DomainRuleException("validation_error","Choose a farm role.");ValidatePassword(initialPassword);if(string.IsNullOrWhiteSpace(fullName)||fullName.Trim().Length>120||string.IsNullOrWhiteSpace(email)||email.Length>254||!email.Contains('@'))throw new DomainRuleException("validation_error","Provide a valid name and email.");var normalized=Normalize(email);if(await db.Users.AnyAsync(x=>x.NormalizedEmail==normalized,ct))throw new DomainRuleException("account_exists","An account with that email already exists.");var now=DateTime.UtcNow;var row=new SqlUser{Uid=Guid.NewGuid().ToString("N"),FullName=fullName.Trim(),Email=email.Trim(),NormalizedEmail=normalized,PhoneNumber=phoneNumber?.Trim(),Role=role.ToString(),PreferredLanguage="en",IsActive=true,MustChangePassword=true,CreatedAt=now,UpdatedAt=now,PasswordHash=PasswordHashing.Hash(initialPassword)};db.Users.Add(row);try{await db.SaveChangesAsync(ct);}catch(DbUpdateException){throw new DomainRuleException("account_exists","An account with that email or phone already exists.");}return Profile(row);}
    public async Task<UserProfile> ChangePasswordAsync(string uid,string currentPassword,string newPassword,CancellationToken ct)
    {ValidatePassword(newPassword);var user=await db.Users.FirstOrDefaultAsync(x=>x.Uid==uid,ct)??throw new DomainRuleException("not_found","Account was not found.");if(!PasswordHashing.Verify(user.PasswordHash,currentPassword))throw new DomainRuleException("invalid_credentials","Current password is incorrect.");user.PasswordHash=PasswordHashing.Hash(newPassword);user.MustChangePassword=false;user.UpdatedAt=DateTime.UtcNow;await db.SaveChangesAsync(ct);return Profile(user);}
    public async Task<IReadOnlyList<UserProfile>> ListUsersAsync(CancellationToken ct)=>(await db.Users.AsNoTracking().OrderBy(x=>x.FullName).ToListAsync(ct)).Select(Profile).ToArray();
    public async Task<UserProfile?> SetActiveAsync(string uid,bool active,CancellationToken ct){var user=await db.Users.FirstOrDefaultAsync(x=>x.Uid==uid,ct);if(user is null)return null;user.IsActive=active;user.UpdatedAt=DateTime.UtcNow;await db.SaveChangesAsync(ct);return Profile(user);}
}
