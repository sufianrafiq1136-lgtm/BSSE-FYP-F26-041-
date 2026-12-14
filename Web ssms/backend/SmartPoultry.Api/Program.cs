using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.IdentityModel.Tokens;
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
var provisioning = args.Contains("--provision", StringComparer.Ordinal);
var seedAdmin = args.Contains("--seed-admin", StringComparer.Ordinal);
if (provisioning || seedAdmin)
{
    var explicitConnection = Environment.GetEnvironmentVariable("SMARTPOULTRY_MIGRATIONS_CONNECTION");
    if (string.IsNullOrWhiteSpace(explicitConnection))
        throw new InvalidOperationException("Set SMARTPOULTRY_MIGRATIONS_CONNECTION for this maintenance operation.");
    await using var db = new SqlPlatformDbContext(new DbContextOptionsBuilder<SqlPlatformDbContext>()
        .UseSqlServer(explicitConnection).Options);
    if (provisioning) await SafeSqlMigrationRunner.MigrateAsync(db);
    if (seedAdmin)
    {
        var email = Environment.GetEnvironmentVariable("SMARTPOULTRY_INITIAL_ADMIN_EMAIL")?.Trim();
        var password = Environment.GetEnvironmentVariable("SMARTPOULTRY_INITIAL_ADMIN_PASSWORD");
        if (!System.Net.Mail.MailAddress.TryCreate(email, out _) || email!.Length > 254 || password is null || password.Length is < 12 or > 128)
            throw new InvalidOperationException("Supply a valid initial administrator email and a 12–128 character password.");
        if (await db.Users.AnyAsync(u => u.Role == "SuperAdmin"))
            throw new InvalidOperationException("A platform administrator already exists.");
        var admin = new SqlUser { Uid = Guid.NewGuid().ToString("N"), FullName = "Platform Administrator",
            Email = email, NormalizedEmail = email.ToUpperInvariant(), Role = "SuperAdmin",
            IsActive = true, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow };
        admin.PasswordHash = new PasswordHasher<SqlUser>().HashPassword(admin,password);
        db.Users.Add(admin);
        await db.SaveChangesAsync();
    }
    return;
}
var signingKey=builder.Configuration["Authentication:SigningKey"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_TOKEN_KEY");
if(string.IsNullOrWhiteSpace(signingKey)||System.Text.Encoding.UTF8.GetByteCount(signingKey)<32)throw new InvalidOperationException("Configure a signing key of at least 32 bytes.");
builder.Services.AddHttpContextAccessor();
builder.Services.AddDbContext<SqlPlatformDbContext>(options=>options.UseSqlServer(connection));
builder.Services.AddScoped<IPlatformRepository,SqlServerPlatformRepository>();
builder.Services.AddScoped<IAccountService,SqlAccountService>();
builder.Services.AddScoped<IPasswordResetService,SqlPasswordResetService>();
builder.Services.AddScoped<IAccessPolicy,AccessPolicy>();
builder.Services.AddIdentityCore<SqlUser>(options =>
{
    options.Password.RequiredLength = 12;
    options.Password.RequiredUniqueChars = 4;
}).AddUserStore<PlatformIdentityStore>();
builder.Services.AddScoped<IPasswordHasher<SqlUser>,CompatiblePasswordHasher>();
var tokens = new SessionTokens(signingKey, builder.Configuration["Authentication:Issuer"] ?? "SmartPoultry",
    builder.Configuration["Authentication:Audience"] ?? "SmartPoultry.Api");
builder.Services.AddSingleton(tokens);
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.MapInboundClaims = false;
    options.TokenValidationParameters = tokens.Parameters;
    options.Events = new JwtBearerEvents { OnTokenValidated = async context =>
    {
        var db = context.HttpContext.RequestServices.GetRequiredService<SqlPlatformDbContext>();
        var principal = context.Principal!;
        var id = principal.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
        var row = await db.Users.AsNoTracking().Where(u=>u.Uid==id)
            .Select(u=>new { u.IsActive,u.MustChangePassword,u.SecurityStamp,u.Role }).SingleOrDefaultAsync(context.HttpContext.RequestAborted);
        if (row == null || !row.IsActive || row.MustChangePassword || row.SecurityStamp.ToString("N") != principal.FindFirst("sv")?.Value
            || !principal.IsInRole(row.Role)) context.Fail("Session expired.");
    }};
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options=>
{
    options.RejectionStatusCode=StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth",context=>RateLimitPartition.GetFixedWindowLimiter(
        (context.Connection.RemoteIpAddress?.ToString() ?? "unknown") + ":" + context.Request.Path.Value?.ToLowerInvariant(),
        _=>new FixedWindowRateLimiterOptions{PermitLimit=10,Window=TimeSpan.FromMinutes(1),QueueLimit=0,AutoReplenishment=true}));
});
builder.Services.AddControllers().AddJsonOptions(options=>options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddOpenApi();
var app=builder.Build();
app.UseExceptionHandler(errorApp=>errorApp.Run(async context=>{var feature=context.Features.Get<IExceptionHandlerFeature>();if(feature?.Error?.GetBaseException() is Microsoft.Data.SqlClient.SqlException { Number:1205 }){
    context.Response.StatusCode=409;
    await context.Response.WriteAsJsonAsync(new {error="conflict",message="Another change was made at the same time. Refresh and try again."});
    return;
}var log=context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("UnhandledApiException");if(feature?.Error is not OperationCanceledException)log.LogError(feature?.Error,"Unhandled API error for {Path}.",context.Request.Path);context.Response.StatusCode=500;context.Response.ContentType="application/problem+json";await context.Response.WriteAsJsonAsync(new{title="An unexpected server error occurred.",status=500});}));
if(app.Environment.IsDevelopment())app.MapOpenApi();
app.UseHttpsRedirection();app.UseRateLimiter();app.UseAuthentication();app.UseAuthorization();app.MapGet("/health",()=>Results.Ok(new{status="ok"})).AllowAnonymous();app.MapGet("/health/ready", async (SqlPlatformDbContext db, CancellationToken ct) =>
{
    try
    {
        if (!await db.Database.CanConnectAsync(ct) || (await db.Database.GetPendingMigrationsAsync(ct)).Any())
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        return Results.Ok(new { status = "ready" });
    }
    catch (Exception ex) when (ex is not OperationCanceledException)
    {
        return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
    }
}).AllowAnonymous();
app.MapControllers();
app.Run();
public partial class Program{}
