using System.Security.Claims;
using System.Text.Encodings.Web;
using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using SmartPoultry.Application;

namespace SmartPoultry.Api;

public sealed class FirebaseBearerHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    FirebaseApp firebaseApp,
    IPlatformRepository repository)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    private int? challengeStatusCode;

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        challengeStatusCode = null;
        var header = Request.Headers.Authorization.ToString();
        if (string.IsNullOrWhiteSpace(header)) return AuthenticateResult.NoResult();
        if (!header.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)) return Fail("Bearer token required.", StatusCodes.Status401Unauthorized);
        var token = header[7..].Trim();
        if (token.Length is < 20 or > 10000) return Fail("Invalid bearer token.", StatusCodes.Status401Unauthorized);
        try
        {
            // Verify the Firebase signature, issuer, project audience and expiration. Do not
            // request a second Firebase Auth user lookup here: local ADC often has Firestore
            // access but lacks firebaseauth.users.get. The active Firestore profile is checked
            // below on every request and supplies the authoritative account status and role.
            var decoded = await FirebaseAuth.GetAuth(firebaseApp).VerifyIdTokenAsync(token, checkRevoked: false, cancellationToken: Context.RequestAborted);
            var profile = await repository.GetUserAsync(decoded.Uid, Context.RequestAborted);
            if (profile is null && decoded.Claims.TryGetValue("email", out var emailClaim) && emailClaim is string email && !string.IsNullOrWhiteSpace(email))
            {
                var fullName = decoded.Claims.TryGetValue("name", out var nameClaim) ? nameClaim?.ToString() : null;
                var phoneNumber = decoded.Claims.TryGetValue("phone_number", out var phoneClaim) ? phoneClaim?.ToString() : null;
                profile = await repository.RestoreOwnerProfileFromFarmAsync(decoded.Uid, email, fullName ?? "", phoneNumber, Context.RequestAborted);
                if (profile is not null)
                    Logger.LogInformation("Restored missing owner profile for Firebase UID {FirebaseUid} from its existing farm.", decoded.Uid);
            }
            if (profile is null)
            {
                Logger.LogWarning("Firebase token was valid, but no Firestore users profile matched UID {FirebaseUid}.", decoded.Uid);
                return Fail("Account profile is unavailable.", StatusCodes.Status404NotFound);
            }
            if (!profile.IsActive)
            {
                Logger.LogWarning("Firebase token was valid, but Firestore users profile for UID {FirebaseUid} is inactive.", decoded.Uid);
                return Fail("Account profile is inactive.", StatusCodes.Status403Forbidden);
            }
            var claims = new[]
            {
                new Claim(ClaimTypes.NameIdentifier, profile.Uid),
                new Claim(ClaimTypes.Name, profile.FullName),
                new Claim(ClaimTypes.Email, profile.Email),
                new Claim(ClaimTypes.Role, profile.Role.ToString()),
                new Claim("preferredLanguage", profile.PreferredLanguage)
            };
            var identity = new ClaimsIdentity(claims, Scheme.Name);
            return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), Scheme.Name));
        }
        catch (FirebaseAuthException ex)
        {
            if (string.Equals(ex.AuthErrorCode.ToString(), "CertificateFetchFailed", StringComparison.Ordinal))
            {
                Logger.LogWarning(ex, "Firebase token certificates could not be fetched; authentication is temporarily unavailable.");
                return Fail("Firebase token verification is temporarily unavailable.", StatusCodes.Status503ServiceUnavailable);
            }
            Logger.LogInformation("Firebase authentication rejected ({AuthErrorCode}).", ex.AuthErrorCode);
            return Fail("Invalid or expired Firebase ID token.", StatusCodes.Status401Unauthorized);
        }
        catch (OperationCanceledException) when (Context.RequestAborted.IsCancellationRequested) { return Fail("Request canceled.", StatusCodes.Status503ServiceUnavailable); }
        catch (Exception ex)
        {
            Logger.LogError(ex, "Authentication verification failed.");
            return Fail("Authentication service unavailable.", StatusCodes.Status503ServiceUnavailable);
        }
    }

    protected override Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        if (challengeStatusCode is not int statusCode) return base.HandleChallengeAsync(properties);
        Response.StatusCode = statusCode;
        return Task.CompletedTask;
    }

    private AuthenticateResult Fail(string message, int statusCode)
    {
        challengeStatusCode = statusCode;
        return AuthenticateResult.Fail(message);
    }
}
