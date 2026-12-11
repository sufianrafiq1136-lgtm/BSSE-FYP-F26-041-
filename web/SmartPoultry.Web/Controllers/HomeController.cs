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
            var today=DateOnly.FromDateTime(DateTime.UtcNow);
            var dailyTask=api.GetAsync<IReadOnlyList<DailyOperationalDto>>($"api/v1/daily-operations?from={today.AddDays(-13):yyyy-MM-dd}&to={today:yyyy-MM-dd}",ct);
            await Task.WhenAll(summaryTask,farmsTask,dailyTask);
            var summary=await summaryTask??new DashboardDto(0,0,0,0,0,0,0,0,null,Array.Empty<BatchDto>());
            var farms=(await farmsTask)?.Items??Array.Empty<FarmDto>();
            var daily=(await dailyTask??Array.Empty<DailyOperationalDto>()).GroupBy(x=>x.RecordDate).OrderBy(x=>x.Key).Select(x=>new DailyTrendPoint(x.Key,x.Sum(r=>r.Mortality),x.Sum(r=>r.FeedKg??0m))).ToArray();
            var maxMortality=Math.Max(1,daily.Select(x=>x.Mortality).DefaultIfEmpty().Max());
            var maxFeed=Math.Max(1m,daily.Select(x=>x.FeedKg).DefaultIfEmpty().Max());
            daily=daily.Select(x=>x with{MortalityHeight=Math.Max(4,x.Mortality*100/maxMortality),FeedHeight=(double)Math.Max(4m,x.FeedKg*100m/maxFeed)}).ToArray();
            return View(new HomeDashboardVm(summary,farms,daily));
        }
        catch(HttpRequestException){ViewData["ApiError"]="SmartPoultry API is unavailable. Please try again shortly.";return View(new HomeDashboardVm(new DashboardDto(0,0,0,0,0,0,0,0,null,Array.Empty<BatchDto>()),Array.Empty<FarmDto>(),Array.Empty<DailyTrendPoint>()));}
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
public sealed record DailyTrendPoint(DateOnly Date,int Mortality,decimal FeedKg,int MortalityHeight=0,double FeedHeight=0);
public sealed record HomeDashboardVm(DashboardDto Summary,IReadOnlyList<FarmDto> Farms,IReadOnlyList<DailyTrendPoint> DailyTrend);
