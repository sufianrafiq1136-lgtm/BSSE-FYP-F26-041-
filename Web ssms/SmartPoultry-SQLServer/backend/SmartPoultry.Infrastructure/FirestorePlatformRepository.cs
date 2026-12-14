using Google.Cloud.Firestore;
using System.Security.Cryptography;
using System.Text;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Infrastructure;

public sealed class FirestorePlatformRepository(FirestoreDb db) : IPlatformRepository
{
    private CollectionReference C(string name) => db.Collection(name);
    private static DateTime Utc(DocumentSnapshot s, string key) => s.ContainsField(key) ? s.GetValue<Timestamp>(key).ToDateTime() : DateTime.UnixEpoch;
    private static string S(DocumentSnapshot s, string key, string fallback = "") => s.ContainsField(key) ? s.GetValue<string>(key) : fallback;
    private static int I(DocumentSnapshot s, string key) => s.ContainsField(key) ? s.GetValue<int>(key) : 0;
    private static bool B(DocumentSnapshot s, string key) => s.ContainsField(key) && s.GetValue<bool>(key);
    private static Farm FarmOf(DocumentSnapshot s) => new(s.Id, S(s,"name"), S(s,"location"), S(s,"ownerId"), S(s,"description"), B(s,"isActive"), Utc(s,"createdAt"), Utc(s,"updatedAt"));
    private static Shed ShedOf(DocumentSnapshot s) => new(s.Id, S(s,"farmId"), S(s,"name"), I(s,"capacity"), S(s,"shedType","EC Broiler"), Enum.TryParse<RecordStatus>(S(s,"status"),true,out var st)?st:RecordStatus.Active, Utc(s,"createdAt"), Utc(s,"updatedAt"), ReadingOf(s));
    private static ShedReading? ReadingOf(DocumentSnapshot shed)
    {
        if (!shed.TryGetValue<Dictionary<string, object>>("environment", out var fields) ||
            fields.GetValueOrDefault("recordedAt") is not Timestamp recordedAt) return null;
        double? Number(string key) => fields.GetValueOrDefault(key) switch
        {
            double d when double.IsFinite(d) => d, long n => n, _ => null
        };
        return new(recordedAt.ToDateTime(), new(Number("temperatureC"), Number("humidityPercent"),
            Number("ammoniaPpm"), Number("carbonDioxidePpm"), Number("airSpeedMps"), Number("lightLux")));
    }

    public async Task RecordEnvironmentAsync(Shed shed, EnvironmentInput input, string uid, CancellationToken ct)
    {
        var shedRef = C("sheds").Document(shed.Id);
        var entry = shedRef.Collection("environmentReadings").Document();
        var values = new Dictionary<string, object?>
        {
            ["temperatureC"] = input.TemperatureC, ["humidityPercent"] = input.HumidityPercent,
            ["ammoniaPpm"] = input.AmmoniaPpm, ["carbonDioxidePpm"] = input.CarbonDioxidePpm,
            ["airSpeedMps"] = input.AirSpeedMps, ["lightLux"] = input.LightLux,
            ["recordedAt"] = FieldValue.ServerTimestamp, ["recordedBy"] = uid
        };
        await db.RunTransactionAsync(async tx =>
        {
            var current = await tx.GetSnapshotAsync(shedRef, ct);
            var farm = await tx.GetSnapshotAsync(C("farms").Document(shed.FarmId), ct);
            if (!current.Exists || S(current,"status") != "Active" || !farm.Exists || !B(farm,"isActive"))
                throw new DomainRuleException("conflict", "Choose an active farm and shed.");
            tx.Create(entry, values);
            tx.Update(shedRef, "environment", values);
        }, cancellationToken: ct);
    }
    private static Batch BatchOf(DocumentSnapshot s) => new(s.Id, S(s,"shedId"), S(s,"batchCode"), Enum.TryParse<Breed>(S(s,"breed"),true,out var breed)?breed:Breed.Other, DateOnly.Parse(S(s,"placementDate")), I(s,"initialBirdCount"), Enum.TryParse<BatchStatus>(S(s,"status"),true,out var status)?status:BatchStatus.Active, s.ContainsField("completionDate") && !string.IsNullOrEmpty(S(s,"completionDate"))?DateOnly.Parse(S(s,"completionDate")):null, Utc(s,"createdAt"), Utc(s,"updatedAt"));

