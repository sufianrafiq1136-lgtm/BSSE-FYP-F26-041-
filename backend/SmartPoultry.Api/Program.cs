using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using System.Threading.RateLimiting;
using System.Text.Json.Serialization;
using SmartPoultry.Api;
using SmartPoultry.Application;
using SmartPoultry.Infrastructure;

var builder=WebApplication.CreateBuilder(args);
var connection=builder.Configuration.GetConnectionString("SmartPoultry");
if(string.IsNullOrWhiteSpace(connection))throw new InvalidOperationException("Configure ConnectionStrings:SmartPoultry for SQL Server.");
var signingKey=builder.Configuration["Authentication:SigningKey"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_TOKEN_KEY");
if(string.IsNullOrWhiteSpace(signingKey)||System.Text.Encoding.UTF8.GetByteCount(signingKey)<32)throw new InvalidOperationException("Configure Authentication:SigningKey with at least 32 characters.");
builder.Services.AddDbContext<SqlPlatformDbContext>(options=>options.UseSqlServer(connection));
builder.Services.AddScoped<IPlatformRepository,SqlServerPlatformRepository>();
builder.Services.AddScoped<IAccountService,SqlAccountService>();
builder.Services.AddScoped<IPasswordResetService,SqlPasswordResetService>();
builder.Services.AddScoped<IAccessPolicy,AccessPolicy>();
builder.Services.AddAuthentication("PlatformBearer").AddScheme<AuthenticationSchemeOptions,PlatformBearerHandler>("PlatformBearer",_=>{});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options=>
{
    options.RejectionStatusCode=StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth",context=>RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString()??"unknown",
        _=>new FixedWindowRateLimiterOptions{PermitLimit=10,Window=TimeSpan.FromMinutes(1),QueueLimit=0,AutoReplenishment=true}));
});
builder.Services.AddControllers().AddJsonOptions(options=>options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddOpenApi();
var app=builder.Build();
await using(var scope=app.Services.CreateAsyncScope())
{
    var db=scope.ServiceProvider.GetRequiredService<SqlPlatformDbContext>();
    await SafeSqlMigrationRunner.MigrateAsync(db);
    var adminEmail=app.Configuration["InitialAdmin:Email"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_INITIAL_ADMIN_EMAIL");
    var adminPassword=app.Configuration["InitialAdmin:Password"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_INITIAL_ADMIN_PASSWORD");
    if(!string.IsNullOrWhiteSpace(adminEmail)&&!string.IsNullOrWhiteSpace(adminPassword)&&!await db.Users.AnyAsync(x=>x.NormalizedEmail==adminEmail.Trim().ToUpperInvariant()))
    {
        var user=new SqlUser{Uid=Guid.NewGuid().ToString("N"),FullName="Platform Administrator",Email=adminEmail.Trim(),NormalizedEmail=adminEmail.Trim().ToUpperInvariant(),Role="SuperAdmin",PreferredLanguage="en",IsActive=true,CreatedAt=DateTime.UtcNow,UpdatedAt=DateTime.UtcNow};
        user.PasswordHash=PasswordHashing.Hash(adminPassword);db.Users.Add(user);await db.SaveChangesAsync();
        app.Logger.LogInformation("Created initial SQL Server SuperAdmin account for {AdminEmail}.",adminEmail.Trim());
    }
}
app.UseExceptionHandler(errorApp=>errorApp.Run(async context=>{var feature=context.Features.Get<IExceptionHandlerFeature>();var log=context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("UnhandledApiException");if(feature?.Error is not OperationCanceledException)log.LogError(feature?.Error,"Unhandled API error for {Path}.",context.Request.Path);context.Response.StatusCode=500;context.Response.ContentType="application/problem+json";await context.Response.WriteAsJsonAsync(new{title="An unexpected server error occurred.",status=500});}));
if(app.Environment.IsDevelopment())app.MapOpenApi();
app.UseHttpsRedirection();app.UseRateLimiter();app.UseAuthentication();app.UseAuthorization();app.MapGet("/health",()=>Results.Ok(new{status="ok"})).AllowAnonymous();app.MapControllers();app.Run();
public partial class Program{}
