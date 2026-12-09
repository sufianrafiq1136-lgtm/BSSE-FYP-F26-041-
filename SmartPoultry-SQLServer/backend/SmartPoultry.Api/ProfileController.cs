using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class ProfileController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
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

    [HttpPost("profile/password-changed")]
    public async Task<IActionResult> PasswordChanged(CancellationToken ct)
    {
        try{return Ok(await Repository.MarkPasswordChangedAsync(Uid,ct));}
        catch(DomainRuleException e){return Rule(e);}
    }
}
public sealed record ProfileUpdateInput(string? FullName,string? PhoneNumber,string? PreferredLanguage);

