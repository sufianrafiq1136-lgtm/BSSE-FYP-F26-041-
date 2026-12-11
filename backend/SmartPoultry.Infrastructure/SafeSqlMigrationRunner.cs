using Microsoft.EntityFrameworkCore;

namespace SmartPoultry.Infrastructure;

public static class SafeSqlMigrationRunner
{
    private const string BaselineMigration = "20261209180744_BaselineSqlServer";

    public static async Task MigrateAsync(SqlPlatformDbContext db, CancellationToken cancellationToken = default)
    {
        await db.Database.OpenConnectionAsync(cancellationToken);
        try
        {
            var connection = db.Database.GetDbConnection();
            await using var command = connection.CreateCommand();
            command.CommandText = """
                SELECT
                    CASE WHEN OBJECT_ID(N'[dbo].[Users]', N'U') IS NOT NULL THEN 1 ELSE 0 END,
                    CASE WHEN OBJECT_ID(N'[dbo].[__EFMigrationsHistory]', N'U') IS NOT NULL THEN 1 ELSE 0 END,
                    CASE WHEN
                        OBJECT_ID(N'[dbo].[Farms]', N'U') IS NOT NULL AND
                        OBJECT_ID(N'[dbo].[Sheds]', N'U') IS NOT NULL AND
                        OBJECT_ID(N'[dbo].[EnvironmentReadings]', N'U') IS NOT NULL AND
                        OBJECT_ID(N'[dbo].[Batches]', N'U') IS NOT NULL AND
                        OBJECT_ID(N'[dbo].[FarmManagerAssignments]', N'U') IS NOT NULL
                    THEN 1 ELSE 0 END,
                    CASE WHEN
                        COL_LENGTH(N'dbo.Users', N'NormalizedEmail') IS NOT NULL AND
                        COL_LENGTH(N'dbo.Users', N'PasswordHash') IS NOT NULL AND
                        COL_LENGTH(N'dbo.Farms', N'OwnerId') IS NOT NULL AND
                        COL_LENGTH(N'dbo.Sheds', N'Capacity') IS NOT NULL AND
                        COL_LENGTH(N'dbo.Batches', N'InitialBirdCount') IS NOT NULL AND
                        COL_LENGTH(N'dbo.FarmManagerAssignments', N'ManagerUid') IS NOT NULL
                    THEN 1 ELSE 0 END,
                    CASE WHEN
                        EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.Users') AND name=N'IX_Users_NormalizedEmail' AND is_unique=1) AND
                        EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.Users') AND name=N'IX_Users_PhoneNumber' AND is_unique=1) AND
                        EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.Users') AND name=N'IX_Users_Role' AND is_unique=1) AND
                        EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.Batches') AND name=N'IX_Batches_ShedId' AND is_unique=1) AND
                        EXISTS(SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID(N'dbo.FarmManagerAssignments') AND name=N'IX_FarmManagerAssignments_FarmId_ManagerUid' AND is_unique=1)
                    THEN 1 ELSE 0 END;
                """;
            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            await reader.ReadAsync(cancellationToken);
            var hasUsers = reader.GetInt32(0) == 1;
            var hasHistory = reader.GetInt32(1) == 1;
            var hasAllBaselineTables = reader.GetInt32(2) == 1;
            var hasBaselineColumns = reader.GetInt32(3) == 1;
            var hasBaselineIndexes = reader.GetInt32(4) == 1;
            await reader.DisposeAsync();

            if (hasUsers && !hasHistory)
            {
                if (!hasAllBaselineTables || !hasBaselineColumns || !hasBaselineIndexes)
                    throw new InvalidOperationException("The existing SmartPoultry database does not match the reviewed SQL Server baseline. No migration was applied; inspect and back up the database before preparing a baseline migration.");

                command.CommandText = """
                    CREATE TABLE [dbo].[__EFMigrationsHistory] (
                        [MigrationId] nvarchar(150) NOT NULL CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY,
                        [ProductVersion] nvarchar(32) NOT NULL);
                    INSERT INTO [dbo].[__EFMigrationsHistory] ([MigrationId], [ProductVersion])
                    VALUES (@migrationId, N'10.0.14');
                    """;
                var parameter = command.CreateParameter();
                parameter.ParameterName = "@migrationId";
                parameter.Value = BaselineMigration;
                command.Parameters.Add(parameter);
                await command.ExecuteNonQueryAsync(cancellationToken);
            }
        }
        finally
        {
            await db.Database.CloseConnectionAsync();
        }

        await db.Database.MigrateAsync(cancellationToken);
    }
}
