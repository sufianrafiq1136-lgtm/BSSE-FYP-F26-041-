namespace SmartPoultry.Domain;

public enum UserRole { SuperAdmin, FarmOwner, FarmManager, FarmStaff }
public enum RecordStatus { Active, Archived }
public enum BatchStatus { Active, Completed }
public enum Breed { Ross, Cobb, Other }

public sealed record UserProfile(
    string Uid, string FullName, string Email, string? PhoneNumber,
    UserRole Role, string PreferredLanguage, bool IsActive, bool MustChangePassword = false);

public sealed record Farm(
    string Id, string Name, string Location, string OwnerId, string Description,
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
    DateOnly PlacementDate, int InitialBirdCount, BatchStatus Status,
    DateOnly? CompletionDate, DateTime CreatedAt, DateTime UpdatedAt)
{
    public int AgeDays(DateOnly today) => Math.Max(0, today.DayNumber - PlacementDate.DayNumber);
}

public sealed record DashboardSummary(
    int FarmCount, int ShedCount, int ActiveShedCount, int ActiveBatchCount,
    long InitiallyPlacedBirdCount, IReadOnlyList<Batch> RecentBatches, IReadOnlyList<ShedEnvironment> Environment);
public sealed record ShedsOverview(IReadOnlyList<Farm> Farms, IReadOnlyList<Shed> Sheds, IReadOnlyList<Batch> Batches);

public sealed record Page<T>(IReadOnlyList<T> Items, int PageNumber, int PageSize, int TotalCount);

public sealed record FarmInput(string Name, string Location, string? Description);
public sealed record ShedInput(string FarmId, string Name, int Capacity, string Status = "Active");
public sealed record BatchInput(string ShedId, string BatchCode, string Breed,
    DateOnly PlacementDate, int InitialBirdCount);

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
        if ((input.Description?.Length ?? 0) > 1000)
            throw new DomainRuleException("validation_error", "Description must be at most 1000 characters.");
    }

    public static void ValidateShed(ShedInput input)
    {
        Required(input.FarmId, "FarmId", 128);
        Required(input.Name, "Name", 100);
        if (input.Capacity is < 1 or > 1_000_000)
            throw new DomainRuleException("validation_error", "Capacity must be between 1 and 1,000,000.");
        if (!string.Equals(input.Status, "Active", StringComparison.OrdinalIgnoreCase))
            throw new DomainRuleException("validation_error", "New sheds must start as Active.");
    }

    public static Breed ParseBreed(string? breed) => Enum.TryParse<Breed>(breed, true, out var parsed)
        ? parsed : throw new DomainRuleException("validation_error", "Breed must be Ross, Cobb, or Other.");

    public static void ValidateBatch(BatchInput input, DateOnly today)
    {
        Required(input.ShedId, "ShedId", 128);
        Required(input.BatchCode, "BatchCode", 64);
        _ = ParseBreed(input.Breed);
        if (input.InitialBirdCount is < 1 or > 1_000_000)
            throw new DomainRuleException("validation_error", "Initial bird count must be between 1 and 1,000,000.");
        if (input.PlacementDate > today)
            throw new DomainRuleException("validation_error", "Placement date cannot be in the future.");
    }
}
