using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;

namespace SmartPoultry.Web.Services;

public sealed class PlatformApiClient(HttpClient client, IHttpContextAccessor context, IConfiguration configuration)
{
    private readonly JsonSerializerOptions json = new(JsonSerializerDefaults.Web);
    private async Task<HttpRequestMessage> CreateAsync(HttpMethod method,string path,CancellationToken ct)
    {
        var baseUrl=configuration["PlatformApi:BaseUrl"]??"http://localhost:5080/";
        var request=new HttpRequestMessage(method,new Uri(new Uri(baseUrl),path));
        var token=await context.HttpContext!.GetTokenAsync("access_token");
        if(!string.IsNullOrWhiteSpace(token))request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
        return request;
    }
    public async Task<T?> GetAsync<T>(string path,CancellationToken ct=default)
    {using var request=await CreateAsync(HttpMethod.Get,path,ct);using var response=await client.SendAsync(request,ct);response.EnsureSuccessStatusCode();return await response.Content.ReadFromJsonAsync<T>(json,ct);}
    public async Task<T?> SendAsync<T>(HttpMethod method,string path,object? body,CancellationToken ct=default)
    {using var request=await CreateAsync(method,path,ct);if(body is not null)request.Content=JsonContent.Create(body,options:json);using var response=await client.SendAsync(request,ct);if(!response.IsSuccessStatusCode){var error=await response.Content.ReadFromJsonAsync<ApiErrorDto>(json,ct);throw new HttpRequestException(error?.Message??$"API request returned HTTP {(int)response.StatusCode}.",null,response.StatusCode);}if(response.Content.Headers.ContentLength==0)return default;return await response.Content.ReadFromJsonAsync<T>(json,ct);}
    public async Task<T?> SendWithBearerAsync<T>(HttpMethod method,string path,object? body,string bearerToken,CancellationToken ct=default)
    {var baseUrl=configuration["PlatformApi:BaseUrl"]??"http://localhost:5080/";using var request=new HttpRequestMessage(method,new Uri(new Uri(baseUrl),path));request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",bearerToken);if(body is not null)request.Content=JsonContent.Create(body,options:json);using var response=await client.SendAsync(request,ct);if(!response.IsSuccessStatusCode)throw new HttpRequestException($"API request returned HTTP {(int)response.StatusCode}.",null,response.StatusCode);if(response.Content.Headers.ContentLength==0)return default;return await response.Content.ReadFromJsonAsync<T>(json,ct);}
    public async Task SendNoContentAsync(HttpMethod method,string path,object? body=null,CancellationToken ct=default)
    {using var request=await CreateAsync(method,path,ct);if(body is not null)request.Content=JsonContent.Create(body,options:json);using var response=await client.SendAsync(request,ct);response.EnsureSuccessStatusCode();}
    public async Task<T?> AuthenticateAsync<T>(string idToken,CancellationToken ct=default)
    {var baseUrl=configuration["PlatformApi:BaseUrl"]??"http://localhost:5080/";using var request=new HttpRequestMessage(HttpMethod.Get,new Uri(new Uri(baseUrl),"api/v1/auth/me"));request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",idToken);using var response=await client.SendAsync(request,ct);if(!response.IsSuccessStatusCode)throw new HttpRequestException($"Authentication API returned HTTP {(int)response.StatusCode}.",null,response.StatusCode);return await response.Content.ReadFromJsonAsync<T>(json,ct);}
}

public sealed record FarmDto(string Id,string Name,string Location,string OwnerId,string Description,bool IsActive,DateTime CreatedAt,DateTime UpdatedAt);
public sealed record ShedDto(string Id,string FarmId,string Name,int Capacity,string ShedType,string Status,DateTime CreatedAt,DateTime UpdatedAt);
public sealed record BatchDto(string Id,string ShedId,string BatchCode,string Breed,DateOnly PlacementDate,int InitialBirdCount,string Status,DateOnly? CompletionDate,DateTime CreatedAt,DateTime UpdatedAt);
public sealed record DashboardDto(int FarmCount,int ShedCount,int ActiveShedCount,int ActiveBatchCount,long InitiallyPlacedBirdCount,IReadOnlyList<BatchDto> RecentBatches, IReadOnlyList<ShedEnvironmentDto>? Environment = null);
public sealed record ShedEnvironmentDto(string ShedId, string ShedName, string FarmName, ShedReadingDto? Reading);
public sealed record ShedReadingDto(DateTime RecordedAt, EnvironmentValues Values);
public sealed record EnvironmentValues(double? TemperatureC, double? HumidityPercent, double? AmmoniaPpm,
    double? CarbonDioxidePpm, double? AirSpeedMps, double? LightLux);
public sealed record ShedsOverviewDto(IReadOnlyList<FarmDto> Farms,IReadOnlyList<ShedDto> Sheds,IReadOnlyList<BatchDto> Batches);
public sealed record PageDto<T>(IReadOnlyList<T> Items,int PageNumber,int PageSize,int TotalCount);
public sealed record UserDto(string Uid,string FullName,string Email,string? PhoneNumber,string Role,string PreferredLanguage,bool IsActive,bool MustChangePassword=false);
public sealed record ManagerDto(string Id,string FarmId,string ManagerUid,string FullName,string Email,string? PhoneNumber,string Role,string AssignedBy,DateTime AssignedAt,bool IsActive);
public sealed record ProvisionResult(string Uid,string Role,string Message);
public sealed record OwnerRegistrationResult(string Uid,string Role);
public sealed record ApiErrorDto(string? Error,string? Message);
