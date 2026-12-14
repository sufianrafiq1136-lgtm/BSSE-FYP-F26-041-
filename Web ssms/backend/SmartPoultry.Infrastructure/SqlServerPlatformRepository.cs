using Microsoft.EntityFrameworkCore;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Infrastructure;

public sealed class SqlServerPlatformRepository(SqlPlatformDbContext db) : IPlatformRepository
{
    private static UserProfile UserOf(SqlUser x) => new(x.Uid,x.FullName,x.Email,x.PhoneNumber,Enum.Parse<UserRole>(x.Role),x.PreferredLanguage,x.IsActive,x.MustChangePassword);
    private static Farm Farm(SqlFarm x) => new(x.Id,x.Name,x.Location,x.City,x.ContactNumber,x.FarmType,x.OwnerId,x.Description,x.IsActive,x.CreatedAt,x.UpdatedAt);
    private static Shed Shed(SqlShed x) { var r=x.Readings.OrderByDescending(y=>y.RecordedAt).FirstOrDefault(); return new(x.Id,x.FarmId,x.Name,x.Capacity,x.ShedType,Enum.Parse<RecordStatus>(x.Status),x.CreatedAt,x.UpdatedAt,r is null?null:new(r.RecordedAt,new(r.TemperatureC,r.HumidityPercent,r.AmmoniaPpm,r.CarbonDioxidePpm,r.AirSpeedMps,r.LightLux))); }
    private static Batch Batch(SqlBatch x) => new(x.Id,x.ShedId,x.BatchCode,Enum.Parse<Breed>(x.Breed),x.PlacementDate,x.InitialBirdCount,x.BirdType,x.HatcheryName,x.HatcheryDetails,Enum.Parse<BatchStatus>(x.Status),x.CompletionDate,x.CreatedAt,x.UpdatedAt);
    private static DailyOperationalRecord Daily(SqlDailyOperationalRecord x) => new(x.Id,x.BatchId,x.RecordDate,x.OpeningBirdCount,x.Mortality,x.Culling,x.BirdsReceived,x.BirdsDispatched,x.FeedKg,x.WaterLitres,x.AverageWeightKg,x.TemperatureC,x.HumidityPercent,x.Notes,x.RecordedBy,x.CreatedAt);
    private static DateTime Now => DateTime.UtcNow;

    public async Task<UserProfile?> GetUserAsync(string uid,CancellationToken ct){var x=await db.Users.AsNoTracking().FirstOrDefaultAsync(x=>x.Uid==uid,ct);return x is null?null:UserOf(x);}
    public Task<UserProfile?> RestoreOwnerProfileFromFarmAsync(string uid,string email,string fullName,string? phoneNumber,CancellationToken ct) => Task.FromResult<UserProfile?>(null);
    public async Task RegisterFarmOwnerAsync(string uid,string fullName,string email,string? phoneNumber,CancellationToken ct)
    {
        if(await db.Users.AnyAsync(x=>x.Uid==uid||x.NormalizedEmail==email.Trim().ToUpperInvariant(),ct))throw new DomainRuleException("account_exists","An account with that email already exists.");
        var now=Now;db.Users.Add(new SqlUser{Uid=uid,FullName=fullName.Trim(),Email=email.Trim(),NormalizedEmail=email.Trim().ToUpperInvariant(),PhoneNumber=phoneNumber?.Trim(),Role=UserRole.FarmOwner.ToString(),PreferredLanguage="en",IsActive=true,CreatedAt=now,UpdatedAt=now});await db.SaveChangesAsync(ct);
    }
    public async Task<UserProfile> CreateFarmTeamMemberAsync(string farmId,string uid,string fullName,string email,string? phoneNumber,UserRole role,string assignedBy,CancellationToken ct)
    {
        if(role is not (UserRole.FarmManager or UserRole.FarmStaff))throw new DomainRuleException("validation_error","Choose Farm Manager or Farm Staff.");
        if(string.IsNullOrWhiteSpace(phoneNumber))throw new DomainRuleException("validation_error","A unique phone number is required for each team member.");
        var farm=await db.Farms.FirstOrDefaultAsync(x=>x.Id==farmId&&x.IsActive,ct);if(farm is null)throw new DomainRuleException("conflict","An archived or missing farm cannot receive a team member.");
        var phone=phoneNumber.Trim(); if(await db.Users.AnyAsync(x=>x.NormalizedEmail==email.Trim().ToUpperInvariant(),ct))throw new DomainRuleException("account_exists","An account with that email already exists.");
        if(await db.Users.AnyAsync(x=>x.PhoneNumber==phone,ct))throw new DomainRuleException("phone_exists","That phone number is already assigned to an account. Enter a unique number.");
        var now=Now;var user=new SqlUser{Uid=uid,FullName=fullName.Trim(),Email=email.Trim(),NormalizedEmail=email.Trim().ToUpperInvariant(),PhoneNumber=phone,Role=role.ToString(),PreferredLanguage="en",IsActive=true,MustChangePassword=true,CreatedAt=now,UpdatedAt=now};
        db.Users.Add(user);db.ManagerAssignments.Add(new SqlFarmManagerAssignment{Id=$"{farmId}_{uid}",FarmId=farmId,ManagerUid=uid,AssignedBy=assignedBy,AssignedAt=now,IsActive=true});
        try{await db.SaveChangesAsync(ct);}catch(DbUpdateException){throw new DomainRuleException("phone_exists","An account with that email or phone already exists.");}return UserOf(user);
    }
    public async Task<UserProfile> UpdateUserProfileAsync(string uid,string fullName,string? phoneNumber,string preferredLanguage,CancellationToken ct)
    {var x=await db.Users.FirstOrDefaultAsync(u=>u.Uid==uid,ct)??throw new DomainRuleException("not_found","User was not found.");var phoneNumberTrimmed=phoneNumber?.Trim();if(!string.IsNullOrEmpty(phoneNumberTrimmed)&&await db.Users.AnyAsync(u=>u.Uid!=uid&&u.PhoneNumber==phoneNumberTrimmed,ct))throw new DomainRuleException("phone_exists","That phone number is already assigned to an account.");x.FullName=fullName.Trim();x.PhoneNumber=phoneNumberTrimmed;x.PreferredLanguage=preferredLanguage;x.UpdatedAt=Now;await db.SaveChangesAsync(ct);return UserOf(x);}

