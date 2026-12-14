IF OBJECT_ID(N'[__EFMigrationsHistory]') IS NULL
BEGIN
    CREATE TABLE [__EFMigrationsHistory] (
        [MigrationId] nvarchar(150) NOT NULL,
        [ProductVersion] nvarchar(32) NOT NULL,
        CONSTRAINT [PK___EFMigrationsHistory] PRIMARY KEY ([MigrationId])
    );
END;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [Users] (
        [Uid] nvarchar(64) NOT NULL,
        [FullName] nvarchar(120) NOT NULL,
        [Email] nvarchar(254) NOT NULL,
        [NormalizedEmail] nvarchar(254) NOT NULL,
        [PhoneNumber] nvarchar(40) NULL,
        [Role] nvarchar(24) NOT NULL,
        [PreferredLanguage] nvarchar(5) NOT NULL,
        [IsActive] bit NOT NULL,
        [MustChangePassword] bit NOT NULL,
        [PasswordHash] nvarchar(500) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Users] PRIMARY KEY ([Uid])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [Farms] (
        [Id] nvarchar(64) NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Location] nvarchar(200) NOT NULL,
        [OwnerId] nvarchar(64) NOT NULL,
        [Description] nvarchar(2000) NOT NULL,
        [IsActive] bit NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Farms] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Farms_Users_OwnerId] FOREIGN KEY ([OwnerId]) REFERENCES [Users] ([Uid]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [FarmManagerAssignments] (
        [Id] nvarchar(140) NOT NULL,
        [FarmId] nvarchar(64) NOT NULL,
        [ManagerUid] nvarchar(64) NOT NULL,
        [AssignedBy] nvarchar(64) NOT NULL,
        [AssignedAt] datetime2 NOT NULL,
        [IsActive] bit NOT NULL,
        CONSTRAINT [PK_FarmManagerAssignments] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_FarmManagerAssignments_Farms_FarmId] FOREIGN KEY ([FarmId]) REFERENCES [Farms] ([Id]) ON DELETE CASCADE,
        CONSTRAINT [FK_FarmManagerAssignments_Users_ManagerUid] FOREIGN KEY ([ManagerUid]) REFERENCES [Users] ([Uid]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [Sheds] (
        [Id] nvarchar(64) NOT NULL,
        [FarmId] nvarchar(64) NOT NULL,
        [Name] nvarchar(100) NOT NULL,
        [Capacity] int NOT NULL,
        [ShedType] nvarchar(40) NOT NULL,
        [Status] nvarchar(16) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Sheds] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Sheds_Farms_FarmId] FOREIGN KEY ([FarmId]) REFERENCES [Farms] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [Batches] (
        [Id] nvarchar(64) NOT NULL,
        [ShedId] nvarchar(64) NOT NULL,
        [BatchCode] nvarchar(80) NOT NULL,
        [Breed] nvarchar(20) NOT NULL,
        [PlacementDate] date NOT NULL,
        [InitialBirdCount] int NOT NULL,
        [Status] nvarchar(20) NOT NULL,
        [CompletionDate] date NULL,
        [CreatedAt] datetime2 NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_Batches] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_Batches_Sheds_ShedId] FOREIGN KEY ([ShedId]) REFERENCES [Sheds] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE TABLE [EnvironmentReadings] (
        [Id] bigint NOT NULL IDENTITY,
        [ShedId] nvarchar(64) NOT NULL,
        [RecordedAt] datetime2 NOT NULL,
        [TemperatureC] float NULL,
        [HumidityPercent] float NULL,
        [AmmoniaPpm] float NULL,
        [CarbonDioxidePpm] float NULL,
        [AirSpeedMps] float NULL,
        [LightLux] float NULL,
        [RecordedBy] nvarchar(64) NOT NULL,
        CONSTRAINT [PK_EnvironmentReadings] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_EnvironmentReadings_Sheds_ShedId] FOREIGN KEY ([ShedId]) REFERENCES [Sheds] ([Id]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Batches_ShedId] ON [Batches] ([ShedId]) WHERE [Status] = ''Active''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE INDEX [IX_EnvironmentReadings_ShedId_RecordedAt] ON [EnvironmentReadings] ([ShedId], [RecordedAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE UNIQUE INDEX [IX_FarmManagerAssignments_FarmId_ManagerUid] ON [FarmManagerAssignments] ([FarmId], [ManagerUid]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE INDEX [IX_FarmManagerAssignments_ManagerUid] ON [FarmManagerAssignments] ([ManagerUid]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE INDEX [IX_Farms_OwnerId] ON [Farms] ([OwnerId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE INDEX [IX_Sheds_FarmId] ON [Sheds] ([FarmId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    CREATE UNIQUE INDEX [IX_Users_NormalizedEmail] ON [Users] ([NormalizedEmail]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Users_PhoneNumber] ON [Users] ([PhoneNumber]) WHERE [PhoneNumber] IS NOT NULL AND [PhoneNumber] <> ''''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    EXEC(N'CREATE UNIQUE INDEX [IX_Users_Role] ON [Users] ([Role]) WHERE [Role] = ''SuperAdmin''');
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209180744_BaselineSqlServer'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209180744_BaselineSqlServer', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181045_AddDailyOperationalRecords'
)
BEGIN
    CREATE TABLE [DailyOperationalRecords] (
        [Id] bigint NOT NULL IDENTITY,
        [BatchId] nvarchar(64) NOT NULL,
        [RecordDate] date NOT NULL,
        [OpeningBirdCount] int NOT NULL,
        [Mortality] int NOT NULL,
        [Culling] int NOT NULL,
        [BirdsReceived] int NOT NULL,
        [BirdsDispatched] int NOT NULL,
        [FeedKg] decimal(12,3) NULL,
        [WaterLitres] decimal(12,3) NULL,
        [AverageWeightKg] decimal(10,4) NULL,
        [TemperatureC] float NULL,
        [HumidityPercent] float NULL,
        [Notes] nvarchar(1000) NULL,
        [RecordedBy] nvarchar(64) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_DailyOperationalRecords] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_DailyOperationalRecords_Batches_BatchId] FOREIGN KEY ([BatchId]) REFERENCES [Batches] ([Id]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181045_AddDailyOperationalRecords'
)
BEGIN
    CREATE UNIQUE INDEX [IX_DailyOperationalRecords_BatchId_RecordDate] ON [DailyOperationalRecords] ([BatchId], [RecordDate]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181045_AddDailyOperationalRecords'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209181045_AddDailyOperationalRecords', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181810_AddFarmClassificationAndHatchery'
)
BEGIN
    ALTER TABLE [Farms] ADD [City] nvarchar(100) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181810_AddFarmClassificationAndHatchery'
)
BEGIN
    ALTER TABLE [Farms] ADD [FarmType] nvarchar(16) NOT NULL DEFAULT N'Broiler';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181810_AddFarmClassificationAndHatchery'
)
BEGIN
    ALTER TABLE [Batches] ADD [HatcheryDetails] nvarchar(500) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181810_AddFarmClassificationAndHatchery'
)
BEGIN
    ALTER TABLE [Batches] ADD [HatcheryName] nvarchar(120) NOT NULL DEFAULT N'';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209181810_AddFarmClassificationAndHatchery'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209181810_AddFarmClassificationAndHatchery', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183032_AddPasswordResetTokens'
)
BEGIN
    CREATE TABLE [PasswordResets] (
        [Id] bigint NOT NULL IDENTITY,
        [Uid] nvarchar(64) NOT NULL,
        [TokenHash] nvarchar(64) NOT NULL,
        [ExpiresAt] datetime2 NOT NULL,
        [UsedAt] datetime2 NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_PasswordResets] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_PasswordResets_Users_Uid] FOREIGN KEY ([Uid]) REFERENCES [Users] ([Uid]) ON DELETE CASCADE
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183032_AddPasswordResetTokens'
)
BEGIN
    CREATE UNIQUE INDEX [IX_PasswordResets_TokenHash] ON [PasswordResets] ([TokenHash]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183032_AddPasswordResetTokens'
)
BEGIN
    CREATE INDEX [IX_PasswordResets_Uid] ON [PasswordResets] ([Uid]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183032_AddPasswordResetTokens'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209183032_AddPasswordResetTokens', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183812_AddFarmContactAndBatchType'
)
BEGIN
    ALTER TABLE [Farms] ADD [ContactNumber] nvarchar(40) NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183812_AddFarmContactAndBatchType'
)
BEGIN
    ALTER TABLE [Batches] ADD [BirdType] nvarchar(16) NOT NULL DEFAULT N'Broiler';
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261209183812_AddFarmContactAndBatchType'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261209183812_AddFarmContactAndBatchType', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212105627_AddAccountSessionVersion'
)
BEGIN
    ALTER TABLE [Users] ADD [SecurityStamp] uniqueidentifier NOT NULL DEFAULT (NEWID());
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212105627_AddAccountSessionVersion'
)
BEGIN
    ALTER TABLE [PasswordResets] ADD [IssuedStamp] uniqueidentifier NULL;
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212105627_AddAccountSessionVersion'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261212105627_AddAccountSessionVersion', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212110226_AddShedGrants'
)
BEGIN
    CREATE TABLE [ShedGrants] (
        [ShedId] nvarchar(64) NOT NULL,
        [Uid] nvarchar(64) NOT NULL,
        [IsActive] bit NOT NULL,
        [UpdatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_ShedGrants] PRIMARY KEY ([ShedId], [Uid]),
        CONSTRAINT [FK_ShedGrants_Sheds_ShedId] FOREIGN KEY ([ShedId]) REFERENCES [Sheds] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_ShedGrants_Users_Uid] FOREIGN KEY ([Uid]) REFERENCES [Users] ([Uid]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212110226_AddShedGrants'
)
BEGIN
    CREATE INDEX [IX_ShedGrants_Uid] ON [ShedGrants] ([Uid]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212110226_AddShedGrants'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261212110226_AddShedGrants', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212111006_AddAuditHistory'
)
BEGIN
    CREATE TABLE [AuditEvents] (
        [Id] bigint NOT NULL IDENTITY,
        [OccurredAt] datetime2 NOT NULL,
        [Actor] nvarchar(64) NOT NULL,
        [Action] nvarchar(64) NOT NULL,
        [EntityId] nvarchar(160) NOT NULL,
        [FarmId] nvarchar(64) NULL,
        [ShedId] nvarchar(64) NULL,
        [Change] nvarchar(512) NULL,
        CONSTRAINT [PK_AuditEvents] PRIMARY KEY ([Id])
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212111006_AddAuditHistory'
)
BEGIN
    CREATE INDEX [IX_AuditEvents_FarmId_OccurredAt] ON [AuditEvents] ([FarmId], [OccurredAt]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212111006_AddAuditHistory'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261212111006_AddAuditHistory', N'10.0.16');
