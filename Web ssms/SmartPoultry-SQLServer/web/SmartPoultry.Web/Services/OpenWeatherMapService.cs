using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace SmartPoultry.Web.Services;

public interface IOpenWeatherMapService
{
    Task<IReadOnlyList<WeatherCityDto>> SearchCitiesAsync(string query, CancellationToken ct);
    Task<CurrentWeatherDto> GetCurrentAsync(double latitude, double longitude, CancellationToken ct);
}

public sealed class OpenWeatherMapService(HttpClient client, IConfiguration configuration) : IOpenWeatherMapService
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<IReadOnlyList<WeatherCityDto>> SearchCitiesAsync(string query, CancellationToken ct)
    {
        var cityQuery = string.Join(',', query.Split(',')
            .Select(part => part.Trim())
            .Where(part => part.Length > 0 && !part.Equals("Pakistan", StringComparison.OrdinalIgnoreCase) && !part.Equals("PK", StringComparison.OrdinalIgnoreCase))
            .Append("PK"));
        var path = $"geo/1.0/direct?q={Uri.EscapeDataString(cityQuery)}&limit=5&appid={Uri.EscapeDataString(ApiKey)}";
        var locations = await client.GetFromJsonAsync<OpenWeatherLocation[]>(path, JsonOptions, ct)
            ?? throw new InvalidDataException("OpenWeatherMap returned an empty city search response.");

        return locations
            .Where(location => string.Equals(location.Country, "PK", StringComparison.OrdinalIgnoreCase))
            .Select(location => new WeatherCityDto(location.Name, location.Country, location.State, location.Latitude, location.Longitude))
            .ToArray();
    }

    public async Task<CurrentWeatherDto> GetCurrentAsync(double latitude, double longitude, CancellationToken ct)
    {
        var path = $"data/2.5/weather?lat={latitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&lon={longitude.ToString(System.Globalization.CultureInfo.InvariantCulture)}&units=metric&appid={Uri.EscapeDataString(ApiKey)}";
        var current = await client.GetFromJsonAsync<OpenWeatherCurrent>(path, JsonOptions, ct)
            ?? throw new InvalidDataException("OpenWeatherMap returned an empty current-weather response.");

        if (current.Main?.Temperature is not double temperature ||
            current.Main.Humidity is not int humidity ||
            current.Main.FeelsLike is not double feelsLike ||
            current.Main.MinimumTemperature is not double minimumTemperature ||
            current.Main.MaximumTemperature is not double maximumTemperature)
        {
            throw new InvalidDataException("OpenWeatherMap returned incomplete current-weather data.");
        }

        var location = current.Weather?.FirstOrDefault();
        var timezone = TimeSpan.FromSeconds(current.TimezoneOffset ?? 0);

        return new CurrentWeatherDto(
            current.Name ?? "Selected city",
            current.System?.Country,
            temperature,
            humidity,
            feelsLike,
            minimumTemperature,
            maximumTemperature,
            location?.Main,
            location?.Description,
            current.Wind?.Speed,
            current.Wind?.Gust,
            current.Wind?.Direction,
            current.Main.Pressure,
            current.Clouds?.Coverage,
            current.Visibility,
            ToLocalTime(current.System?.Sunrise, timezone),
            ToLocalTime(current.System?.Sunset, timezone));
    }

    private string ApiKey => configuration["OpenWeatherMap:ApiKey"] is { Length: > 0 } key
        ? key
        : throw new WeatherApiNotConfiguredException();

    private static DateTimeOffset? ToLocalTime(long? unixTime, TimeSpan timezone) =>
        unixTime is long value
            ? DateTimeOffset.FromUnixTimeSeconds(value).ToOffset(timezone)
            : null;
}

public sealed class WeatherApiNotConfiguredException : Exception
{
}

/// <summary>A Pakistan city returned by OpenWeatherMap geocoding.</summary>
public sealed record WeatherCityDto(string Name, string Country, string? State, double Latitude, double Longitude);

/// <summary>Current outdoor weather and useful accompanying conditions.</summary>
public sealed record CurrentWeatherDto(
    string City,
    string? Country,
    double TemperatureC,
    int HumidityPercent,
    double FeelsLikeC,
    double MinimumTemperatureC,
    double MaximumTemperatureC,
    string? Condition,
    string? Description,
    double? WindSpeedMetersPerSecond,
    double? WindGustMetersPerSecond,
    int? WindDirectionDegrees,
    int? PressureHpa,
    int? CloudCoverPercent,
    int? VisibilityMeters,
    DateTimeOffset? SunriseLocal,
    DateTimeOffset? SunsetLocal);

internal sealed record OpenWeatherLocation(
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("country")] string Country,
    [property: JsonPropertyName("state")] string? State,
    [property: JsonPropertyName("lat")] double Latitude,
    [property: JsonPropertyName("lon")] double Longitude);

internal sealed record OpenWeatherCurrent(
    [property: JsonPropertyName("name")] string? Name,
    [property: JsonPropertyName("main")] OpenWeatherMain? Main,
    [property: JsonPropertyName("weather")] OpenWeatherCondition[]? Weather,
    [property: JsonPropertyName("wind")] OpenWeatherWind? Wind,
    [property: JsonPropertyName("clouds")] OpenWeatherClouds? Clouds,
    [property: JsonPropertyName("sys")] OpenWeatherSystem? System,
    [property: JsonPropertyName("timezone")] int? TimezoneOffset,
    [property: JsonPropertyName("visibility")] int? Visibility);

internal sealed record OpenWeatherMain(
    [property: JsonPropertyName("temp")] double? Temperature,
    [property: JsonPropertyName("humidity")] int? Humidity,
    [property: JsonPropertyName("feels_like")] double? FeelsLike,
    [property: JsonPropertyName("temp_min")] double? MinimumTemperature,
    [property: JsonPropertyName("temp_max")] double? MaximumTemperature,
    [property: JsonPropertyName("pressure")] int? Pressure);

internal sealed record OpenWeatherCondition(
    [property: JsonPropertyName("main")] string? Main,
    [property: JsonPropertyName("description")] string? Description);

internal sealed record OpenWeatherWind(
    [property: JsonPropertyName("speed")] double? Speed,
    [property: JsonPropertyName("deg")] int? Direction,
    [property: JsonPropertyName("gust")] double? Gust);

internal sealed record OpenWeatherClouds([property: JsonPropertyName("all")] int? Coverage);

internal sealed record OpenWeatherSystem(
    [property: JsonPropertyName("country")] string? Country,
    [property: JsonPropertyName("sunrise")] long? Sunrise,
    [property: JsonPropertyName("sunset")] long? Sunset);
