using Microsoft.EntityFrameworkCore;

namespace SmartPoultry.Infrastructure;

public sealed partial class SqlPlatformDbContext(DbContextOptions<SqlPlatformDbContext> options, Microsoft.AspNetCore.Http.IHttpContextAccessor? request = null) : DbContext(options)
{
    public DbSet<SqlUser> Users => Set<SqlUser>();
    public DbSet<SqlFarm> Farms => Set<SqlFarm>();
    public DbSet<SqlShed> Sheds => Set<SqlShed>();
    public DbSet<SqlEnvironmentReading> EnvironmentReadings => Set<SqlEnvironmentReading>();
    public DbSet<SqlBatch> Batches => Set<SqlBatch>();
    public DbSet<SqlFarmManagerAssignment> ManagerAssignments => Set<SqlFarmManagerAssignment>();
    public DbSet<SqlDailyOperationalRecord> DailyOperationalRecords => Set<SqlDailyOperationalRecord>();
    public DbSet<SqlPasswordReset> PasswordResets => Set<SqlPasswordReset>();

    public DbSet<SqlOperationalIssue> Issues=>Set<SqlOperationalIssue>();
    public DbSet<SqlShedGrant> ShedGrants => Set<SqlShedGrant>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<SqlOperationalIssue>(e=>{
            e.ToTable("OperationalIssues");e.HasKey(x=>x.Id);
            e.Property(x=>x.Message).HasMaxLength(800);
            e.Property(x=>x.ShedId).HasMaxLength(64);
            e.Property(x=>x.ReportedBy).HasMaxLength(64);
            e.HasOne<SqlShed>().WithMany().HasForeignKey(x=>x.ShedId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<SqlUser>().WithMany().HasForeignKey(x=>x.ReportedBy).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<SqlAuditEvent>(e=>{
            e.ToTable("AuditEvents");
            e.HasKey(x=>x.Id);
            e.Property(x=>x.Actor).HasMaxLength(64);
            e.Property(x=>x.Action).HasMaxLength(64);
            e.Property(x=>x.EntityId).HasMaxLength(160);
            e.Property(x=>x.FarmId).HasMaxLength(64);
            e.Property(x=>x.ShedId).HasMaxLength(64);
            e.Property(x=>x.Change).HasMaxLength(512);
            e.HasIndex(x=>new{x.FarmId,x.OccurredAt});
        });
        model.Entity<SqlShedGrant>(e =>
        {
            e.ToTable("ShedGrants");
            e.HasKey(x => new { x.ShedId,x.Uid });
            e.Property(x => x.ShedId).HasMaxLength(64);
            e.Property(x => x.Uid).HasMaxLength(64);
            e.HasOne<SqlShed>().WithMany().HasForeignKey(x => x.ShedId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<SqlUser>().WithMany().HasForeignKey(x => x.Uid).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<SqlUser>(e =>
        {
            e.Property(x => x.SecurityStamp).HasDefaultValueSql("NEWID()").IsConcurrencyToken();
            e.ToTable("Users"); e.HasKey(x => x.Uid); e.Property(x => x.Uid).HasMaxLength(64);
            e.Property(x => x.FullName).HasMaxLength(120).IsRequired(); e.Property(x => x.Email).HasMaxLength(254).IsRequired();
            e.Property(x => x.NormalizedEmail).HasMaxLength(254).IsRequired(); e.HasIndex(x => x.NormalizedEmail).IsUnique();
            e.Property(x => x.PhoneNumber).HasMaxLength(40); e.HasIndex(x => x.PhoneNumber).IsUnique().HasFilter("[PhoneNumber] IS NOT NULL AND [PhoneNumber] <> ''");
            e.Property(x => x.Role).HasMaxLength(24).IsRequired(); e.Property(x => x.PreferredLanguage).HasMaxLength(5).IsRequired();
            e.Property(x => x.PasswordHash).HasMaxLength(500).IsRequired();
            e.HasIndex(x=>x.Role).IsUnique().HasFilter("[Role] = 'SuperAdmin'");
        });
        model.Entity<SqlFarm>(e =>
        {
            e.ToTable("Farms"); e.HasKey(x => x.Id); e.Property(x => x.Id).HasMaxLength(64);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired(); e.Property(x => x.Location).HasMaxLength(200).IsRequired();
            e.Property(x => x.City).HasMaxLength(100).IsRequired().HasDefaultValue(""); e.Property(x => x.FarmType).HasMaxLength(16).IsRequired().HasDefaultValue("Broiler");
            e.Property(x => x.ContactNumber).HasMaxLength(40);
            e.Property(x => x.OwnerId).HasMaxLength(64).IsRequired(); e.Property(x => x.Description).HasMaxLength(2000);
            e.HasOne<SqlUser>().WithMany().HasForeignKey(x => x.OwnerId).OnDelete(DeleteBehavior.Restrict);
        });
        model.Entity<SqlShed>(e =>
        {
            e.ToTable("Sheds"); e.HasKey(x => x.Id); e.Property(x => x.Id).HasMaxLength(64);
            e.Property(x => x.FarmId).HasMaxLength(64); e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.Property(x => x.ShedType).HasMaxLength(40).IsRequired(); e.Property(x => x.Status).HasMaxLength(16).IsRequired();
            e.HasOne<SqlFarm>().WithMany().HasForeignKey(x => x.FarmId).OnDelete(DeleteBehavior.Restrict);
            e.HasMany(x => x.Readings).WithOne().HasForeignKey(x => x.ShedId).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<SqlEnvironmentReading>(e =>
        {
            e.ToTable("EnvironmentReadings"); e.HasKey(x => x.Id); e.Property(x => x.ShedId).HasMaxLength(64);
            e.Property(x => x.RecordedBy).HasMaxLength(64).IsRequired(); e.HasIndex(x => new { x.ShedId, x.RecordedAt });
        });
        model.Entity<SqlBatch>(e =>
        {
            e.ToTable("Batches"); e.HasKey(x => x.Id); e.Property(x => x.Id).HasMaxLength(64);
            e.Property(x => x.ShedId).HasMaxLength(64); e.Property(x => x.BatchCode).HasMaxLength(80).IsRequired();
            e.Property(x => x.Breed).HasMaxLength(20).IsRequired(); e.Property(x => x.Status).HasMaxLength(20).IsRequired();
            e.Property(x => x.HatcheryName).HasMaxLength(120).IsRequired().HasDefaultValue(""); e.Property(x => x.HatcheryDetails).HasMaxLength(500).IsRequired().HasDefaultValue("");
            e.Property(x => x.BirdType).HasMaxLength(16).IsRequired().HasDefaultValue("Broiler");
            e.HasOne<SqlShed>().WithMany().HasForeignKey(x => x.ShedId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.ShedId).IsUnique().HasFilter("[Status] = 'Active'");
        });
        model.Entity<SqlPasswordReset>(e =>
        {
            e.ToTable("PasswordResets"); e.HasKey(x => x.Id); e.Property(x => x.Uid).HasMaxLength(64).IsRequired();
            e.Property(x => x.TokenHash).HasMaxLength(64).IsRequired(); e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasOne<SqlUser>().WithMany().HasForeignKey(x => x.Uid).OnDelete(DeleteBehavior.Cascade);
        });
        model.Entity<SqlDailyOperationalRecord>(e =>
        {
            e.ToTable("DailyOperationalRecords"); e.HasKey(x => x.Id);
            e.Property(x => x.BatchId).HasMaxLength(64).IsRequired();
            e.Property(x => x.FeedKg).HasPrecision(12, 3); e.Property(x => x.WaterLitres).HasPrecision(12, 3);
            e.Property(x => x.AverageWeightKg).HasPrecision(10, 4); e.Property(x => x.Notes).HasMaxLength(1000);
            e.Property(x => x.RecordedBy).HasMaxLength(64).IsRequired();
            e.HasOne<SqlBatch>().WithMany().HasForeignKey(x => x.BatchId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.BatchId, x.RecordDate }).IsUnique();
        });

        model.Entity<SqlFarmManagerAssignment>(e =>
        {
            e.ToTable("FarmManagerAssignments"); e.HasKey(x => x.Id); e.Property(x => x.Id).HasMaxLength(140);
            e.Property(x => x.FarmId).HasMaxLength(64); e.Property(x => x.ManagerUid).HasMaxLength(64); e.Property(x => x.AssignedBy).HasMaxLength(64);
            e.HasOne<SqlFarm>().WithMany().HasForeignKey(x => x.FarmId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<SqlUser>().WithMany().HasForeignKey(x => x.ManagerUid).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.FarmId, x.ManagerUid }).IsUnique();
        });
    }
}

public sealed class SqlUser
{
    public Guid SecurityStamp { get; set; } = Guid.NewGuid();
    public string Uid { get; set; } = ""; public string FullName { get; set; } = ""; public string Email { get; set; } = "";
    public string NormalizedEmail { get; set; } = ""; public string? PhoneNumber { get; set; } public string Role { get; set; } = "FarmOwner";
    public string PreferredLanguage { get; set; } = "en"; public bool IsActive { get; set; } = true; public bool MustChangePassword { get; set; }
    public string PasswordHash { get; set; } = ""; public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; }
}
public sealed class SqlFarm
{
    public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Location { get; set; } = "";
    public string City { get; set; } = ""; public string? ContactNumber { get; set; } public string FarmType { get; set; } = "Broiler";
    public string OwnerId { get; set; } = ""; public string Description { get; set; } = ""; public bool IsActive { get; set; }
    public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; }
}
public sealed class SqlShed
{
    public string Id { get; set; } = ""; public string FarmId { get; set; } = ""; public string Name { get; set; } = "";
    public int Capacity { get; set; } public string ShedType { get; set; } = "EC Broiler"; public string Status { get; set; } = "Active";
    public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; } public List<SqlEnvironmentReading> Readings { get; set; } = [];
}
public sealed class SqlEnvironmentReading
{
    public long Id { get; set; } public string ShedId { get; set; } = ""; public DateTime RecordedAt { get; set; }
    public double? TemperatureC { get; set; } public double? HumidityPercent { get; set; } public double? AmmoniaPpm { get; set; }
    public double? CarbonDioxidePpm { get; set; } public double? AirSpeedMps { get; set; } public double? LightLux { get; set; }
    public string RecordedBy { get; set; } = "";
}
public sealed class SqlBatch
{
    public string Id { get; set; } = ""; public string ShedId { get; set; } = ""; public string BatchCode { get; set; } = "";
    public string HatcheryName { get; set; } = ""; public string HatcheryDetails { get; set; } = "";
    public string BirdType { get; set; } = "Broiler";
    public string Breed { get; set; } = "Other"; public DateOnly PlacementDate { get; set; } public int InitialBirdCount { get; set; }
    public string Status { get; set; } = "Active"; public DateOnly? CompletionDate { get; set; } public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; }
}
public sealed class SqlFarmManagerAssignment
{
    public string Id { get; set; } = ""; public string FarmId { get; set; } = ""; public string ManagerUid { get; set; } = "";
    public string AssignedBy { get; set; } = ""; public DateTime AssignedAt { get; set; } public bool IsActive { get; set; }
}
public sealed class SqlDailyOperationalRecord
{
    public long Id { get; set; } public string BatchId { get; set; } = ""; public DateOnly RecordDate { get; set; }
    public int OpeningBirdCount { get; set; } public int Mortality { get; set; } public int Culling { get; set; }
    public int BirdsReceived { get; set; } public int BirdsDispatched { get; set; }
    public decimal? FeedKg { get; set; } public decimal? WaterLitres { get; set; } public decimal? AverageWeightKg { get; set; }
    public double? TemperatureC { get; set; } public double? HumidityPercent { get; set; } public string? Notes { get; set; }
    public string RecordedBy { get; set; } = ""; public DateTime CreatedAt { get; set; }
}
public sealed class SqlPasswordReset
{
    public Guid? IssuedStamp { get; set; }
    public long Id { get; set; } public string Uid { get; set; } = ""; public string TokenHash { get; set; } = "";
    public DateTime ExpiresAt { get; set; } public DateTime? UsedAt { get; set; } public DateTime CreatedAt { get; set; }
}
public sealed class SqlShedGrant
{
    public string ShedId {get;set;} = "";
    public string Uid {get;set;} = "";
    public bool IsActive {get;set;}
    public DateTime UpdatedAt {get;set;}
}
public sealed class SqlOperationalIssue
{
    public long Id {get;set;}
    public string ShedId {get;set;}="";
    public string ReportedBy {get;set;}="";
    public string Message {get;set;}="";
    public DateTime CreatedAt {get;set;}
}
