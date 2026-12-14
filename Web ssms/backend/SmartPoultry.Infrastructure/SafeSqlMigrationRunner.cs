using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;

namespace SmartPoultry.Infrastructure;

public static class SafeSqlMigrationRunner
{
    public static async Task MigrateAsync(SqlPlatformDbContext db, CancellationToken cancellationToken = default)
    {
        var creator = db.GetService<IRelationalDatabaseCreator>();
        if (await creator.ExistsAsync(cancellationToken) && await creator.HasTablesAsync(cancellationToken))
        {
            var applied = (await db.Database.GetAppliedMigrationsAsync(cancellationToken)).ToArray();
            var known = db.Database.GetMigrations().ToArray();
            if (applied.Length == 0 || !applied.SequenceEqual(known.Take(applied.Length)))
                throw new InvalidOperationException("Unrecognized database history. Restore a test copy and reconcile the schema before provisioning.");
        }
        await db.Database.MigrateAsync(cancellationToken);
    }
}
