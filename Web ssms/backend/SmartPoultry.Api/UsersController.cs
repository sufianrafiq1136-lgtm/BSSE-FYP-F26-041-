using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class UsersController(IAccountService accounts,IPlatformRepository platformRepository,IAccessPolicy access):ApiControllerBase(platformRepository,access)
{
    [HttpGet("users/{uid}")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Get(string uid,CancellationToken ct){var user=await Repository.GetUserAsync(uid,ct);return user is null?NotFound(new{error="not_found"}):Ok(user);}
    [HttpGet("users")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> List(CancellationToken ct)=>Ok(await accounts.ListUsersAsync(ct));
    [HttpGet("users/search")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Search(string? search,string? role,bool? active,int page=1,int pageSize=20,CancellationToken ct=default)
        => Ok(await accounts.SearchUsersAsync(search,role,active,page,Math.Clamp(pageSize,1,100),ct));

    [HttpPut("users/{uid}")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Edit(string uid,EditAccountInput input,CancellationToken ct)
    {
        if(!Enum.TryParse<UserRole>(input.Role,out var role)) return BadRequest(new {message="Choose a valid role."});
        try { return Ok(await accounts.EditManagedUserAsync(uid,input.FullName,input.PhoneNumber,role,ct)); }
        catch(DomainRuleException ex){return Rule(ex);}
    }
    [HttpGet("users/{uid}/assignments")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Assignments(string uid,CancellationToken ct)
    {
        var user=await Repository.GetUserAsync(uid,ct);
        return user==null ? NotFound() : Ok(await Repository.GetShedsOverviewAsync(uid,user.Role,ct));
    }
    [HttpPost("users")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Create(CreateUserInput input,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(input.FullName)||input.FullName.Trim().Length>120||string.IsNullOrWhiteSpace(input.Email)||input.Email.Length>254||!input.Email.Contains('@')||(input.PhoneNumber?.Length??0)>40||!Enum.TryParse<UserRole>(input.Role,true,out var role)||role==UserRole.SuperAdmin)
            return BadRequest(new{error="validation_error",message="Provide a name, email, optional phone and a farm role."});
        try{var user=await accounts.CreateManagedUserAsync(input.FullName,input.Email,input.PhoneNumber,role,ct);return Created($"/api/v1/users/{user.Uid}",new{uid=user.Uid,role=user.Role.ToString(),message="Account created. Complete setup using the link sent to the registered email."});}
        catch(DomainRuleException ex) when(ex.Code=="account_exists"){return Conflict(new{error=ex.Code,message=ex.Message});}
        catch(DomainRuleException ex){return BadRequest(new{error=ex.Code,message=ex.Message});}
    }
    [HttpPut("users/{uid}/status")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> SetStatus(string uid,UserStatusInput input,CancellationToken ct)
    {var existing=await Repository.GetUserAsync(uid,ct);if(existing is null)return NotFound(new{error="not_found"});if(existing.Role==UserRole.SuperAdmin&&uid==Uid&&!input.IsActive)return Conflict(new{error="self_disable",message="A Super Admin cannot disable their own account."});await accounts.SetActiveAsync(uid,input.IsActive,ct);return NoContent();}
}
public sealed record CreateUserInput(string FullName,string Email,string? PhoneNumber,string Role);
public sealed record UserStatusInput(bool IsActive);
public sealed record EditAccountInput(string FullName,string? PhoneNumber,string Role);
