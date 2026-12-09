using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

public sealed class AuthController(PlatformApiClient api):Controller
{
    [AllowAnonymous][HttpGet] public IActionResult Login(string? returnUrl=null){ViewData["ReturnUrl"]=returnUrl;return View();}
    [AllowAnonymous][HttpGet] public IActionResult SignUp()=>View();
    [AllowAnonymous][HttpGet] public IActionResult AccessDenied()=>View();

    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Login([FromForm]string email,[FromForm]string password,[FromForm]string? returnUrl,CancellationToken ct)
    {
        try{var session=await api.SendPublicAsync<AuthSessionDto>("api/v1/auth/login",new{email,password},ct);if(session is null)throw new HttpRequestException();await CreateSession(session,ct);return LocalRedirect(Url.IsLocalUrl(returnUrl)?returnUrl!:"/");}
        catch(HttpRequestException ex){TempData["Error"]=ex.StatusCode==System.Net.HttpStatusCode.ServiceUnavailable?"The account service is unavailable. Try again shortly.":"Email or password is incorrect, or this account is inactive.";return RedirectToAction(nameof(Login),new{returnUrl});}
    }

    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> RegisterOwner([FromForm]string fullName,[FromForm]string email,[FromForm]string? phoneNumber,[FromForm]string password,[FromForm]string confirmPassword,CancellationToken ct)
    {
        if(password!=confirmPassword){TempData["Error"]="The passwords do not match.";return RedirectToAction(nameof(SignUp));}
        try{var session=await api.SendPublicAsync<AuthSessionDto>("api/v1/auth/register",new{fullName,email,phoneNumber,password,confirmPassword},ct);if(session is null)throw new HttpRequestException();await CreateSession(session,ct);return RedirectToAction("Index","Profile");}
        catch(HttpRequestException ex){TempData["Error"]=ex.StatusCode switch{System.Net.HttpStatusCode.Conflict=>"An account with that email already exists. Sign in instead.",System.Net.HttpStatusCode.BadRequest=>ex.Message,_=>"Account creation is unavailable. Check the details and try again."};return RedirectToAction(nameof(SignUp));}
    }

    private async Task CreateSession(AuthSessionDto session,CancellationToken ct)
    {
        var user=session.User;var claims=new[]{new Claim(ClaimTypes.NameIdentifier,user.Uid),new Claim(ClaimTypes.Name,user.FullName),new Claim(ClaimTypes.Email,user.Email),new Claim(ClaimTypes.Role,user.Role),new Claim("mustChangePassword",user.MustChangePassword.ToString().ToLowerInvariant())};
        var identity=new ClaimsIdentity(claims,CookieAuthenticationDefaults.AuthenticationScheme);var properties=new AuthenticationProperties{IsPersistent=false,AllowRefresh=false,ExpiresUtc=DateTimeOffset.UtcNow.AddHours(8)};
        properties.StoreTokens(new[]{new AuthenticationToken{Name="access_token",Value=session.AccessToken},new AuthenticationToken{Name="token_type",Value="Bearer"}});
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,new ClaimsPrincipal(identity),properties);
    }
    [Authorize][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Logout(){await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);return RedirectToAction(nameof(Login));}
}
