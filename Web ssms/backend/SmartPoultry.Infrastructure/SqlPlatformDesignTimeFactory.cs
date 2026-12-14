using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SmartPoultry.Infrastructure;

public sealed class SqlPlatformDesignTimeFactory : IDesignTimeDbContextFactory<SqlPlatformDbContext>
{
    public SqlPlatformDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("SMARTPOULTRY_MIGRATIONS_CONNECTION")
            ?? throw new InvalidOperationException("Set SMARTPOULTRY_MIGRATIONS_CONNECTION explicitly before using EF tools.");
        return new(new DbContextOptionsBuilder<SqlPlatformDbContext>().UseSqlServer(connection).Options);
    }
}
