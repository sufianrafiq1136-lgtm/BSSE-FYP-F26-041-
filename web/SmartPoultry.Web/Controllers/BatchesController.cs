using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
public sealed class BatchesController(PlatformApiClient api):Controller
{
    public async Task<IActionResult> Index(string? farmId,CancellationToken ct)
    {
        try
        {
            var suffix=farmId is null?"":$"?farmId={Uri.EscapeDataString(farmId)}";
            var batchesTask=api.GetAsync<IReadOnlyList<BatchDto>>("api/v1/batches"+suffix,ct);
            var shedsTask=api.GetAsync<IReadOnlyList<ShedDto>>("api/v1/sheds"+suffix,ct);
            var farmsTask=api.GetAsync<PageDto<FarmDto>>("api/v1/farms?pageSize=100",ct);
            await Task.WhenAll(batchesTask,shedsTask,farmsTask);
            var batches=await batchesTask??Array.Empty<BatchDto>();
            var sheds=await shedsTask??Array.Empty<ShedDto>();
            var farms=(await farmsTask)?.Items??Array.Empty<FarmDto>();
            var items=batches.Select(batch=>
            {
                var shed=sheds.FirstOrDefault(x=>x.Id==batch.ShedId);
                return new BatchListItem(batch,shed?.Name??batch.ShedId,farms.FirstOrDefault(x=>x.Id==shed?.FarmId)?.Name??"—");
            }).ToArray();
            return View(items);
        }
        catch(HttpRequestException){return View(Array.Empty<BatchListItem>());}
    }

    public async Task<IActionResult> Details(string id,CancellationToken ct)
    {try{var batch=await api.GetAsync<BatchViewDto>($"api/v1/batches/{id}",ct)??throw new HttpRequestException();var records=await api.GetAsync<IReadOnlyList<DailyOperationalDto>>($"api/v1/daily-operations?batchId={Uri.EscapeDataString(id)}",ct)??Array.Empty<DailyOperationalDto>();return View(new BatchDetailsVm(batch,records));}catch(HttpRequestException){return NotFound();}}

    public async Task<IActionResult> Edit(string id,CancellationToken ct)
    {try{var result=await api.GetAsync<BatchViewDto>($"api/v1/batches/{id}",ct);if(result is null||result.Batch.Status!="Active")return NotFound();return View(result.Batch);}catch(HttpRequestException){return NotFound();}}

    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Edit(string id,string shedId,string batchCode,string breed,DateOnly placementDate,int initialBirdCount,string hatcheryName,string? hatcheryDetails,string birdType,CancellationToken ct)
    {try{await api.SendAsync<BatchDto>(HttpMethod.Put,$"api/v1/batches/{id}",new{shedId,batchCode,breed,placementDate=placementDate.ToString("yyyy-MM-dd"),initialBirdCount,hatcheryName,hatcheryDetails,birdType},ct);TempData["Success"]="Batch updated.";return RedirectToAction(nameof(Details),new{id});}catch(HttpRequestException ex){ModelState.AddModelError("",ex.Message);return await Edit(id,ct);}}

    public async Task<IActionResult> Create(string? shedId,CancellationToken ct)
    {ViewBag.Sheds=await api.GetAsync<IReadOnlyList<ShedDto>>("api/v1/sheds",ct)??Array.Empty<ShedDto>();ViewBag.ShedId=shedId;return View();}

    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(string shedId,string batchCode,string breed,DateOnly placementDate,int initialBirdCount,string hatcheryName,string? hatcheryDetails,string birdType,CancellationToken ct)
    {try{var batch=await api.SendAsync<BatchDto>(HttpMethod.Post,"api/v1/batches",new{shedId,batchCode,breed,placementDate=placementDate.ToString("yyyy-MM-dd"),initialBirdCount,hatcheryName,hatcheryDetails,birdType},ct);TempData["Success"]="Batch created.";return RedirectToAction(nameof(Details),new{id=batch?.Id});}catch(HttpRequestException ex){ViewBag.Sheds=await api.GetAsync<IReadOnlyList<ShedDto>>("api/v1/sheds",ct)??Array.Empty<ShedDto>();ModelState.AddModelError("",ex.Message);return View();}}

    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Complete(string id,CancellationToken ct)
    {try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/batches/{id}/complete",ct:ct);TempData["Success"]="Batch completed.";}catch(HttpRequestException){TempData["Error"]="Batch could not be completed.";}return RedirectToAction(nameof(Details),new{id});}
}
public sealed record BatchViewDto(BatchDto Batch,int AgeDays);
public sealed record BatchDetailsVm(BatchViewDto Details,IReadOnlyList<DailyOperationalDto> Records);
public sealed record BatchListItem(BatchDto Batch,string ShedName,string FarmName);
