using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace SmartPoultry.Infrastructure;

public sealed class SqlAuditEvent
{
    public long Id {get;set;}
    public DateTime OccurredAt {get;set;}
    public string Actor {get;set;}="";
    public string Action {get;set;}="";
    public string EntityId {get;set;}="";
    public string? FarmId {get;set;}
    public string? ShedId {get;set;}
    public string? Change {get;set;}
}

public sealed partial class SqlPlatformDbContext
{
    public DbSet<SqlAuditEvent> AuditEvents => Set<SqlAuditEvent>();

    public override async Task<int> SaveChangesAsync(CancellationToken ct=default)
    {
        var entries=ChangeTracker.Entries().Where(e=>e.State is EntityState.Added or EntityState.Modified).ToArray();
        foreach(var entry in entries)
        {
            var created=entry.State==EntityState.Added;
            (string Action,string Id,string? Farm,string? Shed,string? Change)? item=entry.Entity switch {
                SqlUser u when created => ("Account created",u.Uid,null,null,u.Role),
                SqlUser u when Changed(entry,"Role") => ("Role changed",u.Uid,null,null,Difference(entry,"Role")),
                SqlUser u when Changed(entry,"IsActive") => ("Account status changed",u.Uid,null,null,Difference(entry,"IsActive")),
                SqlUser u when Changed(entry,"SecurityStamp") => ("Account credentials renewed",u.Uid,null,null,null),
                SqlFarm f when created => ("Farm created",f.Id,f.Id,null,null),
                SqlFarm f when Changed(entry,"OwnerId") => ("Farm transferred",f.Id,f.Id,null,Difference(entry,"OwnerId")),
                SqlFarm f when Changed(entry,"IsActive") => (f.IsActive?"Farm restored":"Farm archived",f.Id,f.Id,null,null),
                SqlShed s when created => ("Shed created",s.Id,s.FarmId,s.Id,null),
                SqlShed s when Changed(entry,"Status") => ("Shed status changed",s.Id,s.FarmId,s.Id,Difference(entry,"Status")),
                SqlBatch b when created || Changed(entry,"Status") => (created?"Flock created":"Flock completed",b.Id,null,b.ShedId,null),
                SqlFarmManagerAssignment a => (a.IsActive?"Member assigned":"Membership removed",a.ManagerUid,a.FarmId,null,null),
                SqlShedGrant g => (g.IsActive?"Shed access granted":"Shed access removed",g.Uid,null,g.ShedId,null),
                _ => null
            };
            if(item is not {} change)continue;
            var farm=change.Farm;
            if(farm==null && change.Shed!=null)
                farm=await Sheds.AsNoTracking().Where(s=>s.Id==change.Shed).Select(s=>s.FarmId).FirstAsync(ct);
            AuditEvents.Add(new SqlAuditEvent{OccurredAt=DateTime.UtcNow,
                Actor=request?.HttpContext?.User.FindFirstValue(ClaimTypes.NameIdentifier)??"system",
                Action=change.Action,EntityId=change.Id,FarmId=farm,ShedId=change.Shed,Change=change.Change});
        }
        return await base.SaveChangesAsync(ct);
    }
    private static bool Changed(EntityEntry e,string field)=>e.Property(field).IsModified && !Equals(e.Property(field).OriginalValue,e.Property(field).CurrentValue);
    private static string Difference(EntityEntry e,string field)=>$"{e.Property(field).OriginalValue} → {e.Property(field).CurrentValue}";
}