    public async Task<UserProfile?> GetUserAsync(string uid, CancellationToken ct)
    {
        var d = await C("users").Document(uid).GetSnapshotAsync(ct);
        if (!d.Exists) return null;
        return UserOf(d);
    }
    public async Task<UserProfile?> RestoreOwnerProfileFromFarmAsync(string uid,string email,string fullName,string? phoneNumber,CancellationToken ct)
    {
        var farms=await C("farms").WhereEqualTo("ownerId",uid).Limit(1).GetSnapshotAsync(ct);
        if(farms.Documents.Count==0)return null;

        var userRef=C("users").Document(uid);
        var name=string.IsNullOrWhiteSpace(fullName)?email.Split('@')[0]:fullName.Trim();
        if(name.Length>120)name=name[..120];
        var phone=phoneNumber?.Trim()??"";
        if(phone.Length>40)phone=phone[..40];
        var restored=new UserProfile(uid,name,email.Trim(),phone,UserRole.FarmOwner,"en",true);
        var data=new Dictionary<string,object>
        {
            ["uid"]=uid,["farmId"]=farms.Documents[0].Id,["fullName"]=name,["email"]=email.Trim(),
            ["phoneNumber"]=phone,["role"]=UserRole.FarmOwner.ToString(),["preferredLanguage"]="en",
            ["isActive"]=true,["createdAt"]=FieldValue.ServerTimestamp,["updatedAt"]=FieldValue.ServerTimestamp
        };
        return await db.RunTransactionAsync(async tx=>
        {
            var current=await tx.GetSnapshotAsync(userRef,ct);
            if(current.Exists)return UserOf(current);
            tx.Create(userRef,data);
            return restored;
        },cancellationToken:ct);
    }
    private static UserProfile UserOf(DocumentSnapshot d) => new(
        d.Id,S(d,"fullName"),S(d,"email"),S(d,"phoneNumber",null!),
        Enum.TryParse<UserRole>(S(d,"role"),true,out var role)?role:UserRole.FarmManager,
        S(d,"preferredLanguage","en"),B(d,"isActive"),B(d,"mustChangePassword"));
    public async Task RegisterFarmOwnerAsync(string uid, string fullName, string email, string? phoneNumber, CancellationToken ct)
    {
        var profile = C("users").Document(uid);
        await db.RunTransactionAsync(async tx =>
        {
            var existing = await tx.GetSnapshotAsync(profile, ct);
            if (existing.Exists)
                throw new DomainRuleException("account_exists", "This account is already set up.");
            tx.Create(profile, new Dictionary<string, object>
            {
                ["uid"] = uid, ["fullName"] = fullName.Trim(), ["email"] = email.Trim(),
                ["phoneNumber"] = phoneNumber?.Trim() ?? "", ["role"] = UserRole.FarmOwner.ToString(),
                ["preferredLanguage"] = "en", ["isActive"] = true,
                ["createdAt"] = FieldValue.ServerTimestamp, ["updatedAt"] = FieldValue.ServerTimestamp
            });
        }, cancellationToken: ct);
    }
    public async Task<UserProfile> CreateFarmTeamMemberAsync(string farmId,string uid,string fullName,string email,string? phoneNumber,UserRole role,string assignedBy,CancellationToken ct)
    {
        if(role is not (UserRole.FarmManager or UserRole.FarmStaff))throw new DomainRuleException("validation_error","Choose Farm Manager or Farm Staff.");
        if(string.IsNullOrWhiteSpace(phoneNumber))throw new DomainRuleException("validation_error","A unique phone number is required for each team member.");
        var normalizedPhone=phoneNumber.Trim();
        var existingPhone=await C("users").WhereEqualTo("phoneNumber",normalizedPhone).Limit(1).GetSnapshotAsync(ct);
        if(existingPhone.Documents.Count>0)throw new DomainRuleException("phone_exists","That phone number is already assigned to an account. Enter a unique number.");
        var phoneHash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(normalizedPhone))).ToLowerInvariant();
        var phoneRef=C("uniquePhoneNumbers").Document(phoneHash);
        var phoneValueRef=C("uniquePhoneNumbers").Document(normalizedPhone);
        var userRef=C("users").Document(uid); var farmRef=C("farms").Document(farmId); var assignmentRef=C("farmManagerAssignments").Document($"{farmId}_{uid}");
        await db.RunTransactionAsync(async tx=>
        {
            var farm=await tx.GetSnapshotAsync(farmRef,ct); var existing=await tx.GetSnapshotAsync(userRef,ct); var reservedPhone=await tx.GetSnapshotAsync(phoneRef,ct); var reservedPhoneValue=await tx.GetSnapshotAsync(phoneValueRef,ct);
            if(!farm.Exists||!B(farm,"isActive")) throw new DomainRuleException("conflict","An archived or missing farm cannot receive a team member.");
            if(existing.Exists) throw new DomainRuleException("account_exists","An application profile already exists for this Firebase account.");
            if(reservedPhone.Exists||reservedPhoneValue.Exists)throw new DomainRuleException("phone_exists","That phone number is already assigned to an account. Enter a unique number.");
            tx.Create(userRef,new Dictionary<string,object>{{"uid",uid},{"farmId",farmId},{"fullName",fullName.Trim()},{"email",email.Trim()},{"phoneNumber",normalizedPhone},{"role",role.ToString()},{"preferredLanguage","en"},{"isActive",true},{"mustChangePassword",true},{"createdAt",FieldValue.ServerTimestamp},{"updatedAt",FieldValue.ServerTimestamp}});
            tx.Create(assignmentRef,new Dictionary<string,object>{{"id",assignmentRef.Id},{"farmId",farmId},{"managerUid",uid},{"fullName",fullName.Trim()},{"email",email.Trim()},{"phoneNumber",normalizedPhone},{"role",role.ToString()},{"assignedBy",assignedBy},{"assignedAt",FieldValue.ServerTimestamp},{"isActive",true}});
            tx.Create(phoneRef,new Dictionary<string,object>{{"uid",uid},{"createdAt",FieldValue.ServerTimestamp}});
            tx.Create(phoneValueRef,new Dictionary<string,object>{{"uid",uid},{"phoneNumber",normalizedPhone},{"createdAt",FieldValue.ServerTimestamp}});
        },cancellationToken:ct);
        return new UserProfile(uid,fullName.Trim(),email.Trim(),normalizedPhone,role,"en",true,true);
    }
    public async Task<UserProfile> MarkPasswordChangedAsync(string uid,CancellationToken ct)
    {
        await C("users").Document(uid).UpdateAsync(new Dictionary<string,object>{{"mustChangePassword",false},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct);
        return (await GetUserAsync(uid,ct))!;
    }
    public async Task<UserProfile> UpdateUserProfileAsync(string uid,string fullName,string? phoneNumber,string preferredLanguage,CancellationToken ct)
    { var doc=C("users").Document(uid);await doc.UpdateAsync(new Dictionary<string,object>{{"fullName",fullName.Trim()},{"phoneNumber",phoneNumber?.Trim()??""},{"preferredLanguage",preferredLanguage},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct);return (await GetUserAsync(uid,ct))!; }

    private async Task<HashSet<string>> AuthorizedFarmIds(string uid, UserRole role, CancellationToken ct)
    {
        if (role == UserRole.SuperAdmin) return (await C("farms").GetSnapshotAsync(ct)).Documents.Select(x=>x.Id).ToHashSet();
        if (role == UserRole.FarmOwner) return (await C("farms").WhereEqualTo("ownerId",uid).GetSnapshotAsync(ct)).Documents.Select(x=>x.Id).ToHashSet();
        var assignments = await C("farmManagerAssignments").WhereEqualTo("managerUid",uid).WhereEqualTo("isActive",true).GetSnapshotAsync(ct);
        var ids = assignments.Documents.Select(x=>S(x,"farmId")).Where(x=>!string.IsNullOrEmpty(x)).Distinct().ToHashSet();
        if (ids.Count == 0) return ids;
        var farms=await Task.WhenAll(ids.Select(id=>C("farms").Document(id).GetSnapshotAsync(ct)));
        return farms.Where(x=>x.Exists).Select(x=>x.Id).ToHashSet();
    }

    private async Task<IReadOnlyList<Farm>> GetVisibleFarmsAsync(string uid,UserRole role,CancellationToken ct)
    {
        if(role==UserRole.SuperAdmin)
        {
            var all=await C("farms").GetSnapshotAsync(ct);
            return all.Documents.Select(FarmOf).ToArray();
        }
        if(role==UserRole.FarmOwner)
        {
            var owned=await C("farms").WhereEqualTo("ownerId",uid).GetSnapshotAsync(ct);
            return owned.Documents.Select(FarmOf).ToArray();
        }
        var ids=await AuthorizedFarmIds(uid,role,ct);
        var snapshots=await Task.WhenAll(ids.Select(id=>C("farms").Document(id).GetSnapshotAsync(ct)));
        return snapshots.Where(x=>x.Exists).Select(FarmOf).ToArray();
    }
    private static IEnumerable<Farm> FilterAndSortFarms(IEnumerable<Farm> farms,string? search) => farms
        .Where(x=>string.IsNullOrWhiteSpace(search)||x.Name.Contains(search,StringComparison.OrdinalIgnoreCase)||x.Location.Contains(search,StringComparison.OrdinalIgnoreCase))
        .OrderBy(x=>x.Name);

    public async Task<Page<Farm>> GetFarmPageAsync(string uid,UserRole role,int page,int size,string? search,CancellationToken ct)
    {
        var filtered=FilterAndSortFarms(await GetVisibleFarmsAsync(uid,role,ct),search).ToArray();
        return new Page<Farm>(filtered.Skip((page-1)*size).Take(size).ToArray(),page,size,filtered.Length);
    }
    public async Task<IReadOnlyList<Farm>> ListFarmsAsync(string uid, UserRole role, int page, int size, string? search, CancellationToken ct)
    {
        var filtered=FilterAndSortFarms(await GetVisibleFarmsAsync(uid,role,ct),search);
        return filtered.Skip((page-1)*size).Take(size).ToArray();
    }
    public async Task<int> CountFarmsAsync(string uid, UserRole role, string? search, CancellationToken ct) => FilterAndSortFarms(await GetVisibleFarmsAsync(uid,role,ct),search).Count();
    public async Task<Farm?> GetFarmAsync(string id, CancellationToken ct) { var d=await C("farms").Document(id).GetSnapshotAsync(ct); return d.Exists?FarmOf(d):null; }
    public async Task<ShedsOverview> GetShedsOverviewAsync(string uid,UserRole role,CancellationToken ct)
    {
        var farms=await GetVisibleFarmsAsync(uid,role,ct);
        var sheds=await ListShedsForFarmIdsAsync(farms.Select(x=>x.Id),ct);
        var batches=await ListBatchesForShedsAsync(sheds,ct);
        return new ShedsOverview(farms.OrderBy(x=>x.Name).ToArray(),sheds,batches);
    }
    public async Task<Farm> CreateFarmAsync(FarmInput input,string ownerId,CancellationToken ct)
    {
        var id=Guid.NewGuid().ToString("N"); var now=DateTime.UtcNow;
        var farm=new Farm(id,input.Name.Trim(),input.Location.Trim(),ownerId,input.Description?.Trim()??"",true,now,now);
        await C("farms").Document(id).SetAsync(new Dictionary<string,object>{{"id",id},{"name",farm.Name},{"location",farm.Location},{"ownerId",ownerId},{"description",farm.Description},{"isActive",true},{"createdAt",FieldValue.ServerTimestamp},{"updatedAt",FieldValue.ServerTimestamp}}, cancellationToken:ct);
        return farm;
    }
    public async Task<Farm> UpdateFarmAsync(Farm farm,FarmInput input,CancellationToken ct)
    { var updated=farm with{Name=input.Name.Trim(),Location=input.Location.Trim(),Description=input.Description?.Trim()??"",UpdatedAt=DateTime.UtcNow}; await C("farms").Document(farm.Id).UpdateAsync(new Dictionary<string,object>{{"name",updated.Name},{"location",updated.Location},{"description",updated.Description},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct); return updated; }
    public async Task ArchiveFarmAsync(Farm farm,CancellationToken ct)
    {
        await db.RunTransactionAsync(async tx=>
        {
            var farmRef=C("farms").Document(farm.Id);
            var f=await tx.GetSnapshotAsync(farmRef,ct);
            if(!f.Exists||!B(f,"isActive")) throw new DomainRuleException("conflict","Farm is already archived or was changed.");
            var sheds=await tx.GetSnapshotAsync(C("sheds").WhereEqualTo("farmId",farm.Id),ct);
            if(sheds.Documents.Count>499) throw new DomainRuleException("archive_limit","This farm has too many sheds to archive atomically. Contact a platform administrator.");
            foreach(var sh in sheds.Documents)
            {
                var active=await tx.GetSnapshotAsync(C("activeBatches").Document(sh.Id),ct);
                if(active.Exists) throw new DomainRuleException("active_batches_exist","Complete all active batches before archiving this farm.");
            }
            // Shed creation reads this farm in its own transaction, so archive and create serialize.
            tx.Update(farmRef,new Dictionary<string,object>{{"isActive",false},{"updatedAt",FieldValue.ServerTimestamp}});
            foreach(var sh in sheds.Documents)
                if(string.Equals(S(sh,"status"),"Active",StringComparison.OrdinalIgnoreCase))
                    tx.Update(sh.Reference,new Dictionary<string,object>{{"status","Archived"},{"updatedAt",FieldValue.ServerTimestamp}});
        },cancellationToken:ct);
    }

    private async Task<IReadOnlyList<Shed>> ListShedsForFarmIdsAsync(IEnumerable<string> farmIds,CancellationToken ct)
    {
        var ids=farmIds.Distinct().ToArray();if(ids.Length==0)return Array.Empty<Shed>();
        var queries=await Task.WhenAll(ids.Chunk(30).Select(chunk=>C("sheds").WhereIn("farmId",chunk).GetSnapshotAsync(ct)));
        return queries.SelectMany(q=>q.Documents).Select(ShedOf).OrderBy(x=>x.Name).ToArray();
    }
    private async Task<IReadOnlyList<Batch>> ListBatchesForShedsAsync(IEnumerable<Shed> sheds,CancellationToken ct)
    {
        var ids=sheds.Select(x=>x.Id).Distinct().ToArray();if(ids.Length==0)return Array.Empty<Batch>();
        var queries=await Task.WhenAll(ids.Chunk(30).Select(chunk=>C("batches").WhereIn("shedId",chunk).GetSnapshotAsync(ct)));
        return queries.SelectMany(q=>q.Documents).Select(BatchOf).OrderByDescending(x=>x.CreatedAt).ToArray();
    }
    public async Task<IReadOnlyList<Shed>> ListShedsAsync(string uid,UserRole role,string? farmId,CancellationToken ct)
    { var ids=await AuthorizedFarmIds(uid,role,ct); if(farmId!=null) ids.IntersectWith(new[]{farmId}); return await ListShedsForFarmIdsAsync(ids,ct); }
    public async Task<Shed?> GetShedAsync(string id,CancellationToken ct){var d=await C("sheds").Document(id).GetSnapshotAsync(ct);return d.Exists?ShedOf(d):null;}
    public async Task<Shed> CreateShedAsync(ShedInput input,CancellationToken ct){var id=Guid.NewGuid().ToString("N"); var now=DateTime.UtcNow; var s=new Shed(id,input.FarmId,input.Name.Trim(),input.Capacity,"EC Broiler",RecordStatus.Active,now,now); var farmRef=C("farms").Document(input.FarmId); var doc=C("sheds").Document(id); await db.RunTransactionAsync(async tx=>{var farm=await tx.GetSnapshotAsync(farmRef,ct);if(!farm.Exists||!B(farm,"isActive"))throw new DomainRuleException("invalid_farm","The selected farm is missing or archived.");tx.Create(doc,new Dictionary<string,object>{{"id",id},{"farmId",s.FarmId},{"name",s.Name},{"capacity",s.Capacity},{"shedType",s.ShedType},{"status","Active"},{"createdAt",FieldValue.ServerTimestamp},{"updatedAt",FieldValue.ServerTimestamp}});},cancellationToken:ct);return s;}
    public async Task<Shed> UpdateShedAsync(Shed shed,ShedInput input,CancellationToken ct){var s=shed with{Name=input.Name.Trim(),Capacity=input.Capacity,UpdatedAt=DateTime.UtcNow};await C("sheds").Document(shed.Id).UpdateAsync(new Dictionary<string,object>{{"name",s.Name},{"capacity",s.Capacity},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct);return s;}
    public async Task ArchiveShedAsync(Shed shed,CancellationToken ct){var guard=C("activeBatches").Document(shed.Id);var shedRef=C("sheds").Document(shed.Id);await db.RunTransactionAsync(async tx=>{var current=await tx.GetSnapshotAsync(shedRef,ct);if(!current.Exists||!string.Equals(S(current,"status"),"Active",StringComparison.OrdinalIgnoreCase))throw new DomainRuleException("conflict","Shed is already archived or was changed.");var active=await tx.GetSnapshotAsync(guard,ct);if(active.Exists)throw new DomainRuleException("active_batch_exists","Complete the active batch before archiving this shed.");tx.Update(shedRef,new Dictionary<string,object>{{"status","Archived"},{"updatedAt",FieldValue.ServerTimestamp}});},cancellationToken:ct);}

    public async Task<IReadOnlyList<Batch>> ListBatchesAsync(string uid,UserRole role,string? farmId,string? shedId,CancellationToken ct)
    { var sheds=await ListShedsAsync(uid,role,farmId,ct); if(shedId!=null)sheds=sheds.Where(x=>x.Id==shedId).ToArray();return await ListBatchesForShedsAsync(sheds,ct); }
    public async Task<Batch?> GetBatchAsync(string id,CancellationToken ct){var d=await C("batches").Document(id).GetSnapshotAsync(ct);return d.Exists?BatchOf(d):null;}
    public async Task<Batch> CreateBatchAsync(BatchInput input,CancellationToken ct)
    {
        var id=Guid.NewGuid().ToString("N");var now=DateTime.UtcNow;var batch=new Batch(id,input.ShedId,input.BatchCode.Trim(),InputRules.ParseBreed(input.Breed),input.PlacementDate,input.InitialBirdCount,BatchStatus.Active,null,now,now);
        var guard=C("activeBatches").Document(input.ShedId);var doc=C("batches").Document(id);
        await db.RunTransactionAsync(async tx=>{var current=await tx.GetSnapshotAsync(guard,ct);if(current.Exists)throw new DomainRuleException("active_batch_exists","This shed already has an active batch.");var shed=await tx.GetSnapshotAsync(C("sheds").Document(input.ShedId),ct);if(!shed.Exists||!string.Equals(S(shed,"status"),"Active",StringComparison.OrdinalIgnoreCase))throw new DomainRuleException("invalid_shed","The selected shed is missing or archived.");var farm=await tx.GetSnapshotAsync(C("farms").Document(S(shed,"farmId")),ct);if(!farm.Exists||!B(farm,"isActive"))throw new DomainRuleException("invalid_farm","The shed farm is missing or archived.");tx.Create(doc,new Dictionary<string,object>{{"id",id},{"shedId",batch.ShedId},{"batchCode",batch.BatchCode},{"breed",batch.Breed.ToString()},{"placementDate",batch.PlacementDate.ToString("yyyy-MM-dd")},{"initialBirdCount",batch.InitialBirdCount},{"status","Active"},{"completionDate",""},{"createdAt",FieldValue.ServerTimestamp},{"updatedAt",FieldValue.ServerTimestamp}});tx.Create(guard,new Dictionary<string,object>{{"batchId",id},{"createdAt",FieldValue.ServerTimestamp}});},cancellationToken:ct);
        return batch;
    }
    public async Task<Batch> UpdateBatchAsync(Batch batch,BatchInput input,CancellationToken ct){var updated=batch with{BatchCode=input.BatchCode.Trim(),Breed=InputRules.ParseBreed(input.Breed),PlacementDate=input.PlacementDate,InitialBirdCount=input.InitialBirdCount,UpdatedAt=DateTime.UtcNow};await C("batches").Document(batch.Id).UpdateAsync(new Dictionary<string,object>{{"batchCode",updated.BatchCode},{"breed",updated.Breed.ToString()},{"placementDate",updated.PlacementDate.ToString("yyyy-MM-dd")},{"initialBirdCount",updated.InitialBirdCount},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct);return updated;}
    public async Task<Batch> CompleteBatchAsync(Batch batch,DateOnly completionDate,CancellationToken ct){if(batch.Status!=BatchStatus.Active)throw new DomainRuleException("invalid_transition","Only an active batch can be completed.");var updated=batch with{Status=BatchStatus.Completed,CompletionDate=completionDate,UpdatedAt=DateTime.UtcNow};var doc=C("batches").Document(batch.Id);var guard=C("activeBatches").Document(batch.ShedId);await db.RunTransactionAsync(async tx=>{var current=await tx.GetSnapshotAsync(doc,ct);var active=await tx.GetSnapshotAsync(guard,ct);if(!current.Exists||!string.Equals(S(current,"status"),"Active",StringComparison.OrdinalIgnoreCase))throw new DomainRuleException("conflict","Batch is already completed or no longer exists.");tx.Update(doc,new Dictionary<string,object>{{"status","Completed"},{"completionDate",completionDate.ToString("yyyy-MM-dd")},{"updatedAt",FieldValue.ServerTimestamp}});if(active.Exists)tx.Delete(guard);},cancellationToken:ct);return updated;}

    public async Task AssignManagerAsync(string farmId,string managerUid,string assignedBy,CancellationToken ct)
    { var farmRef=C("farms").Document(farmId);var userRef=C("users").Document(managerUid);var id=$"{farmId}_{managerUid}";var assignment=C("farmManagerAssignments").Document(id);await db.RunTransactionAsync(async tx=>{var farm=await tx.GetSnapshotAsync(farmRef,ct);var user=await tx.GetSnapshotAsync(userRef,ct);if(!farm.Exists||!B(farm,"isActive"))throw new DomainRuleException("conflict","An archived farm cannot receive a manager assignment.");if(!user.Exists||!B(user,"isActive")||!string.Equals(S(user,"role"),UserRole.FarmManager.ToString(),StringComparison.OrdinalIgnoreCase))throw new DomainRuleException("invalid_manager","Choose an active farm manager account.");tx.Set(assignment,new Dictionary<string,object>{{"id",id},{"farmId",farmId},{"managerUid",managerUid},{"fullName",S(user,"fullName")},{"email",S(user,"email")},{"phoneNumber",S(user,"phoneNumber")},{"role",S(user,"role")},{"assignedBy",assignedBy},{"assignedAt",FieldValue.ServerTimestamp},{"isActive",true}});},cancellationToken:ct); }
    public async Task RemoveManagerAsync(string farmId,string managerUid,CancellationToken ct){var id=$"{farmId}_{managerUid}";await C("farmManagerAssignments").Document(id).UpdateAsync(new Dictionary<string,object>{{"isActive",false}},cancellationToken:ct);}
    public async Task<IReadOnlyList<FarmManagerAssignment>> ListManagersAsync(string farmId,CancellationToken ct){var q=await C("farmManagerAssignments").WhereEqualTo("farmId",farmId).WhereEqualTo("isActive",true).GetSnapshotAsync(ct);return q.Documents.Select(x=>new FarmManagerAssignment(x.Id,S(x,"farmId"),S(x,"managerUid"),S(x,"assignedBy"),Utc(x,"assignedAt"),B(x,"isActive"))).ToArray();}
    public async Task<DashboardSummary> GetDashboardAsync(string uid,UserRole role,CancellationToken ct)
    {
        var overview = await GetShedsOverviewAsync(uid, role, ct);
        var farms = overview.Farms.ToDictionary(f => f.Id);
        var activeSheds = overview.Sheds.Where(s => s.Status == RecordStatus.Active).ToArray();
        var readings = activeSheds.Where(s => farms[s.FarmId].IsActive)
            .Select(s => new ShedEnvironment(s.Id, s.Name, farms[s.FarmId].Name, s.Environment))
            .OrderBy(s => s.FarmName).ThenBy(s => s.ShedName).ToArray();
        var activeBatches = overview.Batches.Where(b => b.Status == BatchStatus.Active).ToArray();
        return new(farms.Count, overview.Sheds.Count, activeSheds.Length, activeBatches.Length,
            activeBatches.Sum(b => (long)b.InitialBirdCount), overview.Batches.OrderByDescending(b => b.CreatedAt).Take(10).ToArray(), readings);
    }
}
