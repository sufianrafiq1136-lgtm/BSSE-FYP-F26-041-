using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
[Route("weather")]
public sealed class WeatherController(IOpenWeatherMapService weather, ILogger<WeatherController> logger) : Controller
{
    [HttpGet("search-cities")]
    [Produces("application/json")]
    [ProducesResponseType(typeof(IReadOnlyList<WeatherCityDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> SearchCities([FromQuery] string? query, CancellationToken ct)
    {
        var trimmedQuery = query?.Trim();
        if (string.IsNullOrWhiteSpace(trimmedQuery) || trimmedQuery.Length < 2 || trimmedQuery.Length > 100)
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Enter a city name between 2 and 100 characters.");

        try
        {
            return Ok(await weather.SearchCitiesAsync(trimmedQuery, ct));
        }
        catch (WeatherApiNotConfiguredException)
        {
            return WeatherNotConfigured();
        }
        catch (HttpRequestException exception)
        {
            return WeatherUnavailable(exception.StatusCode);
        }
        catch (JsonException exception)
        {
            return WeatherUnavailable(exception);
        }
        catch (InvalidDataException exception)
        {
            return WeatherUnavailable(exception);
        }
    }

    [HttpGet("current")]
    [Produces("application/json")]
    [ProducesResponseType(typeof(CurrentWeatherDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status502BadGateway)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Current([FromQuery] double? latitude, [FromQuery] double? longitude, CancellationToken ct)
    {
        if (latitude is not double lat || longitude is not double lon ||
            !double.IsFinite(lat) || lat is < -90 or > 90 ||
            !double.IsFinite(lon) || lon is < -180 or > 180)
        {
            return Problem(statusCode: StatusCodes.Status400BadRequest, title: "Choose a valid city in Pakistan.");
        }

        try
        {
            return Ok(await weather.GetCurrentAsync(lat, lon, ct));
        }
        catch (WeatherApiNotConfiguredException)
        {
            return WeatherNotConfigured();
        }
        catch (HttpRequestException exception)
        {
            return WeatherUnavailable(exception.StatusCode);
        }
        catch (JsonException exception)
        {
            return WeatherUnavailable(exception);
        }
        catch (InvalidDataException exception)
        {
            return WeatherUnavailable(exception);
        }
    }

    private IActionResult WeatherNotConfigured() =>
        Problem(
            statusCode: StatusCodes.Status503ServiceUnavailable,
            title: "Weather service is not configured.",
            detail: "Set the OpenWeatherMap:ApiKey configuration value on the web server.");

    private IActionResult WeatherUnavailable(System.Net.HttpStatusCode? statusCode)
    {
        logger.LogWarning("OpenWeatherMap request failed with status {StatusCode}.", statusCode);
        return Problem(statusCode: StatusCodes.Status502BadGateway, title: "Weather data is temporarily unavailable.");
    }

    private IActionResult WeatherUnavailable(Exception exception)
    {
        logger.LogWarning("OpenWeatherMap returned invalid data ({ExceptionType}).", exception.GetType().Name);
        return Problem(statusCode: StatusCodes.Status502BadGateway, title: "Weather data is temporarily unavailable.");
    }
}
