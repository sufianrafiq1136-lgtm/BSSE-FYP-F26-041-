using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class DashboardController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
{
    [HttpGet("dashboard/summary")]
    public async Task<IActionResult> Summary(CancellationToken ct)=>Ok(await Repository.GetDashboardAsync(Uid,Role,ct));
    [HttpGet("profile/overview")]
    public async Task<IActionResult> ProfileOverview(CancellationToken ct)=>Ok(await Repository.GetShedsOverviewAsync(Uid,Role,ct));
    [HttpGet("issues")]
    public async Task<IActionResult> Issues(CancellationToken ct)=>Ok(await Repository.GetIssuesAsync(Uid,Role,ct));
    [HttpPost("issues")]
    public async Task<IActionResult> Report(IssueInput input,CancellationToken ct)
    {
        try{await Repository.ReportIssueAsync(Uid,Role,input,ct);return NoContent();}
        catch(DomainRuleException ex){return Rule(ex);}
    }
    [HttpGet("activity")]
    public async Task<IActionResult> Activity(CancellationToken ct)=>Ok(await Repository.GetActivityAsync(Uid,Role,ct));
    [HttpGet("auth/me")]
    public async Task<IActionResult> Me(CancellationToken ct){var user=await Repository.GetUserAsync(Uid,ct);return user is null||!user.IsActive?Unauthorized():Ok(user);}
}
