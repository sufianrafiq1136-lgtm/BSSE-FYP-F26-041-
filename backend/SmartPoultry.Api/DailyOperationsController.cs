using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class DailyOperationsController(IPlatformRepository repository, IAccessPolicy access) : ApiControllerBase(repository, access)
{
    [HttpGet("daily-operations")]
    public async Task<IActionResult> List([FromQuery]string? farmId, [FromQuery]string? batchId,
        [FromQuery]DateOnly? from, [FromQuery]DateOnly? to, CancellationToken ct)
    {
        if(from.HasValue&&to.HasValue&&from>to)return BadRequest(new{error="validation_error",message="Start date must be before end date."});
        if(farmId is not null)try{await RequireFarmAsync(farmId,ct);}catch(DomainRuleException e){return Rule(e);}
        return Ok(await Repository.ListDailyRecordsAsync(Uid,Role,farmId,batchId,from,to,ct));
    }

    [HttpPost("daily-operations")]
    [Authorize(Roles="SuperAdmin,FarmOwner,FarmManager,FarmStaff")]
    public async Task<IActionResult> Create(DailyOperationalInput input, CancellationToken ct)
    {
        try
        {
            input.Validate(DateOnly.FromDateTime(DateTime.UtcNow));
            var batch=await RequireBatchAsync(input.BatchId,ct);
            if(batch.Status!=BatchStatus.Active)return Conflict(new{error="invalid_batch",message="Completed batches cannot receive daily records."});
            var result=await Repository.CreateDailyRecordAsync(input,Uid,ct);
            return CreatedAtAction(nameof(List),new{batchId=result.BatchId},result);
        }
        catch(DomainRuleException ex){return Rule(ex);}
    }
}
