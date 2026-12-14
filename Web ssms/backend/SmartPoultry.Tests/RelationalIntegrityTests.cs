using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Domain;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class RelationalIntegrityTests
{
    [Fact]
    public async Task Archive_and_concurrent_flock_creation_preserve_the_parent_state()
    {
        await using var sql=new DisposableSqlDatabase();
        await sql.CreateAsync();
        await using var seed=sql.Open();
        await SafeSqlMigrationRunner.MigrateAsync(seed);
        var pilot=await PilotFixture.SeedAsync(seed);
        var today=DateOnly.FromDateTime(DateTime.UtcNow);
        using var gate=new Barrier(2);
        async Task<bool> Race(Func<SqlServerPlatformRepository,Task> mutation)
        {
            await using var writer=sql.Open();
            gate.SignalAndWait(TimeSpan.FromSeconds(15));
            try { await mutation(new(writer));return true;}
            catch(DomainRuleException ex) when(ex.Code is "invalid_shed" or "active_batch_exists"){return false;}
            catch(Exception ex) when(ex.GetBaseException() is SqlException {Number:1205}){return false;}
        }
        var outcomes=await Task.WhenAll(Task.Run(()=>Race(r=>r.ArchiveShedAsync(pilot.B,default))),
            Task.Run(()=>Race(r=>r.CreateBatchAsync(new(pilot.B.Id,"Race","Cobb",today,200,"Hatchery"),default))));
        Assert.Single(outcomes,ok=>ok);
        var active=await seed.Batches.AsNoTracking().AnyAsync(b=>b.ShedId==pilot.B.Id && b.Status=="Active");
        var status=await seed.Sheds.AsNoTracking().Where(s=>s.Id==pilot.B.Id).Select(s=>s.Status).SingleAsync();
        Assert.Equal(active?"Active":"Archived",status);
    }

    [Fact]
    public async Task Historical_counts_chronology_and_audit_match_scoped_SQL()
    {
        await using var sql=new DisposableSqlDatabase();
        await sql.CreateAsync();
        await using var db=sql.Open();
        await SafeSqlMigrationRunner.MigrateAsync(db);
        var pilot=await PilotFixture.SeedAsync(db);
        var repo=new SqlServerPlatformRepository(db);
        var rejected=await Assert.ThrowsAsync<DomainRuleException>(()=>repo.CreateDailyRecordAsync(
            new(pilot.Active.Id,pilot.Active.PlacementDate.AddDays(-1),0,0,0,0,null,null,null,null,null,null),"staff",default));
        Assert.Equal("historical_record_conflict",rejected.Code);
        var input=new BatchInput(pilot.A.Id,"Updated","Cobb",pilot.Active.PlacementDate,599,"Hatchery");
        rejected=await Assert.ThrowsAsync<DomainRuleException>(()=>repo.UpdateBatchAsync(pilot.Active,input,default));
        Assert.Equal("historical_record_conflict",rejected.Code);
        rejected=await Assert.ThrowsAsync<DomainRuleException>(()=>repo.UpdateShedAsync(pilot.A,new(pilot.North.Id,"House",597),default));
        Assert.Equal("capacity_exceeded",rejected.Code);
        var admin=await repo.GetDashboardAsync("admin",UserRole.SuperAdmin,default);
        Assert.Equal(await db.Users.CountAsync(),admin.TotalUsers);
        Assert.Equal(await db.Users.CountAsync(u=>u.Role=="FarmOwner"),admin.TotalOwners);
        Assert.Equal(await db.Users.CountAsync(u=>u.IsActive),admin.ActiveUsers);
        Assert.Equal(await db.Users.CountAsync(u=>!u.IsActive),admin.InactiveUsers);
        var south=await repo.GetDashboardAsync("owner2",UserRole.FarmOwner,default);
        Assert.Null(south.TodaysFeedKg);
        Assert.Null(south.TodaysMortality);
        Assert.Null(south.TotalUsers);
        var events=await repo.GetActivityAsync("owner1",UserRole.FarmOwner,default);
        Assert.Contains(events,e=>e.Action=="Flock completed");
        Assert.All(events,e=>Assert.Equal(pilot.North.Id,e.FarmId));
        Assert.DoesNotContain(await repo.GetActivityAsync("staff",UserRole.FarmStaff,default),e=>e.Action.Contains("Member"));
    }
}
