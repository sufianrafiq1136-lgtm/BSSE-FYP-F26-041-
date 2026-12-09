using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize(Roles="SuperAdmin")]
public sealed class UsersController(PlatformApiClient api):Controller
{
    public async Task<IActionResult> Index(CancellationToken ct){try{return View(await api.GetAsync<IReadOnlyList<UserDto>>("api/v1/users",ct)??Array.Empty<UserDto>());}catch(HttpRequestException){TempData["Error"]="User list could not be loaded.";return View(Array.Empty<UserDto>());}}
    [HttpGet]
    public async Task<IActionResult> Inspect(string id, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(id)) return NotFound();
        try
        {
            var user = await api.GetAsync<UserDto>($"api/v1/users/{Uri.EscapeDataString(id)}", ct);
            return user == null ? NotFound() : View(user);
        }
        catch (HttpRequestException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return NotFound();
        }
        catch (HttpRequestException)
        {
            TempData["Error"] = "The account could not be loaded.";
            return RedirectToAction(nameof(Index));
        }
    }

    public IActionResult Create()=>View();
    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Create(string fullName,string email,string? phoneNumber,string role,CancellationToken ct)
    {try{await api.SendAsync<ProvisionResult>(HttpMethod.Post,"api/v1/users",new{fullName,email,phoneNumber,role},ct);TempData["Success"]=$"{role} account created. The initial password is farm1234; the user must change it after sign-in.";return RedirectToAction(nameof(Index));}catch(HttpRequestException){ModelState.AddModelError("","Account could not be created. Check the email and selected role.");return View();}}
    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> SetStatus(string uid, bool? isActive, CancellationToken ct, bool fromList = false)
    {
        if (string.IsNullOrWhiteSpace(uid) || isActive == null) return BadRequest();
        if (!isActive.Value && uid == User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value)
            return Forbid();
        try{await api.SendNoContentAsync(HttpMethod.Put,$"api/v1/users/{Uri.EscapeDataString(uid)}/status",new{isActive},ct);TempData["Success"]="Account status updated.";}catch(HttpRequestException){TempData["Error"]="Account status could not be changed.";}
        return fromList ? RedirectToAction(nameof(Index)) : RedirectToAction(nameof(Inspect), new { id = uid });
    }
}
