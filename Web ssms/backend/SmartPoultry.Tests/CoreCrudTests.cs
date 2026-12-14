using Microsoft.EntityFrameworkCore;
using SmartPoultry.Domain;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class CoreCrudTests
{
    [Fact]
    public async Task Farm_shed_and_flock_create_edit_archive_restore_and_filter_persist_in_SQL()
    {
        await using var sql=new DisposableSqlDatabase();
        await sql.CreateAsync();
        await using var db=sql.Open();
        await SafeSqlMigrationRunner.MigrateAsync(db);
        await PilotFixture.SeedAsync(db);
        var repo=new SqlServerPlatformRepository(db);
        var today=DateOnly.FromDateTime(DateTime.UtcNow);

        var farm=await repo.CreateFarmAsync(new("Pilot Layer Farm","North Road","CRUD acceptance","Test City","Layer"),"owner1",default);
        farm=await repo.UpdateFarmAsync(farm,new("Pilot Layer Farm Updated","North Road","Updated","Test City","Layer",null,"owner1"),default);
        Assert.Equal("Pilot Layer Farm Updated",farm.Name);
        await repo.ArchiveFarmAsync(farm,default);
        var archivedFarm=await repo.GetFarmAsync(farm.Id,default);
        Assert.False(archivedFarm!.IsActive);
        var archivedLayer=await repo.GetFarmPageAsync("admin",UserRole.SuperAdmin,1,20,"Test City",default,"Layer",false);
        Assert.Contains(archivedLayer.Items,x=>x.Id==farm.Id);
        await repo.ActivateFarmAsync(archivedFarm,default);

        var shed=await repo.CreateShedAsync(new(farm.Id,"Pilot Layer House",500),default);
        shed=await repo.UpdateShedAsync(shed,new(farm.Id,"Pilot Layer House Updated",600),default);
        Assert.Equal("Pilot Layer House Updated",shed.Name);
        var batch=await repo.CreateBatchAsync(new(shed.Id,"Pilot Layer Flock","Ross",today.AddDays(-2),200,"Test Hatchery",BirdType:"Layer"),default);
        batch=await repo.UpdateBatchAsync(batch,new(shed.Id,"Pilot Layer Flock Updated","Cobb",batch.PlacementDate,190,"Updated Hatchery",BirdType:"Layer"),default);
        Assert.Equal(190,batch.InitialBirdCount);
        var completed=await repo.CompleteBatchAsync(batch,today,default);
        var history=await repo.ListBatchesAsync("owner1",UserRole.FarmOwner,farm.Id,shed.Id,default);
        Assert.Contains(history,x=>x.Id==completed.Id&&x.Status==BatchStatus.Completed);
        var filteredHistory=await repo.ListBatchesAsync("owner1",UserRole.FarmOwner,farm.Id,shed.Id,default,"Pilot Layer Flock Updated","Completed");
        Assert.Single(filteredHistory);
        var filteredSheds=await repo.ListShedsAsync("owner1",UserRole.FarmOwner,farm.Id,default,"Pilot Layer House Updated","Active");
        Assert.Single(filteredSheds);

        await repo.ArchiveShedAsync(shed,default);
        var archivedShed=(await repo.ListShedsAsync("owner1",UserRole.FarmOwner,farm.Id,default)).Single(x=>x.Id==shed.Id);
        Assert.Equal(RecordStatus.Archived,archivedShed.Status);
        await repo.ActivateShedAsync(archivedShed,default);
        var restoredShed=(await repo.ListShedsAsync("owner1",UserRole.FarmOwner,farm.Id,default)).Single(x=>x.Id==shed.Id);
        Assert.Equal(RecordStatus.Active,restoredShed.Status);
    }
}
