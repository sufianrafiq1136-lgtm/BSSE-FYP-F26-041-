using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

[Authorize]
public sealed class ProfileController(PlatformApiClient api):Controller
{
    public async Task<IActionResult> Index(CancellationToken ct){try{return View(await api.GetAsync<UserDto>("api/v1/profile",ct)??throw new HttpRequestException());}catch(HttpRequestException){return View(new UserDto(User.Identity?.Name??"",User.Identity?.Name??"",User.FindFirst(System.Security.Claims.ClaimTypes.Email)?.Value??"",null,User.FindFirst(System.Security.Claims.ClaimTypes.Role)?.Value??"","en",true));}}
    public IActionResult ChangePassword()=>View();
    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Update(string fullName,string? phoneNumber,string preferredLanguage,CancellationToken ct){try{await api.SendAsync<UserDto>(HttpMethod.Put,"api/v1/profile",new{fullName,phoneNumber,preferredLanguage},ct);TempData["Success"]="Profile updated.";}catch(HttpRequestException){TempData["Error"]="Profile update failed. Use English or Urdu and verify your details.";}return RedirectToAction(nameof(Index));}

    [HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> CompletePasswordChange(string currentPassword,string newPassword,string confirmPassword,CancellationToken ct)
    {
        if(newPassword!=confirmPassword){TempData["Error"]="The new passwords do not match.";return RedirectToAction(nameof(ChangePassword));}
        try
        {
            _=await api.SendAsync<UserDto>(HttpMethod.Post,"api/v1/profile/password",new{currentPassword,newPassword},ct);
            var claims=User.Claims.Where(x=>x.Type!="mustChangePassword").Append(new Claim("mustChangePassword","false"));
            var identity=new ClaimsIdentity(claims,CookieAuthenticationDefaults.AuthenticationScheme);
            var properties=new AuthenticationProperties{IsPersistent=false,AllowRefresh=false,ExpiresUtc=DateTimeOffset.UtcNow.AddMinutes(45)};
            var token=await HttpContext.GetTokenAsync("access_token");
            if(!string.IsNullOrEmpty(token))properties.StoreTokens(new[]{new AuthenticationToken{Name="access_token",Value=token},new AuthenticationToken{Name="token_type",Value="Bearer"}});
            await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,new ClaimsPrincipal(identity),properties);
            TempData["Success"]="Your password has been changed.";
            return RedirectToAction("Index","Home");
        }
        catch(HttpRequestException)
        {
            TempData["Error"]="Password could not be changed. Check your current password and try again.";
            return RedirectToAction(nameof(ChangePassword));
        }
    }
}