END;

COMMIT;
GO

BEGIN TRANSACTION;
IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212113945_AddOperationalIssueReports'
)
BEGIN
    CREATE TABLE [OperationalIssues] (
        [Id] bigint NOT NULL IDENTITY,
        [ShedId] nvarchar(64) NOT NULL,
        [ReportedBy] nvarchar(64) NOT NULL,
        [Message] nvarchar(800) NOT NULL,
        [CreatedAt] datetime2 NOT NULL,
        CONSTRAINT [PK_OperationalIssues] PRIMARY KEY ([Id]),
        CONSTRAINT [FK_OperationalIssues_Sheds_ShedId] FOREIGN KEY ([ShedId]) REFERENCES [Sheds] ([Id]) ON DELETE NO ACTION,
        CONSTRAINT [FK_OperationalIssues_Users_ReportedBy] FOREIGN KEY ([ReportedBy]) REFERENCES [Users] ([Uid]) ON DELETE NO ACTION
    );
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212113945_AddOperationalIssueReports'
)
BEGIN
    CREATE INDEX [IX_OperationalIssues_ReportedBy] ON [OperationalIssues] ([ReportedBy]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212113945_AddOperationalIssueReports'
)
BEGIN
    CREATE INDEX [IX_OperationalIssues_ShedId] ON [OperationalIssues] ([ShedId]);
END;

IF NOT EXISTS (
    SELECT * FROM [__EFMigrationsHistory]
    WHERE [MigrationId] = N'20261212113945_AddOperationalIssueReports'
)
BEGIN
    INSERT INTO [__EFMigrationsHistory] ([MigrationId], [ProductVersion])
    VALUES (N'20261212113945_AddOperationalIssueReports', N'10.0.16');
END;

COMMIT;
GO

