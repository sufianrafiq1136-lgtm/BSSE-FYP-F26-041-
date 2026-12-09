using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using SmartPoultry.Domain;

namespace SmartPoultry.Application;

public sealed record PlatformTokenClaims(string Uid,string FullName,string Email,string Role,long Expires);

public static class PlatformAccessToken
{
    private static readonly JsonSerializerOptions Json=new(JsonSerializerDefaults.Web);
    private static string B64(byte[] value)=>Convert.ToBase64String(value).TrimEnd('=').Replace('+','-').Replace('/','_');
    private static byte[] FromB64(string value)=>Convert.FromBase64String(value.Replace('-','+').Replace('_','/')+new string('=',(4-value.Length%4)%4));
    public static string Create(UserProfile user,string secret,TimeSpan? lifetime=null)
    {
        var header=B64(Encoding.UTF8.GetBytes("{\"alg\":\"HS256\",\"typ\":\"JWT\"}"));
        var payload=B64(JsonSerializer.SerializeToUtf8Bytes(new PlatformTokenClaims(user.Uid,user.FullName,user.Email,user.Role.ToString(),DateTimeOffset.UtcNow.Add(lifetime??TimeSpan.FromHours(8)).ToUnixTimeSeconds()),Json));
        var unsigned=$"{header}.{payload}";var signature=HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret),Encoding.ASCII.GetBytes(unsigned));return $"{unsigned}.{B64(signature)}";
    }
    public static PlatformTokenClaims? Validate(string token,string secret)
    {
        var parts=token.Split('.');if(parts.Length!=3)return null;
        try{var unsigned=$"{parts[0]}.{parts[1]}";var expected=HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret),Encoding.ASCII.GetBytes(unsigned));var actual=FromB64(parts[2]);if(!CryptographicOperations.FixedTimeEquals(expected,actual))return null;var claims=JsonSerializer.Deserialize<PlatformTokenClaims>(FromB64(parts[1]),Json);if(claims is null||claims.Expires<=DateTimeOffset.UtcNow.ToUnixTimeSeconds()||string.IsNullOrWhiteSpace(claims.Uid)||!Enum.TryParse<UserRole>(claims.Role,true,out _))return null;return claims;}catch{return null;}
    }
}
