using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;

namespace SmartPoultry.Api;

[Authorize]
public sealed class DashboardController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
{
    [HttpGet("dashboard/summary")]
    public async Task<IActionResult> Summary(CancellationToken ct)=>Ok(await Repository.GetDashboardAsync(Uid,Role,ct));
    [HttpGet("auth/me")]
    public async Task<IActionResult> Me(CancellationToken ct){var user=await Repository.GetUserAsync(Uid,ct);return user is null||!user.IsActive?Unauthorized():Ok(user);}
}

