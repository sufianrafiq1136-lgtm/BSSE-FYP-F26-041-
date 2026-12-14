using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Web.Services;

namespace SmartPoultry.Web.Controllers;

public sealed class AuthController(PlatformApiClient api,IConfiguration configuration,ILogger<AuthController> logger):Controller
{
    [AllowAnonymous][HttpGet]
    public IActionResult Login(string? returnUrl=null){ViewData["ReturnUrl"]=returnUrl;return View();}
    [AllowAnonymous][HttpGet]
    public IActionResult SignUp()=>View();
    [AllowAnonymous][HttpGet]
    public IActionResult AccessDenied()=>View();
    [AllowAnonymous][HttpGet]
    public IActionResult FirebaseConfig([FromServices]IWebHostEnvironment environment)=>Json(new{apiKey=configuration["Firebase:ApiKey"],authDomain=configuration["Firebase:AuthDomain"],projectId=configuration["Firebase:ProjectId"],appId=configuration["Firebase:AppId"],useEmulator=configuration.GetValue<bool>("Firebase:UseAuthEmulator"),debugAuthErrors=environment.IsDevelopment()});
    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> LoginToken([FromForm]string idToken,[FromForm]string? returnUrl,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(idToken)||idToken.Length>10000){TempData["Error"]="Sign-in failed. Check your credentials and try again.";return RedirectToAction(nameof(Login),new{returnUrl});}
        UserDto? user;
        try { user=await api.AuthenticateAsync<UserDto>(idToken,ct); }
        catch(Exception ex)
        {
            var apiStatus = (ex as HttpRequestException)?.StatusCode;
            logger.LogWarning("Profile verification through the API failed ({FailureType}, HTTP {ApiStatus}).",ex.GetType().Name,apiStatus);
            if(apiStatus==System.Net.HttpStatusCode.NotFound)
            {
                ViewData["SetupToken"]=idToken;
                ViewData["SetupNote"]="Firebase accepted your sign-in. Add your name to finish setting up SmartPoultry.";
                return View("SignUp");
            }
            if(apiStatus==System.Net.HttpStatusCode.Forbidden)
            {
                TempData["Error"]="This SmartPoultry account is inactive. Contact your farm administrator.";
                return RedirectToAction(nameof(Login),new{returnUrl});
            }
            if(apiStatus==System.Net.HttpStatusCode.ServiceUnavailable)
            {
                TempData["Error"]="Firebase could not verify this sign-in right now. Please wait a moment and try again.";
                return RedirectToAction(nameof(Login),new{returnUrl});
            }
            TempData["Error"] = HttpContext.RequestServices.GetRequiredService<IWebHostEnvironment>().IsDevelopment()
                ? apiStatus is not null
                    ? $"Firebase sign-in succeeded, but SmartPoultry API returned HTTP {(int)apiStatus} while verifying your account. Check the API window for a Firebase token or Firestore profile message."
                    : "Firebase sign-in succeeded, but the SmartPoultry API could not be reached. Confirm the API is running on port 5080, then check the API window for details."
                : "Sign-in failed. Check your credentials and try again.";
            return RedirectToAction(nameof(Login),new{returnUrl});
        }
        if(user is null||!user.IsActive){TempData["Error"]="Sign-in failed. Check your credentials and try again.";return RedirectToAction(nameof(Login),new{returnUrl});}
        await CreateSessionAsync(user,idToken);
        if(user.MustChangePassword)return RedirectToAction("ChangePassword","Profile");
        return LocalRedirect(Url.IsLocalUrl(returnUrl)?returnUrl! : "/");
    }

    [AllowAnonymous][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> RegisterOwner([FromForm]string idToken,[FromForm]string fullName,[FromForm]string? phoneNumber,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(idToken)||idToken.Length>10000){TempData["Error"]="Could not verify the new account. Please try signing up again.";return RedirectToAction(nameof(SignUp));}
        try
        {
            _=await api.SendWithBearerAsync<OwnerRegistrationResult>(HttpMethod.Post,"api/v1/onboarding/owner",new{fullName,phoneNumber},idToken,ct);
            var user=await api.AuthenticateAsync<UserDto>(idToken,ct);
            if(user is null||!user.IsActive){TempData["Error"]="Your account was created, but sign-in could not be completed. Please sign in.";return RedirectToAction(nameof(Login));}
            await CreateSessionAsync(user,idToken);
            return RedirectToAction("Index","Profile");
        }
        catch(HttpRequestException ex)
        {
            var apiStatus=(ex as HttpRequestException)?.StatusCode;
            logger.LogWarning("Farm owner onboarding failed ({FailureType}, HTTP {ApiStatus}).",ex.GetType().Name,apiStatus);
            TempData["Error"] = apiStatus switch
            {
                System.Net.HttpStatusCode.Conflict => "This account is already set up. Sign in with your email and password.",
                System.Net.HttpStatusCode.BadRequest => "Please check your profile details, then try again.",
                System.Net.HttpStatusCode.Unauthorized => "The new account could not be verified. Check the Firebase setup and try again.",
                _ => "SmartPoultry could not finish creating your profile. Check that the API is running, then try again."
            };
            return RedirectToAction(apiStatus == System.Net.HttpStatusCode.Conflict ? nameof(Login) : nameof(SignUp));
        }
    }

    private async Task CreateSessionAsync(UserDto user,string idToken)
    {
        var claims=new[]{new Claim(ClaimTypes.NameIdentifier,user.Uid),new Claim(ClaimTypes.Name,user.FullName),new Claim(ClaimTypes.Email,user.Email),new Claim(ClaimTypes.Role,user.Role),new Claim("mustChangePassword",user.MustChangePassword.ToString().ToLowerInvariant())};
        var identity=new ClaimsIdentity(claims,CookieAuthenticationDefaults.AuthenticationScheme);
        var properties=new AuthenticationProperties{IsPersistent=false,AllowRefresh=false,ExpiresUtc=DateTimeOffset.UtcNow.AddMinutes(45)};
        properties.StoreTokens(new[]{new AuthenticationToken{Name="access_token",Value=idToken},new AuthenticationToken{Name="token_type",Value="Bearer"}});
        await HttpContext.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme,new ClaimsPrincipal(identity),properties);
    }
    [Authorize][HttpPost][ValidateAntiForgeryToken]
    public async Task<IActionResult> Logout(){await HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);return RedirectToAction(nameof(Login));}
}
