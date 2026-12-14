namespace SmartPoultry.Domain;

public enum UserRole { SuperAdmin, FarmOwner, FarmManager, FarmStaff }
public enum RecordStatus { Active, Archived }
public enum BatchStatus { Active, Completed }
public enum Breed { Ross, Cobb, Other }

public sealed record UserProfile(
    string Uid, string FullName, string Email, string? PhoneNumber,
    UserRole Role, string PreferredLanguage, bool IsActive, bool MustChangePassword = false)
{
    [System.Text.Json.Serialization.JsonIgnore]
    public Guid SessionVersion { get; init; }
}

public sealed record Farm(
    string Id, string Name, string Location, string City, string? ContactNumber, string FarmType, string OwnerId, string Description,
    bool IsActive, DateTime CreatedAt, DateTime UpdatedAt);

public sealed record FarmManagerAssignment(
    string Id, string FarmId, string ManagerUid, string AssignedBy,
    DateTime AssignedAt, bool IsActive);

public sealed record Shed(
    string Id, string FarmId, string Name, int Capacity, string ShedType,
    RecordStatus Status, DateTime CreatedAt, DateTime UpdatedAt, ShedReading? Environment = null);

public sealed record EnvironmentInput(double? TemperatureC, double? HumidityPercent, double? AmmoniaPpm,
    double? CarbonDioxidePpm, double? AirSpeedMps, double? LightLux)
{
    public void Validate()
    {
        if (TemperatureC == null && HumidityPercent == null && AmmoniaPpm == null &&
            CarbonDioxidePpm == null && AirSpeedMps == null && LightLux == null)
            throw new DomainRuleException("validation_error", "Enter at least one measurement.");
        if (TemperatureC < -273.15 || HumidityPercent is < 0 or > 100 ||
            AmmoniaPpm is < 0 or > 1000000 || CarbonDioxidePpm is < 0 or > 1000000 ||
            AirSpeedMps < 0 || LightLux < 0 ||
            new[] { TemperatureC, HumidityPercent, AmmoniaPpm, CarbonDioxidePpm, AirSpeedMps, LightLux }
                .Any(value => value.HasValue && !double.IsFinite(value.Value)))
            throw new DomainRuleException("validation_error", "Check the measurement values and units.");
    }
}
public sealed record ShedReading(DateTime RecordedAt, EnvironmentInput Values);
public sealed record ShedEnvironment(string ShedId, string ShedName, string FarmName, ShedReading? Reading);

public sealed record Batch(
    string Id, string ShedId, string BatchCode, Breed Breed,
    DateOnly PlacementDate, int InitialBirdCount, string BirdType, string HatcheryName, string HatcheryDetails, BatchStatus Status,
    DateOnly? CompletionDate, DateTime CreatedAt, DateTime UpdatedAt)
{
    public int AgeDays(DateOnly today) => Math.Max(0, today.DayNumber - PlacementDate.DayNumber);
}

public sealed record DailyOperationalRecord(
    long Id, string BatchId, DateOnly RecordDate, int OpeningBirdCount, int Mortality,
    int Culling, int BirdsReceived, int BirdsDispatched, decimal? FeedKg,
    decimal? WaterLitres, decimal? AverageWeightKg, double? TemperatureC,
    double? HumidityPercent, string? Notes, string RecordedBy, DateTime CreatedAt)
{
    public int ClosingBirdCount => OpeningBirdCount + BirdsReceived - Mortality - Culling - BirdsDispatched;
}

public sealed record DailyOperationalInput(
    string BatchId, DateOnly RecordDate, int Mortality, int Culling, int BirdsReceived,
    int BirdsDispatched, decimal? FeedKg, decimal? WaterLitres, decimal? AverageWeightKg,
    double? TemperatureC, double? HumidityPercent, string? Notes)
{
    public void Validate(DateOnly today)
    {
        if (string.IsNullOrWhiteSpace(BatchId) || BatchId.Length > 64)
            throw new DomainRuleException("validation_error", "Choose a valid batch.");
        if (RecordDate > today) throw new DomainRuleException("validation_error", "Record date cannot be in the future.");
        if (Mortality is < 0 or > 1_000_000 || Culling is < 0 or > 1_000_000 || BirdsReceived is < 0 or > 1_000_000 || BirdsDispatched is < 0 or > 1_000_000)
            throw new DomainRuleException("validation_error", "Bird counts must be between zero and 1,000,000.");
        if ((FeedKg is < 0) || (WaterLitres is < 0) || (AverageWeightKg is < 0) ||
            (TemperatureC is < -273.15) || (HumidityPercent is < 0 or > 100) ||
            new[] { TemperatureC, HumidityPercent }.Any(v => v.HasValue && !double.IsFinite(v.Value)))
            throw new DomainRuleException("validation_error", "Check feed, water, weight, temperature and humidity values.");
        if ((Notes?.Length ?? 0) > 1000) throw new DomainRuleException("validation_error", "Notes must be at most 1000 characters.");
    }
}

