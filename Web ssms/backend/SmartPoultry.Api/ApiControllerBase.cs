using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[ApiController]
[Route("api/v1")]
public abstract class ApiControllerBase : ControllerBase
{
    protected IPlatformRepository Repository { get; }
    private readonly IAccessPolicy _access;

    protected ApiControllerBase(IPlatformRepository repository, IAccessPolicy access)
    {
        Repository = repository;
        _access = access;
    }

    protected string Uid => User.FindFirstValue(ClaimTypes.NameIdentifier)!;
    protected UserRole Role => Enum.Parse<UserRole>(User.FindFirstValue(ClaimTypes.Role)!);
    protected async Task<Farm> RequireFarmAsync(string id, CancellationToken ct)
    {
        var farm = await Repository.GetFarmAsync(id, ct);
        if (farm is null) throw new DomainRuleException("not_found", "Farm was not found.");
        if (!await _access.CanAccessFarmAsync(Uid, Role, farm, ct)) throw new DomainRuleException("forbidden", "You do not have access to this farm.");
        return farm;
    }
    protected async Task<Shed> RequireShedAsync(string id, CancellationToken ct, bool requireActive=true)
    {
        var shed = await Repository.GetShedAsync(id, ct);
        if (shed is null) throw new DomainRuleException("not_found", "Shed was not found.");
        if (!await Repository.CanSeeShedAsync(Uid,Role,shed.Id,ct))
            throw new DomainRuleException("forbidden","This shed is outside your assignments.");
        if (requireActive && shed.Status != RecordStatus.Active) throw new DomainRuleException("conflict", "This shed is archived.");
        return shed;
    }
    protected async Task<Batch> RequireBatchAsync(string id, CancellationToken ct)
    {
        var batch = await Repository.GetBatchAsync(id, ct);
        if (batch is null) throw new DomainRuleException("not_found", "Batch was not found.");
        var shed = await Repository.GetShedAsync(batch.ShedId, ct);
        if (shed is null) throw new DomainRuleException("not_found", "Batch shed was not found.");
        if (!await Repository.CanSeeShedAsync(Uid,Role,shed.Id,ct))
            throw new DomainRuleException("forbidden","This shed is outside your assignments.");
        return batch;
    }
    protected ObjectResult Rule(DomainRuleException ex)
    {
        var status = ex.Code switch { "not_found" => 404, "forbidden" => 403, "conflict" or "active_batch_exists" or "active_batches_exist" or "duplicate_record" or "negative_birds" or "capacity_exceeded" or "historical_record_conflict" => 409, _ => 400 };
        return StatusCode(status, new { error = ex.Code, message = ex.Message });
    }
}
