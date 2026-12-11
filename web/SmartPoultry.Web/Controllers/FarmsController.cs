using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
public sealed class FarmsController(PlatformApiClient api):Controller
{
    public Task<IActionResult> Index(string? search, int page, CancellationToken ct) =>
        FarmList(search, page, ct);

    [Authorize(Roles = "SuperAdmin")]
    public Task<IActionResult> Manage(string? search, int page, CancellationToken ct) =>
        FarmList(search, page, ct);

    private async Task<IActionResult> FarmList(string? search, int page, CancellationToken ct)
    {
        try
        {
            var shedsTask=api.GetAsync<IReadOnlyList<ShedDto>>("api/v1/sheds",ct);
            var farmsTask=api.GetAsync<PageDto<FarmDto>>($"api/v1/farms?page={Math.Max(1,page)}&pageSize=20&search={Uri.EscapeDataString(search??"")}",ct);
            await Task.WhenAll(shedsTask,farmsTask);
            ViewBag.Search=search;ViewBag.Sheds=await shedsTask??Array.Empty<ShedDto>();
            return View("Index",await farmsTask??new PageDto<FarmDto>(Array.Empty<FarmDto>(),1,20,0));
        }
        catch(HttpRequestException){TempData["Error"]="The API is unavailable.";ViewBag.Sheds=Array.Empty<ShedDto>();return View("Index",new PageDto<FarmDto>(Array.Empty<FarmDto>(),1,20,0));}
    }
    [Authorize(Roles="SuperAdmin,FarmOwner")]
    public IActionResult Create()=>View();
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Create(string? ownerId,string name,string location,string city,string farmType,string? contactNumber,string? description,CancellationToken ct)
    {try{await api.SendAsync<FarmDto>(HttpMethod.Post,"api/v1/farms",new{ownerId,farm=new{name,location,city,farmType,contactNumber,description}},ct);TempData["Success"]="Farm created.";return RedirectToAction(nameof(Index));}catch(HttpRequestException ex){ModelState.AddModelError("",ex.Message);return View();}}
    public Task<IActionResult> Details(string id, CancellationToken ct) => FarmPage(id, "Details", ct);

    [Authorize(Roles = "SuperAdmin")]
    public Task<IActionResult> ManageFarm(string id, CancellationToken ct) => FarmPage(id, "ManageFarm", ct);

    private async Task<IActionResult> FarmPage(string id, string viewName, CancellationToken ct)
    {
        try
        {
            var farmTask=api.GetAsync<FarmDto>($"api/v1/farms/{id}",ct);
            var shedsTask=api.GetAsync<IReadOnlyList<ShedDto>>($"api/v1/sheds?farmId={Uri.EscapeDataString(id)}",ct);
            var batchesTask=api.GetAsync<IReadOnlyList<BatchDto>>($"api/v1/batches?farmId={Uri.EscapeDataString(id)}",ct);
            var managersTask=api.GetAsync<IReadOnlyList<ManagerDto>>($"api/v1/farms/{id}/managers",ct);
            await Task.WhenAll(farmTask,shedsTask,batchesTask,managersTask);
            var farm=await farmTask;if(farm is null)return NotFound();
            return View(viewName, new FarmDetailsVm(farm,await shedsTask??Array.Empty<ShedDto>(),await batchesTask??Array.Empty<BatchDto>(),await managersTask??Array.Empty<ManagerDto>()));
        }
        catch(HttpRequestException){return NotFound();}
    }
    [Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Edit(string id,CancellationToken ct){try{var farm=await api.GetAsync<FarmDto>($"api/v1/farms/{id}",ct);return farm is null?NotFound():View(farm);}catch(HttpRequestException){return NotFound();}}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Edit(string id,string name,string location,string city,string farmType,string? contactNumber,string? description,string? ownerId,CancellationToken ct){try{await api.SendAsync<FarmDto>(HttpMethod.Put,$"api/v1/farms/{id}",new{name,location,city,farmType,contactNumber,description,ownerId},ct);TempData["Success"]="Farm updated.";return RedirectToAction(nameof(Details),new{id});}catch(HttpRequestException ex){ModelState.AddModelError("",ex.Message);return await Edit(id,ct);}}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Archive(string id,CancellationToken ct){try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/farms/{id}/archive",ct:ct);TempData["Success"]="Farm archived.";}catch(HttpRequestException){TempData["Error"]="Farm could not be archived. Complete active batches first.";}return RedirectToAction(nameof(Index));}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Activate(string id,CancellationToken ct){try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/farms/{id}/activate",ct:ct);TempData["Success"]="Farm activated. Archived sheds remain archived until individually restored.";}catch(HttpRequestException ex){TempData["Error"]=ex.Message;}return RedirectToAction(nameof(Index));}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> AssignManager(string id,string managerUid,CancellationToken ct, bool fromTeam = false){try{await api.SendNoContentAsync(HttpMethod.Post,$"api/v1/farms/{id}/managers",new{managerUid},ct);TempData["Success"]="Manager assigned.";}catch(HttpRequestException){TempData["Error"]="Manager assignment failed. Enter an active Farm Manager UID.";}return TeamDestination(id, fromTeam);}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> RemoveManager(string id,string managerUid,CancellationToken ct, bool fromTeam = false){try{await api.SendNoContentAsync(HttpMethod.Delete,$"api/v1/farms/{id}/managers/{Uri.EscapeDataString(managerUid)}",ct:ct);TempData["Success"]="Manager assignment removed.";}catch(HttpRequestException){TempData["Error"]="Manager assignment could not be removed.";}return TeamDestination(id, fromTeam);}
    [HttpPost][ValidateAntiForgeryToken][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> AddTeamMember(string id,string fullName,string email,string phoneNumber,string role,CancellationToken ct, bool fromTeam = false)
    {
        if (string.IsNullOrWhiteSpace(id))
        {
            TempData["Error"] = "Choose a farm for the new team member.";
            return RedirectToAction("Index", "Team");
        }
        try{await api.SendAsync<ProvisionResult>(HttpMethod.Post,$"api/v1/farms/{Uri.EscapeDataString(id)}/team",new{fullName,email,phoneNumber,role},ct);TempData["Success"]=$"{fullName} was added as {role}. Sign in with {email} and initial password farm1234, then change the password.";}catch(HttpRequestException ex){TempData["Error"]=ex.StatusCode switch{System.Net.HttpStatusCode.Conflict=>ex.Message,System.Net.HttpStatusCode.BadRequest=>ex.Message,_=>"Team account could not be created. Check that SQL Server is running and try again."};}return TeamDestination(id, fromTeam);}
    private IActionResult TeamDestination(string farmId, bool fromTeam) =>
        fromTeam ? RedirectToAction("Index", "Team", new { farmId })
                 : RedirectToAction(nameof(Details), new { id = farmId });

}
public sealed record FarmDetailsVm(FarmDto Farm,IReadOnlyList<ShedDto> Sheds,IReadOnlyList<BatchDto> Batches,IReadOnlyList<ManagerDto> Managers);
