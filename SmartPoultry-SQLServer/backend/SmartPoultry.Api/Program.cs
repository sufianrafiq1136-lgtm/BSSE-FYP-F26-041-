using FirebaseAdmin;
using Google.Apis.Auth.OAuth2;
using Google.Api.Gax;
using Google.Cloud.Firestore;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Diagnostics;
using System.Text.Json.Serialization;
using SmartPoultry.Api;
using SmartPoultry.Application;
using SmartPoultry.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
// An explicit environment value makes local emulator runs safe even when appsettings
// contains the selected live project ID.
var projectId = Environment.GetEnvironmentVariable("FIREBASE_PROJECT_ID") ?? builder.Configuration["Firebase:ProjectId"];
if (string.IsNullOrWhiteSpace(projectId))
    throw new InvalidOperationException("Set Firebase:ProjectId or FIREBASE_PROJECT_ID before starting SmartPoultry.Api.");

var usingAuthEmulator = !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("FIREBASE_AUTH_EMULATOR_HOST"));
var firebaseCredential = usingAuthEmulator
    ? GoogleCredential.FromAccessToken("owner")
    : GoogleCredential.GetApplicationDefault();
if (firebaseCredential.UnderlyingCredential is UserCredential && string.IsNullOrEmpty(firebaseCredential.QuotaProject))
    firebaseCredential = firebaseCredential.CreateWithQuotaProject(projectId);

var firebaseOptions = new AppOptions
{
    ProjectId = projectId,
    Credential = firebaseCredential
};
var firebaseApp = FirebaseApp.Create(firebaseOptions, "smartpoultry");
var firestore = new FirestoreDbBuilder
{
    ProjectId = projectId,
    EmulatorDetection = EmulatorDetection.EmulatorOrProduction
}.Build();

builder.Services.AddSingleton(firebaseApp);
builder.Services.AddSingleton(firestore);
builder.Services.AddSingleton<IPlatformRepository, FirestorePlatformRepository>();
builder.Services.AddScoped<IAccessPolicy, AccessPolicy>();
builder.Services.AddAuthentication("FirebaseBearer")
    .AddScheme<AuthenticationSchemeOptions, FirebaseBearerHandler>("FirebaseBearer", _ => { });
builder.Services.AddAuthorization();
builder.Services.AddControllers().AddJsonOptions(options => options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
builder.Services.AddOpenApi();

var app = builder.Build();
app.UseExceptionHandler(errorApp => errorApp.Run(async context =>
{
    var feature = context.Features.Get<IExceptionHandlerFeature>();
    var logger = context.RequestServices.GetRequiredService<ILoggerFactory>().CreateLogger("UnhandledApiException");
    if (feature?.Error is not OperationCanceledException)
        logger.LogError(feature?.Error, "Unhandled API error for {Path}.", context.Request.Path);
    context.Response.StatusCode = StatusCodes.Status500InternalServerError;
    context.Response.ContentType = "application/problem+json";
    await context.Response.WriteAsJsonAsync(new { title = "An unexpected server error occurred.", status = 500 });
}));
if (app.Environment.IsDevelopment()) app.MapOpenApi();
app.UseHttpsRedirection();
app.UseAuthentication();
app.UseAuthorization();
app.MapGet("/health", () => Results.Ok(new { status = "ok" })).AllowAnonymous();
app.MapControllers();
app.Run();

public partial class Program { }
