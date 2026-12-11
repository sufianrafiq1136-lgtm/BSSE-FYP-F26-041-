using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
public sealed class DailyOperationsController(PlatformApiClient api) : Controller
{
    public async Task<IActionResult> Index(string? farmId,CancellationToken ct)
    {
        try
        {
            var path="api/v1/daily-operations"+(farmId is null?"":$"?farmId={Uri.EscapeDataString(farmId)}");
            var records=await api.GetAsync<IReadOnlyList<DailyOperationalDto>>(path,ct)??Array.Empty<DailyOperationalDto>();
            var batches=await api.GetAsync<IReadOnlyList<BatchDto>>("api/v1/batches",ct)??Array.Empty<BatchDto>();
            return View(new DailyOperationsVm(records,batches));
        }
        catch(HttpRequestException){ViewData["LoadError"]="Daily records are unavailable. Refresh to try again.";return View(new DailyOperationsVm([],[]));}
    }

    public async Task<IActionResult> Create(CancellationToken ct)
    {
        ViewBag.Batches=await api.GetAsync<IReadOnlyList<BatchDto>>("api/v1/batches",ct)??Array.Empty<BatchDto>();
        return View(new DailyRecordForm(DateOnly.FromDateTime(DateTime.Today)));
    }

    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(DailyRecordForm form,CancellationToken ct)
    {
        if(!ModelState.IsValid){ViewBag.Batches=await api.GetAsync<IReadOnlyList<BatchDto>>("api/v1/batches",ct)??Array.Empty<BatchDto>();return View(form);}
        try
        {
            var result=await api.SendAsync<DailyOperationalDto>(HttpMethod.Post,"api/v1/daily-operations",new{form.BatchId,recordDate=form.RecordDate.ToString("yyyy-MM-dd"),form.Mortality,form.Culling,form.BirdsReceived,form.BirdsDispatched,form.FeedKg,form.WaterLitres,form.AverageWeightKg,form.TemperatureC,form.HumidityPercent,form.Notes},ct);
            TempData["Success"]=$"Daily record saved. Closing bird count: {result?.ClosingBirdCount ?? 0:N0}.";
            return RedirectToAction(nameof(Index));
        }
        catch(HttpRequestException ex)
        {
            ModelState.AddModelError("",ex.Message);
            ViewBag.Batches=await api.GetAsync<IReadOnlyList<BatchDto>>("api/v1/batches",ct)??Array.Empty<BatchDto>();
            return View(form);
        }
    }
}

public sealed record DailyOperationsVm(IReadOnlyList<DailyOperationalDto> Records,IReadOnlyList<BatchDto> Batches);
public sealed record DailyRecordForm(DateOnly RecordDate)
{
    public string BatchId { get; init; } = ""; public int Mortality { get; init; } public int Culling { get; init; }
    public int BirdsReceived { get; init; } public int BirdsDispatched { get; init; } public decimal? FeedKg { get; init; }
    public decimal? WaterLitres { get; init; } public decimal? AverageWeightKg { get; init; }
    public double? TemperatureC { get; init; } public double? HumidityPercent { get; init; } public string? Notes { get; init; }
}
