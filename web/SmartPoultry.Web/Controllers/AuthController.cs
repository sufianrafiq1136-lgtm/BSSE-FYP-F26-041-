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
    [AllowAnonymous][HttpGet] public IActionResult ForgotPassword()=>View();
    [AllowAnonymous][HttpGet] public IActionResult ResetPassword(string email,string token){return View(new ResetPasswordVm(email,token));}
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
        catch(HttpRequestException ex){TempData["Error"]=ex.StatusCode switch{System.Net.HttpStatusCode.Conflict=>ex.Message,System.Net.HttpStatusCode.BadRequest=>ex.Message,_=>"Account creation is unavailable. Check the details and try again."};return RedirectToAction(nameof(SignUp));}
    }

    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> ForgotPassword([FromForm]string email,CancellationToken ct)
    {
        try{await api.SendPublicAsync<PasswordResetResponseDto>("api/v1/auth/forgot-password",new{email},ct);TempData["ResetNotice"]="If the account is active and password reset email is configured, instructions will arrive shortly.";return RedirectToAction(nameof(ForgotPassword));}
        catch(HttpRequestException){TempData["Error"]="Password reset is temporarily unavailable. Try again shortly.";return View();}
    }

    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> ResetPassword(ResetPasswordVm form,CancellationToken ct)
    {
        if(form.NewPassword!=form.ConfirmPassword){TempData["Error"]="The passwords do not match.";return View(form);}
        try{await api.SendPublicAsync<PasswordResetResponseDto>("api/v1/auth/reset-password",new{email=form.Email,token=form.Token,newPassword=form.NewPassword},ct);TempData["ResetNotice"]="Password updated. Sign in with your new password.";return RedirectToAction(nameof(Login));}
        catch(HttpRequestException ex){TempData["Error"]=ex.Message;return View(form);}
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
public sealed record ResetPasswordVm(string Email,string Token,string NewPassword="",string ConfirmPassword="");
public sealed record PasswordResetResponseDto(string Message);
