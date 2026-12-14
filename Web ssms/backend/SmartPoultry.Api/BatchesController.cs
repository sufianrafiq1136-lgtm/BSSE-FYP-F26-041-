using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class BatchesController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
{
    [HttpGet("batches")]
    public async Task<IActionResult> List([FromQuery]string? farmId=null,[FromQuery]string? shedId=null,[FromQuery]string? search=null,[FromQuery]string? status=null,CancellationToken ct=default)
    {
        if(!string.IsNullOrWhiteSpace(status)&&!Enum.TryParse<BatchStatus>(status,true,out _))return BadRequest(new{error="validation_error",message="Flock status must be Active or Completed."});
        return Ok(await Repository.ListBatchesAsync(Uid,Role,farmId,shedId,ct,search,status is null?null:Enum.Parse<BatchStatus>(status,true).ToString()));
    }
    [HttpGet("batches/{id}")]
    public async Task<IActionResult> Get(string id,CancellationToken ct){try{var b=await RequireBatchAsync(id,ct);return Ok(new BatchView(b,b.AgeDays(DateOnly.FromDateTime(DateTime.UtcNow))));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("batches")]
    public async Task<IActionResult> Create(BatchInput input,CancellationToken ct)
    {try{InputRules.ValidateBatch(input,DateOnly.FromDateTime(DateTime.UtcNow));if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner or UserRole.FarmManager))return Forbid();var shed=await RequireShedAsync(input.ShedId,ct);var batch=await Repository.CreateBatchAsync(input with{ShedId=shed.Id},ct);return CreatedAtAction(nameof(Get),new{id=batch.Id},batch);}catch(DomainRuleException e){return Rule(e);}}
    [HttpPut("batches/{id}")]
    public async Task<IActionResult> Update(string id,BatchInput input,CancellationToken ct)
    {try{if(Role==UserRole.FarmStaff)return Forbid();InputRules.ValidateBatch(input,DateOnly.FromDateTime(DateTime.UtcNow));var batch=await RequireBatchAsync(id,ct);if(batch.Status!=BatchStatus.Active)return Conflict(new{error="invalid_transition",message="Completed batches cannot be edited."});if(input.ShedId!=batch.ShedId)return BadRequest(new{error="invalid_shed",message="A batch cannot be moved to another shed."});return Ok(await Repository.UpdateBatchAsync(batch,input,ct));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("batches/{id}/complete")]
    public async Task<IActionResult> Complete(string id,CancellationToken ct)
    {try{if(Role==UserRole.FarmStaff)return Forbid();var batch=await RequireBatchAsync(id,ct);return Ok(await Repository.CompleteBatchAsync(batch,DateOnly.FromDateTime(DateTime.UtcNow),ct));}catch(DomainRuleException e){return Rule(e);}}
}
public sealed record BatchView(Batch Batch,int AgeDays);

