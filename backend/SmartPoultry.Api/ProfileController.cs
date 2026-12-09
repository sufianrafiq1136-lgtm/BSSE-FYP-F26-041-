using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class ProfileController(IPlatformRepository repository, IAccessPolicy access,IAccountService accounts) : ApiControllerBase(repository, access)
{
    [HttpGet("profile")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var profile=await Repository.GetUserAsync(Uid,ct);
        return profile is null||!profile.IsActive?Unauthorized():Ok(profile);
    }

    [HttpPut("profile")]
    public async Task<IActionResult> Update([FromBody]ProfileUpdateInput input,CancellationToken ct)
    {
        var name=input.FullName?.Trim();var lang=input.PreferredLanguage?.Trim().ToLowerInvariant();
        if(string.IsNullOrWhiteSpace(name)||name.Length>120||lang is not ("en" or "ur")||(input.PhoneNumber?.Length??0)>40)
            return BadRequest(new{error="validation_error",message="Provide a name up to 120 characters, a valid phone number and language en or ur."});
        try{return Ok(await Repository.UpdateUserProfileAsync(Uid,name,input.PhoneNumber,lang,ct));}
        catch(DomainRuleException e){return Rule(e);}
    }

    [HttpPost("profile/password")]
    public async Task<IActionResult> ChangePassword([FromBody]PasswordChangeInput input,CancellationToken ct)
    {
        try{return Ok(await accounts.ChangePasswordAsync(Uid,input.CurrentPassword,input.NewPassword,ct));}
        catch(DomainRuleException ex) when(ex.Code=="invalid_credentials"){return Unauthorized(new{error=ex.Code,message=ex.Message});}
        catch(DomainRuleException ex){return BadRequest(new{error=ex.Code,message=ex.Message});}
    }
}
public sealed record ProfileUpdateInput(string? FullName,string? PhoneNumber,string? PreferredLanguage);
public sealed record PasswordChangeInput(string CurrentPassword,string NewPassword);

