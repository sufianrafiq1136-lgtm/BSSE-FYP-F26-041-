using System.Security.Cryptography;

namespace SmartPoultry.Infrastructure;

public static class PasswordHashing
{
    private const int Iterations=210_000;
    public static string Hash(string password)
    {
        var salt=RandomNumberGenerator.GetBytes(16);var hash=Rfc2898DeriveBytes.Pbkdf2(password,salt,Iterations,HashAlgorithmName.SHA256,32);
        return $"pbkdf2-sha256${Iterations}${Convert.ToBase64String(salt)}${Convert.ToBase64String(hash)}";
    }
    public static bool Verify(string encoded,string password)
    {
        var parts=encoded.Split('$');if(parts.Length!=4||parts[0]!="pbkdf2-sha256"||!int.TryParse(parts[1],out var rounds)||rounds<100_000||rounds>2_000_000)return false;
        try{var salt=Convert.FromBase64String(parts[2]);var expected=Convert.FromBase64String(parts[3]);var actual=Rfc2898DeriveBytes.Pbkdf2(password,salt,rounds,HashAlgorithmName.SHA256,expected.Length);return CryptographicOperations.FixedTimeEquals(expected,actual);}catch(FormatException){return false;}
    }
}
