using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class FarmsController(IPlatformRepository repository, IAccessPolicy access,IAccountService accounts) : ApiControllerBase(repository, access)
{
    [HttpGet("farms")]
    public async Task<IActionResult> List([FromQuery]int page=1,[FromQuery]int pageSize=20,[FromQuery]string? search=null,[FromQuery]string? farmType=null,[FromQuery]bool? active=null,CancellationToken ct=default)
    { page=Math.Max(1,page);pageSize=Math.Clamp(pageSize,1,100);return Ok(await Repository.GetFarmPageAsync(Uid,Role,page,pageSize,search,ct,farmType,active)); }
    [HttpGet("farms/{id}")]
    public async Task<IActionResult> Get(string id,CancellationToken ct){try{var f=await RequireFarmAsync(id,ct);return Ok(f);}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("farms")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Create(FarmCreateInput input,CancellationToken ct)
    {
        try
        {
            InputRules.ValidateFarm(input.Farm);
            if (Role == UserRole.FarmOwner && input.OwnerId != null && input.OwnerId != Uid)
                return Forbid();
            var ownerId = Role == UserRole.FarmOwner ? Uid : input.OwnerId;
            if (string.IsNullOrWhiteSpace(ownerId))
                return BadRequest(new { error = "invalid_owner", message = "Choose a farm owner." });
            var owner = await Repository.GetUserAsync(ownerId, ct);
            if (owner is not { IsActive: true, Role: UserRole.FarmOwner })
                return BadRequest(new { error = "invalid_owner", message = "Choose an active farm owner." });
            var farm = await Repository.CreateFarmAsync(input.Farm, ownerId, ct);
            return CreatedAtAction(nameof(Get), new { id = farm.Id }, farm);
        }
        catch (DomainRuleException ex) { return Rule(ex); }
    }
    [HttpPut("farms/{id}")]
    public async Task<IActionResult> Update(string id,FarmInput input,CancellationToken ct)
    {try{InputRules.ValidateFarm(input);var farm=await RequireFarmAsync(id,ct);if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner))return Forbid();if(Role==UserRole.FarmOwner&&input.OwnerId is not null&&input.OwnerId!=farm.OwnerId)return Forbid();if(!farm.IsActive)return Conflict(new{error="conflict",message="Archived farms cannot be edited."});return Ok(await Repository.UpdateFarmAsync(farm,input,ct));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("farms/{id}/archive")]
    public async Task<IActionResult> Archive(string id,CancellationToken ct)
    {try{var farm=await RequireFarmAsync(id,ct);if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner))return Forbid();if(!farm.IsActive)return Conflict(new{error="conflict",message="Farm is already archived."});await Repository.ArchiveFarmAsync(farm,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("farms/{id}/activate")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Activate(string id,CancellationToken ct){try{var farm=await RequireFarmAsync(id,ct);if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner))return Forbid();await Repository.ActivateFarmAsync(farm,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpGet("farms/{id}/managers")]
    public async Task<IActionResult> Managers(string id,CancellationToken ct)
    {
        try
        {
            await RequireFarmAsync(id,ct);
            if (Role==UserRole.FarmStaff) return Ok(Array.Empty<FarmTeamMemberDto>());
            var assignments=await Repository.ListManagersAsync(id,ct);
            var members=new List<FarmTeamMemberDto>();
            foreach(var assignment in assignments)
            {
                var user=await Repository.GetUserAsync(assignment.ManagerUid,ct);
                if(user is not null)members.Add(new(assignment.Id,assignment.FarmId,user.Uid,user.FullName,Role==UserRole.FarmManager?"":user.Email,Role==UserRole.FarmManager?null:user.PhoneNumber,user.Role.ToString(),Role==UserRole.FarmManager?"":assignment.AssignedBy,assignment.AssignedAt,assignment.IsActive));
            }
            return Ok(members);
        }
        catch(DomainRuleException e){return Rule(e);}
    }
    [HttpPost("farms/{id}/managers")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> AssignManager(string id,[FromBody]ManagerAssignmentInput input,CancellationToken ct){try{await RequireFarmAsync(id,ct);if(string.IsNullOrWhiteSpace(input.ManagerUid))return BadRequest(new{error="validation_error",message="ManagerUid is required."});await Repository.AssignManagerAsync(id,input.ManagerUid.Trim(),Uid,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpDelete("farms/{id}/managers/{managerUid}")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> RemoveManager(string id,string managerUid,CancellationToken ct){try{await RequireFarmAsync(id,ct);await Repository.RemoveManagerAsync(id,managerUid,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}

    [HttpGet("farms/{id}/assignments")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> Assignments(string id,CancellationToken ct)
    {
        try { await RequireFarmAsync(id,ct); return Ok(await Repository.TeamAssignmentsAsync(id,Uid,Role,ct)); }
        catch(DomainRuleException ex){return Rule(ex);}
    }
    [HttpPut("farms/{id}/team/{member}")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> EditMember(string id,string member,MemberContact input,CancellationToken ct)
    {
        try {await RequireFarmAsync(id,ct);await accounts.EditMemberContactAsync(Uid,id,member,input.FullName,input.PhoneNumber,ct);return NoContent();}
        catch(DomainRuleException ex){return Rule(ex);}
    }
    [HttpPut("farms/{id}/assignments/{member}/sheds")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> GrantSheds(string id,string member,[FromBody]string[] shedIds,CancellationToken ct)
    {
        try { await RequireFarmAsync(id,ct); await Repository.SetShedAssignmentsAsync(id,member,shedIds,ct); return NoContent(); }
        catch(DomainRuleException ex){return Rule(ex);}
    }
    [HttpPost("farms/{id}/team")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> CreateTeamMember(string id,CreateTeamMemberInput input,CancellationToken ct)
    {
        try
        {
            var farm=await RequireFarmAsync(id,ct);
            if(!farm.IsActive)return Conflict(new{error="conflict",message="Archived farms cannot receive team members."});
            if(string.IsNullOrWhiteSpace(input.FullName)||input.FullName.Trim().Length>120||string.IsNullOrWhiteSpace(input.Email)||input.Email.Length>254||!input.Email.Contains('@')||
                string.IsNullOrWhiteSpace(input.PhoneNumber)||!System.Text.RegularExpressions.Regex.IsMatch(input.PhoneNumber.Trim(),@"^\+[1-9]\d{7,14}$")||
                !Enum.TryParse<UserRole>(input.Role,true,out var role)||role is not (UserRole.FarmManager or UserRole.FarmStaff))
                return BadRequest(new{error="validation_error",message="Provide a name, email, international phone number and a valid team role."});

            try
            {
                var profile=await accounts.ProvisionTeamMemberAsync(farm.Id,input.FullName.Trim(),input.Email.Trim(),input.PhoneNumber.Trim(),role,Uid,ct);
                return Created($"/api/v1/users/{profile.Uid}",new{uid=profile.Uid,role=profile.Role.ToString(),farmId=farm.Id,message="Team account created. Complete setup by email."});
            }
            catch(DomainRuleException ex) when(ex.Code is "account_exists" or "phone_exists")
            {return Conflict(new{error=ex.Code,message=ex.Message});}
        }
        catch(DomainRuleException ex){return Rule(ex);}
    }
}
public sealed record ManagerAssignmentInput(string ManagerUid);
public sealed record FarmCreateInput(string? OwnerId,FarmInput Farm);
public sealed record CreateTeamMemberInput(string FullName,string Email,string PhoneNumber,string Role);
public sealed record FarmTeamMemberDto(string Id,string FarmId,string ManagerUid,string FullName,string Email,string? PhoneNumber,string Role,string AssignedBy,DateTime AssignedAt,bool IsActive);
public sealed record MemberContact(string FullName,string? PhoneNumber);
