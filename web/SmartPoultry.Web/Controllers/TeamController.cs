using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize(Roles = "SuperAdmin,FarmOwner")]
public sealed class TeamController(PlatformApiClient api) : Controller
{
    public async Task<IActionResult> Index(string? farmId, CancellationToken ct)
    {
        var farms = new List<FarmDto>();
        try
        {
            const int pageSize = 100;
            for (var page = 1; ; page++)
            {
                var result = await api.GetAsync<PageDto<FarmDto>>($"api/v1/farms?page={page}&pageSize={pageSize}", ct)
                    ?? throw new HttpRequestException("Missing farm list.");
                farms.AddRange(result.Items);
                if (result.Items.Count == 0 || farms.Count >= result.TotalCount) break;
            }

            var selected = farmId == null
                ? farms.FirstOrDefault(f => f.IsActive) ?? farms.FirstOrDefault()
                : farms.FirstOrDefault(f => f.Id == farmId);
            if (selected == null && farmId != null) return NotFound();

            FarmTeamVm? team = null;
            if (selected != null)
            {
                var members = await api.GetAsync<IReadOnlyList<ManagerDto>>(
                    $"api/v1/farms/{Uri.EscapeDataString(selected.Id)}/managers", ct)
                    ?? throw new HttpRequestException("Missing team list.");
                team = new FarmTeamVm(selected, members, AssignableFarms: farms.Where(f => f.IsActive).ToArray());
            }
            return View(new TeamIndexVm(farms, team));
        }
        catch (HttpRequestException)
        {
            ViewData["LoadError"] = "Could not load the farm team. Refresh to try again.";
            return View(new TeamIndexVm(farms, null));
        }
    }
}

public sealed record TeamIndexVm(IReadOnlyList<FarmDto> Farms, FarmTeamVm? Team);
public sealed record FarmTeamVm(FarmDto Farm, IReadOnlyList<ManagerDto> Members, IReadOnlyList<FarmDto>? AssignableFarms = null)
{
    public bool FromTeam => AssignableFarms != null;
}
