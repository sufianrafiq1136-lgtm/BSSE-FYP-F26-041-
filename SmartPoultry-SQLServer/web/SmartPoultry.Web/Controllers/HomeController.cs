using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;
using SmartPoultry.Web.Services;
using SmartPoultry.Web.Models;

namespace SmartPoultry.Web.Controllers;

public class HomeController(PlatformApiClient api) : Controller
{
    [Authorize]
    public async Task<IActionResult> Index(CancellationToken ct)
    {
        try
        {
            var summaryTask=api.GetAsync<DashboardDto>("api/v1/dashboard/summary",ct);
            var farmsTask=api.GetAsync<PageDto<FarmDto>>("api/v1/farms?page=1&pageSize=5",ct);
            await Task.WhenAll(summaryTask,farmsTask);
            var summary=await summaryTask??new DashboardDto(0,0,0,0,0,Array.Empty<BatchDto>());
            var farms=(await farmsTask)?.Items??Array.Empty<FarmDto>();
            return View(new HomeDashboardVm(summary,farms));
        }
        catch(HttpRequestException){ViewData["ApiError"]="SmartPoultry API is unavailable. Please try again shortly.";return View(new HomeDashboardVm(new DashboardDto(0,0,0,0,0,Array.Empty<BatchDto>()),Array.Empty<FarmDto>()));}
    }

    public IActionResult Privacy()
    {
        return View();
    }

    [ResponseCache(Duration = 0, Location = ResponseCacheLocation.None, NoStore = true)]
    public IActionResult Error()
    {
        return View(new ErrorViewModel { RequestId = Activity.Current?.Id ?? HttpContext.TraceIdentifier });
    }
}
public sealed record HomeDashboardVm(DashboardDto Summary,IReadOnlyList<FarmDto> Farms);