public sealed record DashboardSummary(
    int FarmCount, int ShedCount, int ActiveShedCount, int ActiveBatchCount,
    long InitiallyPlacedBirdCount, long CurrentBirdCount, int? TodaysMortality, decimal? TodaysFeedKg,
    decimal? AverageBirdWeightKg, IReadOnlyList<Batch> RecentBatches, IReadOnlyList<ShedEnvironment> Environment,int? TotalUsers=null,int? TotalOwners=null,int? ActiveUsers=null,int? InactiveUsers=null,int? TeamMembers=null);
public sealed record ShedsOverview(IReadOnlyList<Farm> Farms, IReadOnlyList<Shed> Sheds, IReadOnlyList<Batch> Batches);

public sealed record Page<T>(IReadOnlyList<T> Items, int PageNumber, int PageSize, int TotalCount);

public sealed record FarmInput(string Name, string Location, string? Description, string City = "", string FarmType = "Broiler", string? ContactNumber = null, string? OwnerId = null);
public sealed record ShedInput(string FarmId, string Name, int Capacity, string Status = "Active", string ShedType = "EC Broiler");
public sealed record BatchInput(string ShedId, string BatchCode, string Breed,
    DateOnly PlacementDate, int InitialBirdCount, string HatcheryName = "", string HatcheryDetails = "", string BirdType = "Broiler");

public sealed class DomainRuleException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

public static class InputRules
{
    public static string Required(string? value, string field, int maxLength)
    {
        var normalized = value?.Trim();
        if (string.IsNullOrWhiteSpace(normalized) || normalized.Length > maxLength)
            throw new DomainRuleException("validation_error", $"{field} is required and must be at most {maxLength} characters.");
        return normalized;
    }

    public static void ValidateFarm(FarmInput input)
    {
        Required(input.Name, "Name", 100);
        Required(input.Location, "Location", 200);
        Required(input.City, "City", 100);
        if ((input.ContactNumber?.Length ?? 0) > 40)
            throw new DomainRuleException("validation_error", "Contact number must be at most 40 characters.");
        if ((input.OwnerId?.Length ?? 0) > 64)
            throw new DomainRuleException("validation_error", "Farm Owner account ID is invalid.");
        if (input.FarmType is not ("Broiler" or "Layer"))
            throw new DomainRuleException("validation_error", "Farm type must be Broiler or Layer.");
        if ((input.Description?.Length ?? 0) > 1000)
            throw new DomainRuleException("validation_error", "Description must be at most 1000 characters.");
    }

    public static void ValidateShed(ShedInput input)
    {
        Required(input.FarmId, "FarmId", 128);
        Required(input.Name, "Name", 100);
        Required(input.ShedType, "ShedType", 40);
        if (input.Capacity is < 1 or > 1_000_000)
            throw new DomainRuleException("validation_error", "Capacity must be between 1 and 1,000,000.");
        if (!string.Equals(input.Status, "Active", StringComparison.OrdinalIgnoreCase))
            throw new DomainRuleException("validation_error", "New sheds must start as Active.");
    }

    public static Breed ParseBreed(string? breed) => Enum.TryParse<Breed>(breed, true, out var parsed) && Enum.IsDefined(parsed)
        ? parsed : throw new DomainRuleException("validation_error", "Breed must be Ross, Cobb, or Other.");

    public static void ValidateBatch(BatchInput input, DateOnly today)
    {
        Required(input.ShedId, "ShedId", 128);
        Required(input.BatchCode, "BatchCode", 64);
        _ = ParseBreed(input.Breed);
        if (input.InitialBirdCount is < 1 or > 1_000_000)
            throw new DomainRuleException("validation_error", "Initial bird count must be between 1 and 1,000,000.");
        if (input.PlacementDate == default || input.PlacementDate > today)
            throw new DomainRuleException("validation_error", "Placement date is required and cannot be in the future.");
        Required(input.HatcheryName, "HatcheryName", 120);
        if (input.BirdType is not ("Broiler" or "Layer"))
            throw new DomainRuleException("validation_error", "Bird type must be Broiler or Layer.");
        if ((input.HatcheryDetails?.Length ?? 0) > 500)
            throw new DomainRuleException("validation_error", "Hatchery details must be at most 500 characters.");
    }
}
public sealed record MemberOption(string Uid,string Name,string Role,bool AccountActive);
public sealed record ShedOption(string Id,string Name);
public sealed record MemberAssignment(MemberOption Member,bool MembershipActive,string[] ShedIds);
public sealed record TeamAssignments(IReadOnlyList<MemberOption> Eligible,IReadOnlyList<ShedOption> Sheds,IReadOnlyList<MemberAssignment> Members);
public sealed record ActivityEvent(DateTime OccurredAt,string Action,string EntityId,string Actor,string? FarmId,string? ShedId,string? Change);
public sealed record IssueInput(string ShedId,string Message);
public sealed record IssueView(long Id,string ShedId,string ShedName,string Message,DateTime CreatedAt);
