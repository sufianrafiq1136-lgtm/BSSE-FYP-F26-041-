using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace SmartPoultry.Infrastructure;

public sealed class SqlPlatformDesignTimeFactory : IDesignTimeDbContextFactory<SqlPlatformDbContext>
{
    public SqlPlatformDbContext CreateDbContext(string[] args)
    {
        var connection = Environment.GetEnvironmentVariable("SMARTPOULTRY_MIGRATIONS_CONNECTION") ??
            "Server=localhost;Database=SmartPoultry;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True";
        var options = new DbContextOptionsBuilder<SqlPlatformDbContext>().UseSqlServer(connection).Options;
        return new SqlPlatformDbContext(options);
    }
}
