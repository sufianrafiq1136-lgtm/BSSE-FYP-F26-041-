using Microsoft.EntityFrameworkCore;

namespace SmartPoultry.Infrastructure;

public sealed class SqlPlatformDbContext(DbContextOptions<SqlPlatformDbContext> options) : DbContext(options)
{
    public DbSet<SqlUser> Users => Set<SqlUser>();
    public DbSet<SqlFarm> Farms => Set<SqlFarm>();
    public DbSet<SqlShed> Sheds => Set<SqlShed>();
    public DbSet<SqlEnvironmentReading> EnvironmentReadings => Set<SqlEnvironmentReading>();
    public DbSet<SqlBatch> Batches => Set<SqlBatch>();
    public DbSet<SqlFarmManagerAssignment> ManagerAssignments => Set<SqlFarmManagerAssignment>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<SqlUser>(e =>
        {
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
            e.HasOne<SqlShed>().WithMany().HasForeignKey(x => x.ShedId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => x.ShedId).IsUnique().HasFilter("[Status] = 'Active'");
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
    public string Uid { get; set; } = ""; public string FullName { get; set; } = ""; public string Email { get; set; } = "";
    public string NormalizedEmail { get; set; } = ""; public string? PhoneNumber { get; set; } public string Role { get; set; } = "FarmOwner";
    public string PreferredLanguage { get; set; } = "en"; public bool IsActive { get; set; } = true; public bool MustChangePassword { get; set; }
    public string PasswordHash { get; set; } = ""; public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; }
}
public sealed class SqlFarm
{
    public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Location { get; set; } = "";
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
    public string Breed { get; set; } = "Other"; public DateOnly PlacementDate { get; set; } public int InitialBirdCount { get; set; }
    public string Status { get; set; } = "Active"; public DateOnly? CompletionDate { get; set; } public DateTime CreatedAt { get; set; } public DateTime UpdatedAt { get; set; }
}
public sealed class SqlFarmManagerAssignment
{
    public string Id { get; set; } = ""; public string FarmId { get; set; } = ""; public string ManagerUid { get; set; } = "";
    public string AssignedBy { get; set; } = ""; public DateTime AssignedAt { get; set; } public bool IsActive { get; set; }
}