    private async Task<List<SqlFarm>> VisibleFarmRows(string uid,UserRole role,CancellationToken ct)
    {
        if(role==UserRole.SuperAdmin)return await db.Farms.AsNoTracking().ToListAsync(ct);
        if(role==UserRole.FarmOwner)return await db.Farms.AsNoTracking().Where(x=>x.OwnerId==uid).ToListAsync(ct);
        var ids=await db.ManagerAssignments.AsNoTracking().Where(x=>x.ManagerUid==uid&&x.IsActive).Select(x=>x.FarmId).Distinct().ToListAsync(ct);
        return await db.Farms.AsNoTracking().Where(x=>ids.Contains(x.Id)).ToListAsync(ct);
    }
    private static IEnumerable<SqlFarm> Filter(IEnumerable<SqlFarm> rows,string? search)=>rows.Where(x=>string.IsNullOrWhiteSpace(search)||x.Name.Contains(search,StringComparison.OrdinalIgnoreCase)||x.Location.Contains(search,StringComparison.OrdinalIgnoreCase)||x.City.Contains(search,StringComparison.OrdinalIgnoreCase)).OrderBy(x=>x.Name);
    public async Task<Page<Farm>> GetFarmPageAsync(string uid,UserRole role,int page,int size,string? search,CancellationToken ct,string? farmType=null,bool? active=null)
    {
        var query=Filter(await VisibleFarmRows(uid,role,ct),search);
        if(!string.IsNullOrWhiteSpace(farmType))query=query.Where(x=>string.Equals(x.FarmType,farmType.Trim(),StringComparison.OrdinalIgnoreCase));
        if(active.HasValue)query=query.Where(x=>x.IsActive==active.Value);
        var rows=query.ToArray();return new(rows.Skip((page-1)*size).Take(size).Select(Farm).ToArray(),page,size,rows.Length);
    }
    public async Task<IReadOnlyList<Farm>> ListFarmsAsync(string uid,UserRole role,int page,int size,string? search,CancellationToken ct)=>(await GetFarmPageAsync(uid,role,page,size,search,ct)).Items;
    public async Task<int> CountFarmsAsync(string uid,UserRole role,string? search,CancellationToken ct)=>Filter(await VisibleFarmRows(uid,role,ct),search).Count();
    public async Task<Farm?> GetFarmAsync(string id,CancellationToken ct)=>await db.Farms.AsNoTracking().Where(x=>x.Id==id).Select(x=>new Farm(x.Id,x.Name,x.Location,x.City,x.ContactNumber,x.FarmType,x.OwnerId,x.Description,x.IsActive,x.CreatedAt,x.UpdatedAt)).FirstOrDefaultAsync(ct);
    public async Task<ShedsOverview> GetShedsOverviewAsync(string uid,UserRole role,CancellationToken ct)
    {var farms=await VisibleFarmRows(uid,role,ct);var ids=farms.Select(x=>x.Id).ToArray();var sheds=await VisibleSheds(uid,role).Include(x=>x.Readings).Where(x=>ids.Contains(x.FarmId)).ToListAsync(ct);var shedIds=sheds.Select(x=>x.Id).ToArray();var batches=await db.Batches.AsNoTracking().Where(x=>shedIds.Contains(x.ShedId)).ToListAsync(ct);return new(farms.OrderBy(x=>x.Name).Select(Farm).ToArray(),sheds.OrderBy(x=>x.Name).Select(Shed).ToArray(),batches.OrderByDescending(x=>x.CreatedAt).Select(Batch).ToArray());}
    public async Task<Farm> CreateFarmAsync(FarmInput input,string ownerId,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var n=Now;
        var x=new SqlFarm{Id=Guid.NewGuid().ToString("N"),Name=input.Name.Trim(),Location=input.Location.Trim(),City=input.City.Trim(),ContactNumber=input.ContactNumber?.Trim(),FarmType=input.FarmType,OwnerId=ownerId,Description=input.Description?.Trim()??"",IsActive=true,CreatedAt=n,UpdatedAt=n};db.Farms.Add(x);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Farm(x);
    }
    public async Task<Farm> UpdateFarmAsync(Farm farm,FarmInput input,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Farms.FirstAsync(a=>a.Id==farm.Id,ct);
        if(x.FarmType!=input.FarmType&&await db.Batches.AnyAsync(b=>b.Status=="Active"&&b.BirdType!=input.FarmType&&db.Sheds.Any(s=>s.Id==b.ShedId&&s.FarmId==farm.Id),ct))throw new DomainRuleException("active_batches_exist","Farm type cannot change while active batches use the current type.");
        if(!string.IsNullOrWhiteSpace(input.OwnerId)&&input.OwnerId!=x.OwnerId){if(!await db.Users.AnyAsync(u=>u.Uid==input.OwnerId&&u.Role==UserRole.FarmOwner.ToString()&&u.IsActive,ct))throw new DomainRuleException("invalid_owner","Choose an active Farm Owner account.");
        if(await db.ManagerAssignments.AnyAsync(a=>a.FarmId==farm.Id && a.IsActive,ct))throw new DomainRuleException("conflict","Review and revoke existing memberships before transferring this farm.");x.OwnerId=input.OwnerId;}x.Name=input.Name.Trim();x.Location=input.Location.Trim();x.City=input.City.Trim();x.ContactNumber=input.ContactNumber?.Trim();x.FarmType=input.FarmType;x.Description=input.Description?.Trim()??"";x.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Farm(x);
    }
    public async Task ArchiveFarmAsync(Farm farm,CancellationToken ct)
    {await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);var f=await db.Farms.FirstOrDefaultAsync(x=>x.Id==farm.Id,ct);if(f is null||!f.IsActive)throw new DomainRuleException("conflict","Farm is already archived or was changed.");var sheds=await db.Sheds.Where(x=>x.FarmId==farm.Id).ToListAsync(ct);var ids=sheds.Select(x=>x.Id).ToArray();if(await db.Batches.AnyAsync(x=>ids.Contains(x.ShedId)&&x.Status=="Active",ct))throw new DomainRuleException("active_batches_exist","Complete all active batches before archiving this farm.");f.IsActive=false;f.UpdatedAt=Now;foreach(var s in sheds){s.Status="Archived";s.UpdatedAt=Now;}await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);}
    public async Task ActivateFarmAsync(Farm farm,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var row=await db.Farms.FirstOrDefaultAsync(x=>x.Id==farm.Id,ct)??throw new DomainRuleException("not_found","Farm was not found.");row.IsActive=true;row.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    private IQueryable<SqlShed> VisibleSheds(string uid, UserRole role)
    {
        var query=db.Sheds.AsNoTracking();
        if(role==UserRole.SuperAdmin) return query;
        if(role==UserRole.FarmOwner) return query.Where(s=>db.Farms.Any(f=>f.Id==s.FarmId && f.OwnerId==uid));
        return query.Where(s=>db.ManagerAssignments.Any(a=>a.ManagerUid==uid && a.FarmId==s.FarmId && a.IsActive)
            && db.ShedGrants.Any(g=>g.Uid==uid && g.ShedId==s.Id && g.IsActive));
    }
    public Task<bool> CanSeeShedAsync(string uid,UserRole role,string shedId,CancellationToken ct)
        => VisibleSheds(uid,role).AnyAsync(s=>s.Id==shedId,ct);

    private IQueryable<SqlUser> EligibleMembers(string actor,UserRole role)
    {
        var team=db.Users.Where(u=>u.IsActive && (u.Role=="FarmStaff" || u.Role=="FarmManager"));
        if(role==UserRole.SuperAdmin) return team;
        return team.Where(u=>db.ManagerAssignments.Any(a=>a.ManagerUid==u.Uid && a.IsActive &&
            db.Farms.Any(f=>f.Id==a.FarmId && f.OwnerId==actor && f.IsActive)));
    }

    public async Task<TeamAssignments> TeamAssignmentsAsync(string farmId,string actor,UserRole role,CancellationToken ct)
    {
        var sheds=await db.Sheds.Where(s=>s.FarmId==farmId && s.Status=="Active")
            .OrderBy(s=>s.Name).Select(s=>new ShedOption(s.Id,s.Name)).ToListAsync(ct);
        var members=await (from a in db.ManagerAssignments join u in db.Users on a.ManagerUid equals u.Uid
            where a.FarmId==farmId orderby u.FullName select new { u.Uid,u.FullName,u.Role,AccountActive=u.IsActive,MembershipActive=a.IsActive }).ToListAsync(ct);
        var grants=await db.ShedGrants.Where(g=>g.IsActive && db.Sheds.Any(s=>s.Id==g.ShedId && s.FarmId==farmId)).ToListAsync(ct);
        var options=await EligibleMembers(actor,role).Where(u=>!db.ManagerAssignments.Any(a=>a.FarmId==farmId && a.ManagerUid==u.Uid && a.IsActive))
            .OrderBy(u=>u.FullName).Select(u=>new MemberOption(u.Uid,u.FullName,u.Role,u.IsActive)).ToListAsync(ct);
        return new(options,sheds,members.Select(u=>new MemberAssignment(new(u.Uid,u.FullName,u.Role,u.AccountActive),u.MembershipActive,
            grants.Where(g=>g.Uid==u.Uid).Select(g=>g.ShedId).ToArray())).ToArray());
    }

    public async Task SetShedAssignmentsAsync(string farmId,string member,string[] shedIds,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        if(!await db.ManagerAssignments.AnyAsync(a=>a.FarmId==farmId && a.ManagerUid==member && a.IsActive,ct) ||
            !await db.Users.AnyAsync(u=>u.Uid==member && u.IsActive && (u.Role=="FarmManager" || u.Role=="FarmStaff"),ct) ||
            !await db.Farms.AnyAsync(f=>f.Id==farmId && f.IsActive,ct))
            throw new DomainRuleException("conflict","Choose an active member of an active farm.");
        var wanted=shedIds.Distinct().ToArray();
        if(await db.Sheds.CountAsync(s=>s.FarmId==farmId && s.Status=="Active" && wanted.Contains(s.Id),ct)!=wanted.Length)
            throw new DomainRuleException("invalid_shed","Choose active sheds on this farm.");
        var current=await db.ShedGrants.Where(g=>g.Uid==member && db.Sheds.Any(s=>s.Id==g.ShedId && s.FarmId==farmId)).ToListAsync(ct);
        foreach(var grant in current) { var active=wanted.Contains(grant.ShedId); if(grant.IsActive!=active){grant.IsActive=active;grant.UpdatedAt=Now;} }
        foreach(var id in wanted.Except(current.Select(g=>g.ShedId))) db.ShedGrants.Add(new(){Uid=member,ShedId=id,IsActive=true,UpdatedAt=Now});
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    private async Task<HashSet<string>> AuthorizedFarmIds(string uid,UserRole role,CancellationToken ct)=> (await VisibleFarmRows(uid,role,ct)).Select(x=>x.Id).ToHashSet();
    public async Task<IReadOnlyList<Shed>> ListShedsAsync(string uid,UserRole role,string? farmId,CancellationToken ct,string? search=null,string? status=null)
    {
        var ids=await AuthorizedFarmIds(uid,role,ct);if(farmId is not null)ids.IntersectWith([farmId]);
        var query=VisibleSheds(uid,role).Include(x=>x.Readings).Where(x=>ids.Contains(x.FarmId));
        if(!string.IsNullOrWhiteSpace(search)){var term=search.Trim();query=query.Where(x=>x.Name.Contains(term));}
        if(!string.IsNullOrWhiteSpace(status))query=query.Where(x=>x.Status==status.Trim());
        return (await query.OrderBy(x=>x.Name).ToListAsync(ct)).Select(Shed).ToArray();
    }
    public async Task<Shed?> GetShedAsync(string id,CancellationToken ct){var x=await db.Sheds.AsNoTracking().Include(s=>s.Readings).FirstOrDefaultAsync(s=>s.Id==id,ct);return x is null?null:Shed(x);}
    public async Task<Shed> CreateShedAsync(ShedInput input,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        if(!await db.Farms.AnyAsync(x=>x.Id==input.FarmId&&x.IsActive,ct))throw new DomainRuleException("invalid_farm","The selected farm is missing or archived.");
        var n=Now;
        var x=new SqlShed{Id=Guid.NewGuid().ToString("N"),FarmId=input.FarmId,Name=input.Name.Trim(),Capacity=input.Capacity,ShedType=input.ShedType.Trim(),Status="Active",CreatedAt=n,UpdatedAt=n};db.Sheds.Add(x);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Shed(x);
    }
    public async Task<Shed> UpdateShedAsync(Shed shed,ShedInput input,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Sheds.Include(s=>s.Readings).FirstAsync(s=>s.Id==shed.Id,ct);
        var activeBatch=await db.Batches.FirstOrDefaultAsync(b=>b.ShedId==x.Id&&b.Status=="Active",ct);
        if(activeBatch is not null){var latest=await db.DailyOperationalRecords.Where(r=>r.BatchId==activeBatch.Id).OrderByDescending(r=>r.RecordDate).FirstOrDefaultAsync(ct);
        var current=latest is null?activeBatch.InitialBirdCount:latest.OpeningBirdCount+latest.BirdsReceived-latest.Mortality-latest.Culling-latest.BirdsDispatched;
        if(input.Capacity<current)throw new DomainRuleException("capacity_exceeded","Shed capacity cannot be lower than its current bird count.");}x.Name=input.Name.Trim();x.Capacity=input.Capacity;x.ShedType=input.ShedType.Trim();x.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Shed(x);
    }
    public async Task ArchiveShedAsync(Shed shed,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Sheds.FirstOrDefaultAsync(s=>s.Id==shed.Id,ct);
        if(x is null||x.Status!="Active")throw new DomainRuleException("conflict","Shed is already archived or was changed.");
        if(await db.Batches.AnyAsync(b=>b.ShedId==shed.Id&&b.Status=="Active",ct))throw new DomainRuleException("active_batch_exists","Complete the active batch before archiving this shed.");x.Status="Archived";x.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    public async Task ActivateShedAsync(Shed shed,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var row=await db.Sheds.FirstOrDefaultAsync(x=>x.Id==shed.Id,ct)??throw new DomainRuleException("not_found","Shed was not found.");
        if(!await db.Farms.AnyAsync(f=>f.Id==row.FarmId&&f.IsActive,ct))throw new DomainRuleException("conflict","Activate the farm before restoring this shed.");
        if(await db.Batches.AnyAsync(b=>b.ShedId==row.Id&&b.Status=="Active",ct))throw new DomainRuleException("active_batch_exists","Resolve the active batch before restoring this shed.");row.Status="Active";row.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    public async Task RecordEnvironmentAsync(Shed shed,EnvironmentInput input,string uid,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Sheds.FirstOrDefaultAsync(s=>s.Id==shed.Id&&s.Status=="Active",ct);
        if(x is null||!await db.Farms.AnyAsync(f=>f.Id==x.FarmId&&f.IsActive,ct))throw new DomainRuleException("conflict","Choose an active farm and shed.");
        var r=new SqlEnvironmentReading{ShedId=x.Id,RecordedAt=Now,TemperatureC=input.TemperatureC,HumidityPercent=input.HumidityPercent,AmmoniaPpm=input.AmmoniaPpm,CarbonDioxidePpm=input.CarbonDioxidePpm,AirSpeedMps=input.AirSpeedMps,LightLux=input.LightLux,RecordedBy=uid};db.EnvironmentReadings.Add(r);
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    public async Task<IReadOnlyList<Batch>> ListBatchesAsync(string uid,UserRole role,string? farmId,string? shedId,CancellationToken ct,string? search=null,string? status=null)
    {
        var sheds=await ListShedsAsync(uid,role,farmId,ct);var ids=sheds.Where(x=>shedId is null||x.Id==shedId).Select(x=>x.Id).ToArray();
        var query=db.Batches.AsNoTracking().Where(x=>ids.Contains(x.ShedId));
        if(!string.IsNullOrWhiteSpace(search)){var term=search.Trim();query=query.Where(x=>x.BatchCode.Contains(term)||x.Breed.Contains(term));}
        if(!string.IsNullOrWhiteSpace(status))query=query.Where(x=>x.Status==status.Trim());
        return (await query.OrderByDescending(x=>x.CreatedAt).ToListAsync(ct)).Select(Batch).ToArray();
    }
    public async Task<Batch?> GetBatchAsync(string id,CancellationToken ct){var x=await db.Batches.AsNoTracking().FirstOrDefaultAsync(b=>b.Id==id,ct);return x is null?null:Batch(x);}
    public async Task<Batch> CreateBatchAsync(BatchInput input,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var s=await db.Sheds.FirstOrDefaultAsync(x=>x.Id==input.ShedId&&x.Status=="Active",ct);
        if(s is null)throw new DomainRuleException("invalid_shed","The selected shed is missing or archived.");
        if(input.InitialBirdCount>s.Capacity)throw new DomainRuleException("capacity_exceeded","Initial bird count cannot exceed the shed capacity.");
        var farm=await db.Farms.FirstOrDefaultAsync(f=>f.Id==s.FarmId&&f.IsActive,ct);
        if(farm is null)throw new DomainRuleException("invalid_farm","The shed farm is missing or archived.");
        if(farm.FarmType!=input.BirdType)throw new DomainRuleException("invalid_bird_type","Batch bird type must match the farm type.");
        var n=Now;
        var x=new SqlBatch{Id=Guid.NewGuid().ToString("N"),ShedId=input.ShedId,BatchCode=input.BatchCode.Trim(),Breed=InputRules.ParseBreed(input.Breed).ToString(),BirdType=input.BirdType,HatcheryName=input.HatcheryName.Trim(),HatcheryDetails=input.HatcheryDetails.Trim(),PlacementDate=input.PlacementDate,InitialBirdCount=input.InitialBirdCount,Status="Active",CreatedAt=n,UpdatedAt=n};db.Batches.Add(x);try{await db.SaveChangesAsync(ct);}catch(DbUpdateException ex) when(ex.InnerException is Microsoft.Data.SqlClient.SqlException {Number:2601 or 2627} sql && sql.Message.Contains("IX_Batches_ShedId",StringComparison.Ordinal)){throw new DomainRuleException("active_batch_exists","This shed already has an active batch.");}await tx.CommitAsync(ct);
        return Batch(x);
    }
    public async Task<Batch> UpdateBatchAsync(Batch batch,BatchInput input,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Batches.FirstAsync(b=>b.Id==batch.Id,ct);
        if(x.Status!="Active")throw new DomainRuleException("conflict","Completed flocks cannot be edited.");
        var shed=await db.Sheds.FirstAsync(s=>s.Id==x.ShedId,ct);
        var farm=await db.Farms.FirstAsync(f=>f.Id==shed.FarmId,ct);
        if(input.BirdType!=farm.FarmType)throw new DomainRuleException("invalid_bird_type","Batch bird type must match the farm type.");
        var latest=await db.DailyOperationalRecords.Where(r=>r.BatchId==x.Id).OrderByDescending(r=>r.RecordDate).FirstOrDefaultAsync(ct);
        if(latest is not null && (x.InitialBirdCount!=input.InitialBirdCount || await db.DailyOperationalRecords.AnyAsync(r=>r.BatchId==x.Id && r.RecordDate<input.PlacementDate,ct)))
            throw new DomainRuleException("historical_record_conflict","Existing daily records require the original opening count and a placement date on or before the first entry.");
        var current=latest is null?x.InitialBirdCount:latest.OpeningBirdCount+latest.BirdsReceived-latest.Mortality-latest.Culling-latest.BirdsDispatched;
        if(input.InitialBirdCount>shed.Capacity||current>shed.Capacity)throw new DomainRuleException("capacity_exceeded","Bird count cannot exceed shed capacity.");x.BatchCode=input.BatchCode.Trim();x.Breed=InputRules.ParseBreed(input.Breed).ToString();x.BirdType=input.BirdType;x.HatcheryName=input.HatcheryName.Trim();x.HatcheryDetails=input.HatcheryDetails.Trim();x.PlacementDate=input.PlacementDate;x.InitialBirdCount=input.InitialBirdCount;x.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Batch(x);
    }
    public async Task<Batch> CompleteBatchAsync(Batch batch,DateOnly completionDate,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.Batches.FirstOrDefaultAsync(b=>b.Id==batch.Id,ct);
        if(x is null||x.Status!="Active")throw new DomainRuleException("conflict","Batch is already completed or no longer exists.");if(completionDate<x.PlacementDate || completionDate>DateOnly.FromDateTime(Now) || await db.DailyOperationalRecords.AnyAsync(r=>r.BatchId==x.Id && r.RecordDate>completionDate,ct))
            throw new DomainRuleException("historical_record_conflict","Completion must follow placement and recorded operations, and cannot be in the future.");
        x.Status="Completed";x.CompletionDate=completionDate;x.UpdatedAt=Now;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return Batch(x);
    }
    public async Task AssignManagerAsync(string farmId,string managerUid,string assignedBy,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        if(!await db.Farms.AnyAsync(f=>f.Id==farmId&&f.IsActive,ct))throw new DomainRuleException("conflict","An archived farm cannot receive a manager assignment.");
        var actor=await db.Users.SingleAsync(u=>u.Uid==assignedBy,ct);
        if(!await EligibleMembers(assignedBy,Enum.Parse<UserRole>(actor.Role)).AnyAsync(u=>u.Uid==managerUid,ct))throw new DomainRuleException("invalid_manager","Choose an eligible team member.");
        var id=$"{farmId}_{managerUid}";
        var x=await db.ManagerAssignments.FirstOrDefaultAsync(a=>a.Id==id,ct);
        if(x is null)db.ManagerAssignments.Add(new(){Id=id,FarmId=farmId,ManagerUid=managerUid,AssignedBy=assignedBy,AssignedAt=Now,IsActive=true});else{x.AssignedBy=assignedBy;x.AssignedAt=Now;x.IsActive=true;}await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    public async Task RemoveManagerAsync(string farmId,string managerUid,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var x=await db.ManagerAssignments.FirstOrDefaultAsync(a=>a.Id==$"{farmId}_{managerUid}",ct);
        if(x is not null){x.IsActive=false;
        var grants=await db.ShedGrants.Where(g=>g.Uid==managerUid && g.IsActive && db.Sheds.Any(s=>s.Id==g.ShedId && s.FarmId==farmId)).ToListAsync(ct);foreach(var grant in grants){grant.IsActive=false;grant.UpdatedAt=Now;}await db.SaveChangesAsync(ct);}await tx.CommitAsync(ct);
    }
    public async Task<IReadOnlyList<FarmManagerAssignment>> ListManagersAsync(string farmId,CancellationToken ct)=>(await db.ManagerAssignments.AsNoTracking().Where(x=>x.FarmId==farmId&&x.IsActive).ToListAsync(ct)).Select(x=>new FarmManagerAssignment(x.Id,x.FarmId,x.ManagerUid,x.AssignedBy,x.AssignedAt,x.IsActive)).ToArray();
    public async Task<IReadOnlyList<IssueView>> GetIssuesAsync(string uid,UserRole role,CancellationToken ct)
    {
        return await (from issue in db.Issues join shed in VisibleSheds(uid,role) on issue.ShedId equals shed.Id
                      orderby issue.Id descending select new IssueView(issue.Id,shed.Id,shed.Name,issue.Message,issue.CreatedAt)).Take(100).ToArrayAsync(ct);
    }
    public async Task ReportIssueAsync(string uid,UserRole role,IssueInput input,CancellationToken ct)
    {
        var message=InputRules.Required(input.Message,"Issue",800);
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        if(!await VisibleSheds(uid,role).AnyAsync(s=>s.Id==input.ShedId && s.Status=="Active" && db.Farms.Any(f=>f.Id==s.FarmId && f.IsActive),ct))
            throw new DomainRuleException("forbidden","Choose a permitted active shed.");
        db.Issues.Add(new(){ReportedBy=uid,ShedId=input.ShedId,Message=message,CreatedAt=Now});
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
    }
    public async Task<IReadOnlyList<ActivityEvent>> GetActivityAsync(string uid,UserRole role,CancellationToken ct)
    {
        var query=db.AuditEvents.AsNoTracking();
        if(role!=UserRole.SuperAdmin)
        {
            var owned=db.Farms.Where(f=>f.OwnerId==uid).Select(f=>f.Id);
            var sheds=VisibleSheds(uid,role).Select(s=>s.Id);
            query=role==UserRole.FarmOwner ? query.Where(e=>e.FarmId!=null && owned.Contains(e.FarmId)) :
                query.Where(e=>e.ShedId!=null && sheds.Contains(e.ShedId) && (e.Action=="Flock created" || e.Action=="Flock completed" || e.Action=="Shed status changed"));
        }
        return await query.OrderByDescending(e=>e.Id).Take(100)
            .Select(e=>new ActivityEvent(e.OccurredAt,e.Action,e.EntityId,role==UserRole.SuperAdmin?e.Actor:"",e.FarmId,e.ShedId,role==UserRole.SuperAdmin?e.Change:null)).ToArrayAsync(ct);
    }
    public async Task<DashboardSummary> GetDashboardAsync(string uid,UserRole role,CancellationToken ct)
    {
        var overview=await GetShedsOverviewAsync(uid,role,ct);var farms=overview.Farms.ToDictionary(x=>x.Id);
        var activeSheds=overview.Sheds.Where(x=>x.Status==RecordStatus.Active).ToArray();
        var environment=activeSheds.Where(x=>farms.TryGetValue(x.FarmId,out var farm)&&farm.IsActive)
            .Select(x=>new ShedEnvironment(x.Id,x.Name,farms[x.FarmId].Name,x.Environment)).OrderBy(x=>x.FarmName).ThenBy(x=>x.ShedName).ToArray();
        var activeBatches=overview.Batches.Where(x=>x.Status==BatchStatus.Active).ToArray();
        var batchIds=activeBatches.Select(x=>x.Id).ToArray();
        var records=await db.DailyOperationalRecords.AsNoTracking().Where(x=>batchIds.Contains(x.BatchId)).OrderByDescending(x=>x.RecordDate).ToListAsync(ct);
        var latest=records.GroupBy(x=>x.BatchId).Select(g=>g.First()).ToArray();
        var latestByBatch=latest.ToDictionary(x=>x.BatchId);
        var currentBirds=activeBatches.Sum(batch=>(long)(latestByBatch.TryGetValue(batch.Id,out var row)?row.OpeningBirdCount+row.BirdsReceived-row.Mortality-row.Culling-row.BirdsDispatched:batch.InitialBirdCount));
        var today=DateOnly.FromDateTime(DateTime.UtcNow);
        var todays=records.Where(x=>x.RecordDate==today).ToArray();
        var averageWeights=records.Where(x=>x.AverageWeightKg.HasValue).GroupBy(x=>x.BatchId).Select(g=>g.First().AverageWeightKg!.Value).ToArray();
        int? users=null,owners=null,active=null,inactive=null;
        if(role==UserRole.SuperAdmin){
            var totals=await db.Users.GroupBy(u=>1).Select(g=>new {Total=g.Count(),Owners=g.Count(u=>u.Role=="FarmOwner"),Active=g.Count(u=>u.IsActive)}).SingleOrDefaultAsync(ct);
            users=totals?.Total??0; owners=totals?.Owners??0; active=totals?.Active??0; inactive=users-active;
        }
        var farmIds=farms.Keys.ToArray();
        int? team=role==UserRole.FarmStaff ? null : await db.ManagerAssignments.Where(a=>a.IsActive && farmIds.Contains(a.FarmId) && db.Users.Any(u=>u.Uid==a.ManagerUid && u.IsActive)).Select(a=>a.ManagerUid).Distinct().CountAsync(ct);
        return new(farms.Count,overview.Sheds.Count,activeSheds.Length,activeBatches.Length,activeBatches.Sum(x=>(long)x.InitialBirdCount),currentBirds,
            todays.Length==0?null:todays.Sum(x=>x.Mortality),todays.Any(x=>x.FeedKg.HasValue)?todays.Sum(x=>x.FeedKg):null,averageWeights.Length==0?null:averageWeights.Average(),
            overview.Batches.OrderByDescending(x=>x.CreatedAt).Take(10).ToArray(),environment,users,owners,active,inactive,team);
    }

    public async Task<IReadOnlyList<DailyOperationalRecord>> ListDailyRecordsAsync(string uid,UserRole role,string? farmId,string? batchId,DateOnly? from,DateOnly? to,CancellationToken ct)
    {
        var farms=await AuthorizedFarmIds(uid,role,ct); if(farmId is not null)farms.IntersectWith([farmId]);
        var shedIds=await VisibleSheds(uid,role).Where(s=>farms.Contains(s.FarmId)).Select(s=>s.Id).ToListAsync(ct);
        var batches=await db.Batches.AsNoTracking().Where(b=>shedIds.Contains(b.ShedId)&&(batchId==null||b.Id==batchId)).Select(b=>b.Id).ToListAsync(ct);
        return (await db.DailyOperationalRecords.AsNoTracking().Where(r=>batches.Contains(r.BatchId)&&(!from.HasValue||r.RecordDate>=from)&&(!to.HasValue||r.RecordDate<=to)).OrderByDescending(r=>r.RecordDate).ThenBy(r=>r.BatchId).ToListAsync(ct)).Select(Daily).ToArray();
    }

    public async Task<DailyOperationalRecord> CreateDailyRecordAsync(DailyOperationalInput input,string uid,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var batch=await db.Batches.FirstOrDefaultAsync(b=>b.Id==input.BatchId&&b.Status=="Active",ct)??throw new DomainRuleException("invalid_batch","Choose an active batch.");
        var shed=await db.Sheds.FirstOrDefaultAsync(s=>s.Id==batch.ShedId&&s.Status=="Active",ct)??throw new DomainRuleException("invalid_shed","The batch shed is archived.");
        var farm=await db.Farms.FirstOrDefaultAsync(f=>f.Id==shed.FarmId&&f.IsActive,ct)??throw new DomainRuleException("invalid_farm","The batch farm is archived.");
        if(input.RecordDate<batch.PlacementDate)throw new DomainRuleException("historical_record_conflict","A daily record cannot precede placement.");
        var prior=await db.DailyOperationalRecords.Where(r=>r.BatchId==batch.Id&&r.RecordDate<input.RecordDate).OrderByDescending(r=>r.RecordDate).FirstOrDefaultAsync(ct);
        var opening=prior is null?batch.InitialBirdCount:prior.OpeningBirdCount+prior.BirdsReceived-prior.Mortality-prior.Culling-prior.BirdsDispatched;
        if(await db.DailyOperationalRecords.AnyAsync(r=>r.BatchId==batch.Id&&r.RecordDate==input.RecordDate,ct))throw new DomainRuleException("duplicate_record","A daily record already exists for this batch and date.");
        if(input.Mortality+input.Culling+input.BirdsDispatched>opening+input.BirdsReceived)throw new DomainRuleException("negative_birds","Bird count cannot fall below zero.");
        var later=await db.DailyOperationalRecords.Where(r=>r.BatchId==batch.Id&&r.RecordDate>input.RecordDate).OrderBy(r=>r.RecordDate).FirstOrDefaultAsync(ct);
        if(later is not null)throw new DomainRuleException("historical_record_conflict","Add records in date order so opening bird counts remain valid.");
        if(opening+input.BirdsReceived> shed.Capacity)throw new DomainRuleException("capacity_exceeded","Bird count cannot exceed shed capacity.");
        var row=new SqlDailyOperationalRecord{BatchId=batch.Id,RecordDate=input.RecordDate,OpeningBirdCount=opening,Mortality=input.Mortality,Culling=input.Culling,BirdsReceived=input.BirdsReceived,BirdsDispatched=input.BirdsDispatched,FeedKg=input.FeedKg,WaterLitres=input.WaterLitres,AverageWeightKg=input.AverageWeightKg,TemperatureC=input.TemperatureC,HumidityPercent=input.HumidityPercent,Notes=input.Notes?.Trim(),RecordedBy=uid,CreatedAt=Now};
        db.DailyOperationalRecords.Add(row);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);return Daily(row);
    }
}
