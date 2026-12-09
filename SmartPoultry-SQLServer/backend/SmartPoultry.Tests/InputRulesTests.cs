using SmartPoultry.Domain;

namespace SmartPoultry.Tests;

public sealed class InputRulesTests
{
    [Fact]
    public void Valid_farm_is_accepted()
    {
        InputRules.ValidateFarm(new FarmInput("North Farm", "Lahore", "Pilot"));
    }

    [Theory]
    [InlineData("", "Lahore")]
    [InlineData("A farm name that deliberately exceeds the maximum permitted length for farm names in SmartPoultry with extra characters", "Lahore")]
    public void Invalid_farm_name_is_rejected(string name, string location)
    {
        var error = Assert.Throws<DomainRuleException>(() => InputRules.ValidateFarm(new FarmInput(name, location, null)));
        Assert.Equal("validation_error", error.Code);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(1_000_001)]
    public void Invalid_capacity_is_rejected(int capacity)
    {
        Assert.Throws<DomainRuleException>(() => InputRules.ValidateShed(new ShedInput("farm-a", "Shed 1", capacity)));
    }

    [Fact]
    public void Batch_requires_supported_breed_and_positive_count()
    {
        var today = new DateOnly(2026, 10, 28);
        Assert.Throws<DomainRuleException>(() => InputRules.ValidateBatch(new BatchInput("shed-a", "B-1", "Unknown", today.AddDays(-1), 100), today));
        Assert.Throws<DomainRuleException>(() => InputRules.ValidateBatch(new BatchInput("shed-a", "B-1", "Ross", today.AddDays(-1), 0), today));
    }

    [Fact]
    public void Future_placement_date_is_rejected()
    {
        var today = new DateOnly(2026, 10, 28);
        Assert.Throws<DomainRuleException>(() => InputRules.ValidateBatch(new BatchInput("shed-a", "B-1", "Cobb", today.AddDays(1), 100), today));
    }

    [Fact]
    public void Batch_age_never_returns_a_negative_value()
    {
        var batch = new Batch("id", "shed", "B-1", Breed.Ross, new DateOnly(2026, 10, 29), 100, BatchStatus.Active, null, DateTime.UtcNow, DateTime.UtcNow);
        Assert.Equal(0, batch.AgeDays(new DateOnly(2026, 10, 28)));
        Assert.Equal(3, batch.AgeDays(new DateOnly(2026, 11, 1)));
    }
}
