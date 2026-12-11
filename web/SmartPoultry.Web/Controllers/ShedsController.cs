using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
public sealed class ShedsController(PlatformApiClient api):Controller
{
    [Authorize(Roles = "SuperAdmin,FarmOwner,FarmManager")]
    public async Task<IActionResult> EnvironmentReading(string id, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(id)) return NotFound();
        try
        {
            var shed = await api.GetAsync<ShedDto>($"api/v1/sheds/{Uri.EscapeDataString(id)}", ct);
            if (shed == null || shed.Status != "Active") return NotFound();
            return View(shed);
        }
        catch (HttpRequestException ex) when (ex.StatusCode is System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.Forbidden)
        {
            return NotFound();
        }
        catch (HttpRequestException)
        {
            return StatusCode(StatusCodes.Status503ServiceUnavailable, "The shed could not be loaded. Please try again.");
        }
    }

    [HttpPost, ValidateAntiForgeryToken, Authorize(Roles = "SuperAdmin,FarmOwner,FarmManager")]
    public async Task<IActionResult> EnvironmentReading(string id, EnvironmentValues values, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(id)) return NotFound();
        if (ModelState.IsValid)
        {
            try
            {
                await api.SendNoContentAsync(HttpMethod.Post, $"api/v1/sheds/{Uri.EscapeDataString(id)}/environment", values, ct);
                TempData["Success"] = "Shed measurements recorded.";
                return RedirectToAction("Index", "Home");
            }
            catch (HttpRequestException ex)
            {
                ModelState.AddModelError("", ex.StatusCode == System.Net.HttpStatusCode.BadRequest
                    ? "Enter at least one measurement and check its range." : "The measurements could not be saved.");
            }
        }
        return await EnvironmentReading(id, ct);
    }

    public async Task<IActionResult> Details(string id,CancellationToken ct)
    {
        try
        {
            var shedTask=api.GetAsync<ShedDto>($"api/v1/sheds/{id}",ct);
            var batchesTask=api.GetAsync<IReadOnlyList<BatchDto>>($"api/v1/batches?shedId={Uri.EscapeDataString(id)}",ct);
            await Task.WhenAll(shedTask,batchesTask);
            var shed=await shedTask;if(shed is null)return NotFound();
            return View(new ShedDetailsVm(shed,await batchesTask??Array.Empty<BatchDto>()));
        }
        catch(HttpRequestException){return NotFound();}
    }
    public async Task<IActionResult> Index(string? farmId,CancellationToken ct)
    {
        try
        {
            var overview=await api.GetAsync<ShedsOverviewDto>("api/v1/sheds/overview",ct)??new ShedsOverviewDto(Array.Empty<FarmDto>(),Array.Empty<ShedDto>(),Array.Empty<BatchDto>());
            var sheds=overview.Sheds;var batches=overview.Batches;
            if(farmId is not null)
            {
                sheds=sheds.Where(x=>x.FarmId==farmId).ToArray();
                var shedIds=sheds.Select(x=>x.Id).ToHashSet();
                batches=batches.Where(x=>shedIds.Contains(x.ShedId)).ToArray();
            }
            ViewBag.Farms=overview.Farms;ViewBag.FarmId=farmId;ViewBag.Batches=batches;
            return View(sheds);
        }
        catch(HttpRequestException){ViewBag.Batches=Array.Empty<BatchDto>();return View(Array.Empty<ShedDto>());}
    }
    [Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Create(string? farmId,CancellationToken ct){ViewBag.Farms=(await api.GetAsync<PageDto<FarmDto>>("api/v1/farms?pageSize=100",ct))?.Items??Array.Empty<FarmDto>();ViewBag.FarmId=farmId;return View();}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Create(string farmId,string name,int capacity,string shedType,CancellationToken ct){try{var shed=await api.SendAsync<ShedDto>(HttpMethod.Post,"api/v1/sheds",new{farmId,name,capacity,shedType,status="Active"},ct);TempData["Success"]="Shed created.";return RedirectToAction(nameof(Index),new{farmId=shed?.FarmId});}catch(HttpRequestException ex){ViewBag.Farms=(await api.GetAsync<PageDto<FarmDto>>("api/v1/farms?pageSize=100",ct))?.Items??Array.Empty<FarmDto>();ModelState.AddModelError("",ex.Message);return View();}}
    [Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Edit(string id,CancellationToken ct){try{var shed=await api.GetAsync<ShedDto>($"api/v1/sheds/{id}",ct);return shed is null||shed.Status!="Active"?NotFound():View(shed);}catch(HttpRequestException){return NotFound();}}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Edit(string id,string farmId,string name,int capacity,string shedType,CancellationToken ct){try{await api.SendAsync<ShedDto>(HttpMethod.Put,$"api/v1/sheds/{id}",new{farmId,name,capacity,shedType,status="Active"},ct);TempData["Success"]="Shed updated.";return RedirectToAction(nameof(Details),new{id});}catch(HttpRequestException ex){ModelState.AddModelError("",ex.Message);return await Edit(id,ct);}}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Archive(string id,string farmId,CancellationToken ct){try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/sheds/{id}/archive",ct:ct);TempData["Success"]="Shed archived.";}catch(HttpRequestException){TempData["Error"]="Shed could not be archived while it has an active batch.";}return RedirectToAction(nameof(Index),new{farmId});}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Activate(string id,string farmId,CancellationToken ct){try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/sheds/{Uri.EscapeDataString(id)}/activate",ct:ct);TempData["Success"]="Shed activated.";}catch(HttpRequestException ex){TempData["Error"]=ex.Message;}return RedirectToAction(nameof(Index),new{farmId});}
}
public sealed record ShedDetailsVm(ShedDto Shed,IReadOnlyList<BatchDto> Batches);
