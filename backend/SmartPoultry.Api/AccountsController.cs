using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[ApiController]
[Route("api/v1/auth")]
public sealed class AccountsController(IAccountService accounts,IConfiguration configuration,IWebHostEnvironment environment):ControllerBase
{
    [AllowAnonymous][HttpPost("register")]
    public async Task<IActionResult> Register(RegisterAccountInput input,CancellationToken ct)
    {
        if(input.Password!=input.ConfirmPassword)return BadRequest(new{error="password_mismatch",message="The passwords do not match."});
        try{var user=await accounts.RegisterOwnerAsync(input.FullName,input.Email,input.PhoneNumber,input.Password,environment.IsDevelopment()&&configuration.GetValue<bool>("Authentication:BootstrapFirstAccountAsAdmin"),ct);return Ok(Session(user));}
        catch(DomainRuleException ex) when(ex.Code is "account_exists" or "phone_exists"){return Conflict(new{error=ex.Code,message=ex.Message});}
        catch(DomainRuleException ex){return BadRequest(new{error=ex.Code,message=ex.Message});}
    }
    [AllowAnonymous][HttpPost("login")]
    public async Task<IActionResult> Login(LoginAccountInput input,CancellationToken ct)
    {var user=await accounts.AuthenticateAsync(input.Email,input.Password,ct);return user is null?Unauthorized(new{error="invalid_credentials",message="Email or password is incorrect."}):Ok(Session(user));}
    private object Session(UserProfile user)
    {var secret=configuration["Authentication:SigningKey"]??Environment.GetEnvironmentVariable("SMARTPOULTRY_TOKEN_KEY")!;return new{accessToken=PlatformAccessToken.Create(user,secret),user=new{uid=user.Uid,fullName=user.FullName,email=user.Email,phoneNumber=user.PhoneNumber,role=user.Role.ToString(),preferredLanguage=user.PreferredLanguage,isActive=user.IsActive,mustChangePassword=user.MustChangePassword}};}
}
public sealed record RegisterAccountInput(string FullName,string Email,string? PhoneNumber,string Password,string ConfirmPassword);
public sealed record LoginAccountInput(string Email,string Password);
