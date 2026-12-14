using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class ShedsController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
{
    [HttpPost("sheds/{id}/environment")]
    [Authorize(Roles = "SuperAdmin,FarmOwner,FarmManager")]
    public async Task<IActionResult> RecordEnvironment(string id, EnvironmentInput input, CancellationToken ct)
    {
        try
        {
            input.Validate();
            var shed = await RequireShedAsync(id, ct);
            await Repository.RecordEnvironmentAsync(shed, input, Uid, ct);
            return NoContent();
        }
        catch (DomainRuleException ex) { return Rule(ex); }
    }

    [HttpGet("sheds/overview")]
    public async Task<IActionResult> Overview(CancellationToken ct)=>Ok(await Repository.GetShedsOverviewAsync(Uid,Role,ct));
    [HttpGet("sheds")]
    public async Task<IActionResult> List([FromQuery]string? farmId=null,[FromQuery]string? search=null,[FromQuery]string? status=null,CancellationToken ct=default)
    {
        if(!string.IsNullOrWhiteSpace(status)&&!Enum.TryParse<RecordStatus>(status,true,out _))return BadRequest(new{error="validation_error",message="Shed status must be Active or Archived."});
        return Ok(await Repository.ListShedsAsync(Uid,Role,farmId,ct,search,status is null?null:Enum.Parse<RecordStatus>(status,true).ToString()));
    }
    [HttpGet("sheds/{id}")]
    public async Task<IActionResult> Get(string id,CancellationToken ct){try{return Ok(await RequireShedAsync(id,ct,requireActive:false));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("sheds")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Create(ShedInput input,CancellationToken ct)
    {try{InputRules.ValidateShed(input);var farm=await RequireFarmAsync(input.FarmId,ct);if(Role==UserRole.FarmManager)return Forbid();if(!farm.IsActive)return Conflict(new{error="conflict",message="An archived farm cannot receive a shed."});var shed=await Repository.CreateShedAsync(input with{FarmId=farm.Id},ct);return CreatedAtAction(nameof(Get),new{id=shed.Id},shed);}catch(DomainRuleException e){return Rule(e);}}
    [HttpPut("sheds/{id}")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Update(string id,ShedInput input,CancellationToken ct)
    {try{InputRules.ValidateShed(input);var shed=await RequireShedAsync(id,ct);if(shed.FarmId!=input.FarmId)return BadRequest(new{error="invalid_farm",message="A shed cannot be moved to another farm."});if(Role==UserRole.FarmManager)return Forbid();return Ok(await Repository.UpdateShedAsync(shed,input,ct));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("sheds/{id}/archive")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Archive(string id,CancellationToken ct){try{var shed=await RequireShedAsync(id,ct);if(Role==UserRole.FarmManager)return Forbid();await Repository.ArchiveShedAsync(shed,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("sheds/{id}/activate")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Activate(string id,CancellationToken ct){try{var shed=await RequireShedAsync(id,ct,requireActive:false);if(Role==UserRole.FarmManager)return Forbid();await Repository.ActivateShedAsync(shed,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
}

