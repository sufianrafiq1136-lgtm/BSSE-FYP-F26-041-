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
    public async Task<IActionResult> CompletePasswordChange(string idToken,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(idToken)||idToken.Length>10000){TempData["Error"]="Password change could not be verified. Please sign in and try again.";return RedirectToAction(nameof(ChangePassword));}
        try
        {
            _=await api.SendWithBearerAsync<UserDto>(HttpMethod.Post,"api/v1/profile/password-changed",null,idToken,ct);
            var claims=User.Claims.Where(x=>x.Type!="mustChangePassword").Append(new Claim("mustChangePassword","false"));
            var identity=new ClaimsIdentity(claims,CookieAuthenticationDefaults.AuthenticationScheme);
            var properties=new AuthenticationProperties{IsPersistent=false,AllowRefresh=false,ExpiresUtc=DateTimeOffset.UtcNow.AddMinutes(45)};
            properties.StoreTokens(new[]{new AuthenticationToken{Name="access_token",Value=idToken},new AuthenticationToken{Name="token_type",Value="Bearer"}});
            await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,new ClaimsPrincipal(identity),properties);
            TempData["Success"]="Your password has been changed.";
            return RedirectToAction("Index","Home");
        }
        catch(HttpRequestException)
        {
            TempData["Error"]="Password changed, but SmartPoultry could not update your account status. Please try again.";
            return RedirectToAction(nameof(ChangePassword));
        }
    }
}
