using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

public sealed class ShedAccessTests
{
    [Fact]
    public async Task Existing_sessions_observe_membership_grants_and_role_changes()
    {
        await using var fixture=new DisposableSqlDatabase();
        await fixture.CreateAsync();
        await using var db=fixture.Open();
        await SafeSqlMigrationRunner.MigrateAsync(db);
        var pilot=await PilotFixture.SeedAsync(db);
        await using var host=await LocalTestHost.StartAsync("backend/SmartPoultry.Api",new Dictionary<string,string>{
            ["ConnectionStrings__SmartPoultry"]=fixture.ConnectionString,
            ["Authentication__SigningKey"]=Convert.ToHexString(RandomNumberGenerator.GetBytes(48))
        });
        async Task<HttpClient> SignIn(string user)
        {
            var client=new HttpClient {BaseAddress=new Uri(host.Address,"api/v1/")};
            using var response=await client.PostAsJsonAsync("auth/login",new {email=user+"@example.invalid",password=pilot.Password});
            response.EnsureSuccessStatusCode();
            var session=await response.Content.ReadFromJsonAsync<JsonElement>();
            client.DefaultRequestHeaders.Authorization=new AuthenticationHeaderValue("Bearer",session.GetProperty("accessToken").GetString());
            return client;
        }
        using var staff=await SignIn("staff");
        using var manager=await SignIn("manager");
        using var owner=await SignIn("owner1");
        using var other=await SignIn("owner2");
        using var admin=await SignIn("admin");
        var farm=$"farms/{pilot.North.Id}";
        var shed=$"sheds/{pilot.A.Id}";
        var batch=$"batches/{pilot.Active.Id}";
        var edit=new {fullName="Pilot field manager",phoneNumber=(string?)null,role="FarmManager"};
        Assert.Equal(HttpStatusCode.Forbidden,(await other.GetAsync(farm)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await other.PostAsJsonAsync($"farms/{pilot.South.Id}/managers",new{managerUid="staff"})).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.GetAsync($"sheds/{pilot.B.Id}")).StatusCode);
        Assert.Empty((await staff.GetFromJsonAsync<JsonElement[]>(farm+"/managers"))!);
        Assert.Single((await staff.GetFromJsonAsync<JsonElement[]>("sheds"))!);
        Assert.Equal(HttpStatusCode.OK,(await staff.GetAsync(batch)).StatusCode);
        (await staff.PostAsJsonAsync("issues",new{shedId=pilot.A.Id,message="Check the drinker line"})).EnsureSuccessStatusCode();
        Assert.Single((await staff.GetFromJsonAsync<JsonElement[]>("issues"))!);
        Assert.Single((await owner.GetFromJsonAsync<JsonElement[]>("issues"))!);
        Assert.Empty((await other.GetFromJsonAsync<JsonElement[]>("issues"))!);
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.PostAsync(batch+"/complete",null)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("users/staff",edit)).StatusCode);
        (await owner.PutAsJsonAsync(farm+"/assignments/manager/sheds",new[]{pilot.B.Id})).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await manager.GetAsync(batch)).StatusCode);
        (await owner.PutAsJsonAsync(farm+"/assignments/staff/sheds",Array.Empty<string>())).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.GetAsync(shed)).StatusCode);
        Assert.Empty((await staff.GetFromJsonAsync<JsonElement[]>("daily-operations"))!);
        Assert.Empty((await staff.GetFromJsonAsync<JsonElement[]>("issues"))!);
        var summary=await staff.GetFromJsonAsync<JsonElement>("dashboard/summary");
        Assert.Equal(0,summary.GetProperty("shedCount").GetInt32());
        (await owner.DeleteAsync(farm+"/managers/staff")).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await staff.GetAsync(farm)).StatusCode);
        (await admin.PutAsJsonAsync("users/staff",edit)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Unauthorized,(await staff.GetAsync("profile")).StatusCode);
        var matches=await admin.GetFromJsonAsync<JsonElement>("users/search?role=FarmManager&active=true&search=field&pageSize=1");
        Assert.Equal("staff",matches.GetProperty("items")[0].GetProperty("uid").GetString());
    }
}
