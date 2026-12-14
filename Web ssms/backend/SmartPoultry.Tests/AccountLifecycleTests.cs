using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class AccountLifecycleTests
{
    [Fact]
    public async Task Invitation_recovery_revocation_and_account_status_use_SQL_and_real_bearer_requests()
    {
        await using var fixture = new DisposableSqlDatabase();
        await fixture.CreateAsync();
        await using var db = fixture.Open();
        await SafeSqlMigrationRunner.MigrateAsync(db);
        var pilot = await PilotFixture.SeedAsync(db);
        var mail = Directory.CreateTempSubdirectory("SmartPoultry_Mail_");
        try
        {
            await using var host=await LocalTestHost.StartAsync("backend/SmartPoultry.Api",new Dictionary<string,string>{
                ["ConnectionStrings__SmartPoultry"]=fixture.ConnectionString,
                ["Authentication__SigningKey"]=Convert.ToHexString(RandomNumberGenerator.GetBytes(48)),
                ["Email__From"]="setup@example.invalid",["Email__TestPickupDirectory"]=mail.FullName
            });
            using var admin=new HttpClient{BaseAddress=host.Address};
            using var member=new HttpClient{BaseAddress=host.Address};
            const string email="new@example.invalid";
            var first=NewPassword();
            var second=NewPassword();
            var third=NewPassword();
            await SignIn(admin,"admin@example.invalid",pilot.Password);
            var provision=await admin.PostAsJsonAsync("api/v1/users",new{fullName="New Member",email,role="FarmOwner"});
            Assert.Equal(HttpStatusCode.Created,provision.StatusCode);
            var payload=await provision.Content.ReadFromJsonAsync<JsonElement>();
            Assert.False(payload.TryGetProperty("initialPassword",out _));
            var uid=payload.GetProperty("uid").GetString();
            Assert.Equal(HttpStatusCode.Unauthorized,(await Login(member,email,first)).StatusCode);
            var invite=ReadToken(mail);
            Assert.Equal(HttpStatusCode.OK,(await Reset(member,email,invite,first)).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest,(await Reset(member,email,invite,first)).StatusCode);
            await SignIn(member,email,first);
            Assert.Equal(HttpStatusCode.OK,(await member.GetAsync("api/v1/profile")).StatusCode);
            Assert.Equal(HttpStatusCode.OK,(await member.PostAsJsonAsync("api/v1/profile/password",new{currentPassword=first,newPassword=second})).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized,(await member.GetAsync("api/v1/profile")).StatusCode);
            await SignIn(member,email,second);
            await member.PostAsJsonAsync("api/v1/auth/forgot-password",new{email});
            var token=ReadToken(mail);
            var hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));
            var row=await db.PasswordResets.SingleAsync(x=>x.TokenHash==hash);
            row.ExpiresAt=DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
            Assert.Equal(HttpStatusCode.BadRequest,(await Reset(member,email,token,third)).StatusCode);
            await member.PostAsJsonAsync("api/v1/auth/forgot-password",new{email});
            Assert.Equal(HttpStatusCode.OK,(await Reset(member,email,ReadToken(mail),third)).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized,(await member.GetAsync("api/v1/profile")).StatusCode);
            await SignIn(member,email,third);
            Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync($"api/v1/users/{uid}/status",new{isActive=false})).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized,(await member.GetAsync("api/v1/profile")).StatusCode);
            Assert.Equal(HttpStatusCode.Unauthorized,(await Login(member,email,third)).StatusCode);
        }
        finally { mail.Delete(true); }
    }

    private static string NewPassword()=>Convert.ToBase64String(RandomNumberGenerator.GetBytes(24))+"aA1!";
    private static Task<HttpResponseMessage> Login(HttpClient client,string email,string password)
        =>client.PostAsJsonAsync("api/v1/auth/login",new{email,password});
    private static Task<HttpResponseMessage> Reset(HttpClient client,string email,string token,string newPassword)
        =>client.PostAsJsonAsync("api/v1/auth/reset-password",new{email,token,newPassword});
    private static async Task SignIn(HttpClient client,string email,string password)
    {
        using var response=await Login(client,email,password);
        response.EnsureSuccessStatusCode();
        var session=await response.Content.ReadFromJsonAsync<JsonElement>();
        client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",session.GetProperty("accessToken").GetString());
    }
    private static string ReadToken(DirectoryInfo dir)
    {
        var file=Assert.Single(dir.GetFiles("*.eml"));
        var content=File.ReadAllText(file.FullName);
        file.Delete();
        var parts=Regex.Split(content,@"\r?\n\r?\n",RegexOptions.None,TimeSpan.FromSeconds(1));
        var body=string.Join("\n\n",parts.Skip(1));
        if(parts[0].Contains("Content-Transfer-Encoding: base64",StringComparison.OrdinalIgnoreCase))
            body=Encoding.UTF8.GetString(Convert.FromBase64String(body));
        body=body.Replace("=\r\n","").Replace("=\n","").Replace("=3D","=");
        var match=Regex.Match(body,@"[?&]token=([A-Za-z0-9_-]+)");
        Assert.True(match.Success,"Expected an account link in test mail.");
        return match.Groups[1].Value;
    }
}
