using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

public sealed class SessionTokens(string secret,string issuer,string audience)
{
    private readonly SymmetricSecurityKey key = new(Encoding.UTF8.GetBytes(secret));
    public TokenValidationParameters Parameters => new()
    {
        ValidIssuer=issuer,ValidAudience=audience,IssuerSigningKey=key,
        ValidateIssuer=true,ValidateAudience=true,ValidateLifetime=true,ValidateIssuerSigningKey=true,
        RequireSignedTokens=true,RequireExpirationTime=true,ValidAlgorithms=[SecurityAlgorithms.HmacSha256],
        RoleClaimType=ClaimTypes.Role,NameClaimType=ClaimTypes.Name,ClockSkew=TimeSpan.Zero
    };

    public string Issue(UserProfile user)
    {
        var now=DateTime.UtcNow;
        var claims=new[] {new Claim(ClaimTypes.NameIdentifier,user.Uid),new Claim(ClaimTypes.Name,user.FullName),
            new Claim(ClaimTypes.Role,user.Role.ToString()),new Claim("sv",user.SessionVersion.ToString("N"))};
        var jwt=new JwtSecurityToken(issuer,audience,claims,now,now.AddMinutes(45),
            new SigningCredentials(key,SecurityAlgorithms.HmacSha256));
        return new JwtSecurityTokenHandler().WriteToken(jwt);
    }
}
