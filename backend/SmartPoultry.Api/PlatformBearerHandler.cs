using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;
using SmartPoultry.Application;

namespace SmartPoultry.Api;

public sealed class PlatformBearerHandler(IOptionsMonitor<AuthenticationSchemeOptions> options,ILoggerFactory logger,UrlEncoder encoder,IConfiguration configuration,IPlatformRepository repository)
    :AuthenticationHandler<AuthenticationSchemeOptions>(options,logger,encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header=Request.Headers.Authorization.ToString();if(string.IsNullOrWhiteSpace(header))return AuthenticateResult.NoResult();
        if(!header.StartsWith("Bearer ",StringComparison.OrdinalIgnoreCase))return AuthenticateResult.Fail("Bearer token required.");
        var secret=configuration["Authentication:SigningKey"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_TOKEN_KEY");
        var claims=secret is null?null:PlatformAccessToken.Validate(header[7..].Trim(),secret);if(claims is null)return AuthenticateResult.Fail("Invalid or expired access token.");
        var profile=await repository.GetUserAsync(claims.Uid,Context.RequestAborted);if(profile is null||!profile.IsActive)return AuthenticateResult.Fail("Account is unavailable.");
        var identity=new ClaimsIdentity(new[]{new Claim(ClaimTypes.NameIdentifier,profile.Uid),new Claim(ClaimTypes.Name,profile.FullName),new Claim(ClaimTypes.Email,profile.Email),new Claim(ClaimTypes.Role,profile.Role.ToString()),new Claim("mustChangePassword",profile.MustChangePassword.ToString().ToLowerInvariant())},Scheme.Name);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity),Scheme.Name));
    }
}
