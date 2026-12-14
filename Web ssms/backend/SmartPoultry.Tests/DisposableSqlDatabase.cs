using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

// The caller cannot supply a connection string or a database name.
// Cleanup is enabled only after this instance independently creates its own catalog.
internal sealed class DisposableSqlDatabase : IAsyncDisposable
{
    private readonly string name = "SmartPoultry_Test_" + Guid.NewGuid().ToString("N");
    private bool created;

    private string Connection(string catalog) => new SqlConnectionStringBuilder
    {
        DataSource = "localhost", InitialCatalog = catalog, IntegratedSecurity = true,
        TrustServerCertificate = true, Pooling = false, ConnectTimeout = 8
    }.ConnectionString;

    public string ConnectionString => Connection(name);
    public SqlPlatformDbContext Open() => new(new DbContextOptionsBuilder<SqlPlatformDbContext>()
        .UseSqlServer(ConnectionString).Options);

    public async Task CreateAsync()
    {
        await using var server = new SqlConnection(Connection("master"));
        await server.OpenAsync();
        await using var command = server.CreateCommand();
        command.CommandText = $"CREATE DATABASE [{name}]";
        await command.ExecuteNonQueryAsync();
        created = true;
    }

    public async ValueTask DisposeAsync()
    {
        if (!created) return;
        await using var server = new SqlConnection(Connection("master"));
        await server.OpenAsync();
        await using var command = server.CreateCommand();
        command.CommandText = $"ALTER DATABASE [{name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{name}]";
        await command.ExecuteNonQueryAsync();
        created = false;
    }
}
