using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class ProvisioningTests
{
    [Fact]
    public async Task Upgrade_from_baseline_preserves_account_id_and_farm_relationship()
    {
        await using var fixture = new DisposableSqlDatabase();
        await fixture.CreateAsync();
        await using var db = fixture.Open();
        await db.GetService<IMigrator>().MigrateAsync("20261209180744_BaselineSqlServer");
        await db.Database.ExecuteSqlRawAsync("""
            INSERT INTO Users (Uid,FullName,Email,NormalizedEmail,Role,PreferredLanguage,IsActive,MustChangePassword,PasswordHash,CreatedAt,UpdatedAt)
            VALUES ('fixture-owner','Test Owner','owner@example.invalid','OWNER@EXAMPLE.INVALID','FarmOwner','en',1,1,'',SYSUTCDATETIME(),SYSUTCDATETIME());
            INSERT INTO Farms (Id,Name,Location,OwnerId,Description,IsActive,CreatedAt,UpdatedAt)
            VALUES ('fixture-farm','Test Farm','Pilot','fixture-owner','',1,SYSUTCDATETIME(),SYSUTCDATETIME());
            """);
        await SafeSqlMigrationRunner.MigrateAsync(db);
        Assert.Equal("fixture-owner", (await db.Farms.SingleAsync()).OwnerId);
        Assert.Equal("fixture-farm", (await db.Farms.SingleAsync()).Id);
        Assert.Equal("fixture-owner", (await db.Users.SingleAsync()).Uid);
        Assert.Empty(await db.Database.GetPendingMigrationsAsync());
    }
}
