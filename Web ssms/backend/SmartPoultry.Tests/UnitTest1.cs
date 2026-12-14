using Microsoft.EntityFrameworkCore;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class UntrackedSchemaTests
{
    [Fact]
    public async Task Untracked_nonempty_database_is_preserved_without_stamping_history()
    {
        await using var fixture = new DisposableSqlDatabase();
        await fixture.CreateAsync();
        await using var db = fixture.Open();
        await db.Database.ExecuteSqlRawAsync("CREATE TABLE FormerSystem (Id int PRIMARY KEY)");
        await Assert.ThrowsAsync<InvalidOperationException>(() => SafeSqlMigrationRunner.MigrateAsync(db));
        Assert.Empty(await db.Database.GetAppliedMigrationsAsync());
        Assert.Equal(1, await db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM sys.tables WHERE name='FormerSystem'").SingleAsync());
    }
}
