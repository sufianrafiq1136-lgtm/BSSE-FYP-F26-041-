using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[ApiController]
[Route("api/v1")]
public sealed class OnboardingController(FirebaseApp app, IPlatformRepository repository, ILogger<OnboardingController> logger) : ControllerBase
{
    [AllowAnonymous]
    [HttpPost("onboarding/owner")]
    public async Task<IActionResult> RegisterOwner(OwnerRegistrationInput input, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.FullName) || input.FullName.Trim().Length > 120 ||
            (input.PhoneNumber?.Length ?? 0) > 40)
            return BadRequest(new { error = "validation_error", message = "Provide a name (up to 120 characters) and an optional phone number (up to 40 characters)." });

        var authorization = Request.Headers.Authorization.ToString();
        if (!authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase))
            return Unauthorized(new { error = "invalid_token", message = "A Firebase ID token is required." });

        var idToken = authorization[7..].Trim();
        if (idToken.Length is < 20 or > 10000)
            return Unauthorized(new { error = "invalid_token", message = "The Firebase ID token is invalid." });

        FirebaseToken decoded;
        try
        {
            decoded = await FirebaseAuth.GetAuth(app).VerifyIdTokenAsync(idToken, checkRevoked: false, cancellationToken: ct);
        }
        catch (FirebaseAuthException)
        {
            return Unauthorized(new { error = "invalid_token", message = "The Firebase ID token is invalid or expired." });
        }

        if (!decoded.Claims.TryGetValue("email", out var emailValue) || emailValue is not string email ||
            string.IsNullOrWhiteSpace(email) || email.Length > 254 || !email.Contains('@'))
            return BadRequest(new { error = "email_required", message = "Create the account with an email sign-in method." });

        try
        {
            await repository.RegisterFarmOwnerAsync(decoded.Uid, input.FullName.Trim(), email.Trim(), input.PhoneNumber, ct);
            return Created("/api/v1/profile", new { uid = decoded.Uid, role = UserRole.FarmOwner.ToString() });
        }
        catch (DomainRuleException ex) when (ex.Code == "account_exists")
        {
            return Conflict(new { error = ex.Code, message = "An account profile already exists for this Firebase user. Sign in instead." });
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(ex, "Farm owner onboarding failed for Firebase UID {FirebaseUid}.", decoded.Uid);
            throw;
        }
    }
}

public sealed record OwnerRegistrationInput(string FullName, string? PhoneNumber);
