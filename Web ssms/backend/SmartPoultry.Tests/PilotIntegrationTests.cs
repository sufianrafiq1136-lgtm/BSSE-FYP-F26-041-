using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class PilotIntegrationTests
{
    [Fact]
    public async Task Actual_api_and_mvc_use_disposable_pilot_data()
    {
        await using var fixture = new DisposableSqlDatabase();
        await fixture.CreateAsync();
        await using var db = fixture.Open();
        await using var api = await LocalTestHost.StartAsync("backend/SmartPoultry.Api",new Dictionary<string,string>{
            ["ConnectionStrings__SmartPoultry"]=fixture.ConnectionString,
            ["Authentication__SigningKey"]=Convert.ToHexString(RandomNumberGenerator.GetBytes(48))
        });
        using var client = new HttpClient { BaseAddress = api.Address };
        Assert.Equal(HttpStatusCode.ServiceUnavailable,(await client.GetAsync("/health/ready")).StatusCode);
        Assert.Empty(await db.Database.GetAppliedMigrationsAsync());
        await SafeSqlMigrationRunner.MigrateAsync(db);
        Assert.Equal(HttpStatusCode.OK,(await client.GetAsync("/health/ready")).StatusCode);
        Assert.Empty(await db.Users.ToListAsync());
        var pilot = await PilotFixture.SeedAsync(db);
        await using var mvc = await LocalTestHost.StartAsync("web/SmartPoultry.Web",new Dictionary<string,string>{
            ["PlatformApi__BaseUrl"]=api.Address.ToString()
        });
        using var browser = new HttpClient(new HttpClientHandler { AllowAutoRedirect=false }) { BaseAddress=mvc.Address };
        Assert.Equal(HttpStatusCode.OK,(await browser.GetAsync("/Auth/Login")).StatusCode);
        Assert.Equal(HttpStatusCode.Redirect,(await browser.GetAsync("/Users")).StatusCode);
        foreach(var (id,count) in new[]{("admin",2),("owner1",1),("owner2",1),("manager",2),("staff",1)})
        {
            var login = await client.PostAsJsonAsync("/api/v1/auth/login",new {email=id+"@example.invalid",password=pilot.Password});
            login.EnsureSuccessStatusCode();
            var session = await login.Content.ReadFromJsonAsync<JsonElement>();
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",session.GetProperty("accessToken").GetString());
            var summary = await client.GetFromJsonAsync<JsonElement>("/api/v1/dashboard/summary");
            Assert.Equal(count,summary.GetProperty("farmCount").GetInt32());
            if(id=="owner1") Assert.Equal(598,summary.GetProperty("currentBirdCount").GetInt32());
        }
        foreach(var (id, expected) in new[]{("admin","Platform overview"),("owner1","Farm overview"),("manager","Operations overview"),("staff","My assigned work")})
        {
            using var signedIn=new HttpClient(new HttpClientHandler{AllowAutoRedirect=false}){BaseAddress=mvc.Address};
            var loginPage=await signedIn.GetAsync("/Auth/Login");
            var html=await loginPage.Content.ReadAsStringAsync();
            var token=System.Text.RegularExpressions.Regex.Match(html,@"<input[^>]*name=""__RequestVerificationToken""[^>]*value=""([^""]+)""").Groups[1].Value;
            Assert.False(string.IsNullOrEmpty(token));
            var antiCookies=loginPage.Headers.GetValues("Set-Cookie").Select(x=>x.Split(';')[0]).ToArray();
            signedIn.DefaultRequestHeaders.Add("Cookie",string.Join("; ",antiCookies));
            using var signIn=await signedIn.PostAsync("/Auth/Login",new FormUrlEncodedContent(new Dictionary<string,string>{
                ["email"]=id+"@example.invalid",["password"]=pilot.Password,["__RequestVerificationToken"]=token
            }));
            Assert.Equal(HttpStatusCode.Redirect,signIn.StatusCode);
            var sessionCookie=signIn.Headers.GetValues("Set-Cookie").First(x=>x.StartsWith("SmartPoultry.Session=",StringComparison.Ordinal)).Split(';')[0];
            signedIn.DefaultRequestHeaders.Remove("Cookie");
            signedIn.DefaultRequestHeaders.Add("Cookie",string.Join("; ",antiCookies.Append(sessionCookie)));
            using var dashboard=await signedIn.GetAsync("/");
            Assert.Equal(HttpStatusCode.OK,dashboard.StatusCode);
            var page=await dashboard.Content.ReadAsStringAsync();
            Assert.Contains(expected,page);
            Assert.Contains("aria-label=\"Notifications and updates\"",page);
            Assert.Contains("Open profile menu",page);
            if(id=="staff"){
                Assert.Contains("Broiler House A",page);
                Assert.DoesNotContain("href=\"/Batches\"",page);
            }
            Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/Operations/Notifications")).StatusCode);
            if(id=="owner1"){
                Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/Team/Index")).StatusCode);
                using var filtered=await signedIn.GetAsync("/Farms?search=Valley&farmType=Broiler&active=true");
                var filteredHtml=await filtered.Content.ReadAsStringAsync();
                Assert.Equal(HttpStatusCode.OK,filtered.StatusCode);
                Assert.Contains("Green Valley North Cooperative",filteredHtml);
                Assert.DoesNotContain("Southern Fields",filteredHtml);
                using var filteredSheds=await signedIn.GetAsync("/Sheds?search=House%20A&status=Active");
                var filteredShedsHtml=await filteredSheds.Content.ReadAsStringAsync();
                Assert.Equal(HttpStatusCode.OK,filteredSheds.StatusCode);
                Assert.Contains("Broiler House A",filteredShedsHtml);
                Assert.DoesNotContain("Broiler House B",filteredShedsHtml);
                using var filteredBatches=await signedIn.GetAsync("/Batches?search=Spring&status=Active");
                var filteredBatchesHtml=await filteredBatches.Content.ReadAsStringAsync();
                Assert.Equal(HttpStatusCode.OK,filteredBatches.StatusCode);
                Assert.Contains("Spring cycle",filteredBatchesHtml);
                Assert.DoesNotContain("Winter cycle",filteredBatchesHtml);
            }
            if(id=="staff"){
                Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/DailyOperations/Create")).StatusCode);
                using var issues=await signedIn.GetAsync("/Operations/Issues");
                Assert.Equal(HttpStatusCode.OK,issues.StatusCode);
                var issueHtml=await issues.Content.ReadAsStringAsync();
                var issueToken=System.Text.RegularExpressions.Regex.Match(issueHtml,@"<input[^>]*name=""__RequestVerificationToken""[^>]*value=""([^""]+)""").Groups[1].Value;
                using var report=await signedIn.PostAsync("/Operations/Report",new FormUrlEncodedContent(new Dictionary<string,string>{
                    ["shedId"]=pilot.A.Id,["message"]="Test ventilation warning",["__RequestVerificationToken"]=issueToken
                }));
                Assert.Equal(HttpStatusCode.Redirect,report.StatusCode);
                using var notices=await signedIn.GetAsync("/Operations/Notifications");
                Assert.Contains("Test ventilation warning",await notices.Content.ReadAsStringAsync());
                Assert.Equal(HttpStatusCode.Redirect,(await signedIn.GetAsync("/Users")).StatusCode);
            }
            if(id=="admin"){
                Assert.Contains("Registered users",page);
                Assert.Contains("Inactive accounts",page);
                Assert.Contains("Platform settings",page);
                Assert.Contains("System health",page);
                Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/Users")).StatusCode);
                Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/Operations/Activity")).StatusCode);
                Assert.Equal(HttpStatusCode.OK,(await signedIn.GetAsync("/Platform/Settings")).StatusCode);
                using var health=await signedIn.GetAsync("/Platform/Health");
                var healthHtml=await health.Content.ReadAsStringAsync();
                Assert.True(health.StatusCode==HttpStatusCode.OK,$"Platform health returned {(int)health.StatusCode}: {healthHtml}");
                Assert.Contains("Healthy",healthHtml);
                Assert.Contains("Ready",healthHtml);
            }
            else Assert.Equal(HttpStatusCode.Redirect,(await signedIn.GetAsync("/Platform/Settings")).StatusCode);
        }
    }
}
