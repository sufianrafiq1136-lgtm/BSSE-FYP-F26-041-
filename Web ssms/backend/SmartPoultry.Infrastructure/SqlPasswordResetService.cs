using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Hosting;
using System.Net;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Infrastructure;

public sealed class SqlPasswordResetService(SqlPlatformDbContext db,IConfiguration configuration,UserManager<SqlUser> users,IHostEnvironment environment,ILogger<SqlPasswordResetService> logger) : IPasswordResetService
{
    public async Task RequestAsync(string email,CancellationToken ct)
    {
        var normalized=email.Trim().ToUpperInvariant();
        var user=await db.Users.FirstOrDefaultAsync(x=>x.NormalizedEmail==normalized&&x.IsActive,ct);
        if(user is null)return;

        var smtpHost=configuration["Email:SmtpHost"];
        var from=configuration["Email:From"];
        var pickup = environment.IsEnvironment("Testing") ? configuration["Email:TestPickupDirectory"] : null;
        if((string.IsNullOrWhiteSpace(smtpHost) && string.IsNullOrEmpty(pickup)) || string.IsNullOrWhiteSpace(from))
        {
            logger.LogWarning("Password reset email is not configured; no reset message was sent.");
            return;
        }

        var rawToken=Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+','-').Replace('/','_');
        var hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(rawToken)));
        var now=DateTime.UtcNow;
        var old=await db.PasswordResets.Where(x=>x.Uid==user.Uid&&x.UsedAt==null).ToListAsync(ct);
        foreach(var token in old)token.UsedAt=now;
        db.PasswordResets.Add(new SqlPasswordReset{Uid=user.Uid,IssuedStamp=user.SecurityStamp,TokenHash=hash,ExpiresAt=now.AddMinutes(30),CreatedAt=now});
        await db.SaveChangesAsync(ct);

        var baseUrl=(configuration["WebApp:BaseUrl"]??"http://localhost:5279").TrimEnd('/');
        if (!Uri.TryCreate(baseUrl,UriKind.Absolute,out var origin) || (origin.Scheme != Uri.UriSchemeHttps && !origin.IsLoopback)) throw new InvalidOperationException("Configure a secure web origin.");
        var page = user.MustChangePassword ? "Setup" : "ResetPassword";
        var link=$"{baseUrl}/Auth/{page}?email={Uri.EscapeDataString(user.Email)}&token={Uri.EscapeDataString(rawToken)}";
        try
        {
            using var message=new MailMessage(from,user.Email,user.MustChangePassword ? "Set up your SmartPoultry account" : "SmartPoultry password reset",$"Use this link within 30 minutes to reset your password:\r\n\r\n{link}\r\n\r\nIf you did not request this, ignore this email.") { IsBodyHtml=false };
            var port=int.TryParse(configuration["Email:SmtpPort"],out var configuredPort)?configuredPort:587;
            var enableSsl=!bool.TryParse(configuration["Email:EnableSsl"],out var configuredSsl)||configuredSsl;
            using var client=new SmtpClient(smtpHost,port)
            {
                EnableSsl=enableSsl,
                Credentials=string.IsNullOrWhiteSpace(configuration["Email:Username"])?CredentialCache.DefaultNetworkCredentials:
                    new NetworkCredential(configuration["Email:Username"],configuration["Email:Password"])
            };
            if (!string.IsNullOrEmpty(pickup)) { client.EnableSsl=false; client.DeliveryMethod=SmtpDeliveryMethod.SpecifiedPickupDirectory; client.PickupDirectoryLocation=pickup; }
            await client.SendMailAsync(message,ct);
        }
        catch(Exception ex) when(ex is not OperationCanceledException)
        {
            var row=await db.PasswordResets.FirstOrDefaultAsync(x=>x.TokenHash==hash,ct);
            if(row is not null){row.UsedAt=DateTime.UtcNow;await db.SaveChangesAsync(ct);}
            logger.LogError(ex,"Password reset delivery failed for account {Uid}.",user.Uid);
        }
    }

    public async Task<bool> ResetAsync(string email,string token,string newPassword,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(token)||newPassword.Length is < 8 or > 128)
            throw new DomainRuleException("validation_error","Use a valid reset link and a password between 8 and 128 characters.");
        var tokenHash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
        await using var transaction=await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable,ct);
        var row=await db.PasswordResets.FirstOrDefaultAsync(x=>x.TokenHash==tokenHash,ct);
        var user=row is null?null:await db.Users.FirstOrDefaultAsync(x=>x.Uid==row.Uid&&x.NormalizedEmail==email.Trim().ToUpperInvariant()&&x.IsActive,ct);
        if(row is null||user is null||row.UsedAt is not null||row.IssuedStamp!=user.SecurityStamp||row.ExpiresAt<=DateTime.UtcNow)return false;
        foreach (var validator in users.PasswordValidators)
            SqlAccountService.Require(await validator.ValidateAsync(users,user,newPassword));
        user.PasswordHash = users.PasswordHasher.HashPassword(user,newPassword);
        user.MustChangePassword = false;
        SqlAccountService.Require(await users.UpdateSecurityStampAsync(user));
        row.UsedAt=DateTime.UtcNow;
        var other=await db.PasswordResets.Where(x=>x.Uid==user.Uid&&x.Id!=row.Id&&x.UsedAt==null).ToListAsync(ct);
        foreach(var reset in other)reset.UsedAt=DateTime.UtcNow;
        await db.SaveChangesAsync(ct);await transaction.CommitAsync(ct);return true;
    }
}
