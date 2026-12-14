using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class FarmsController(IPlatformRepository repository, IAccessPolicy access, FirebaseApp app) : ApiControllerBase(repository, access)
{
    [HttpGet("farms")]
    public async Task<IActionResult> List([FromQuery]int page=1,[FromQuery]int pageSize=20,[FromQuery]string? search=null,CancellationToken ct=default)
    { page=Math.Max(1,page);pageSize=Math.Clamp(pageSize,1,100);return Ok(await Repository.GetFarmPageAsync(Uid,Role,page,pageSize,search,ct)); }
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
    {try{InputRules.ValidateFarm(input);var farm=await RequireFarmAsync(id,ct);if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner))return Forbid();if(!farm.IsActive)return Conflict(new{error="conflict",message="Archived farms cannot be edited."});return Ok(await Repository.UpdateFarmAsync(farm,input,ct));}catch(DomainRuleException e){return Rule(e);}}
    [HttpPost("farms/{id}/archive")]
    public async Task<IActionResult> Archive(string id,CancellationToken ct)
    {try{var farm=await RequireFarmAsync(id,ct);if(Role is not (UserRole.SuperAdmin or UserRole.FarmOwner))return Forbid();if(!farm.IsActive)return Conflict(new{error="conflict",message="Farm is already archived."});await Repository.ArchiveFarmAsync(farm,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpGet("farms/{id}/managers")]
    public async Task<IActionResult> Managers(string id,CancellationToken ct)
    {
        try
        {
            await RequireFarmAsync(id,ct);
            var assignments=await Repository.ListManagersAsync(id,ct);
            var members=new List<FarmTeamMemberDto>();
            foreach(var assignment in assignments)
            {
                var user=await Repository.GetUserAsync(assignment.ManagerUid,ct);
                if(user is not null)members.Add(new(assignment.Id,assignment.FarmId,user.Uid,user.FullName,user.Email,user.PhoneNumber,user.Role.ToString(),assignment.AssignedBy,assignment.AssignedAt,assignment.IsActive));
            }
            return Ok(members);
        }
        catch(DomainRuleException e){return Rule(e);}
    }
    [HttpPost("farms/{id}/managers")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> AssignManager(string id,[FromBody]ManagerAssignmentInput input,CancellationToken ct){try{await RequireFarmAsync(id,ct);if(string.IsNullOrWhiteSpace(input.ManagerUid))return BadRequest(new{error="validation_error",message="ManagerUid is required."});await Repository.AssignManagerAsync(id,input.ManagerUid.Trim(),Uid,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}
    [HttpDelete("farms/{id}/managers/{managerUid}")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> RemoveManager(string id,string managerUid,CancellationToken ct){try{await RequireFarmAsync(id,ct);await Repository.RemoveManagerAsync(id,managerUid,ct);return NoContent();}catch(DomainRuleException e){return Rule(e);}}

    [HttpPost("farms/{id}/team")][Authorize(Roles="SuperAdmin,FarmOwner")]
    public async Task<IActionResult> CreateTeamMember(string id,CreateTeamMemberInput input,CancellationToken ct)
    {
        try
        {
            var farm=await RequireFarmAsync(id,ct);
            if(!farm.IsActive)return Conflict(new{error="conflict",message="Archived farms cannot receive team members."});
            if(string.IsNullOrWhiteSpace(input.FullName)||input.FullName.Trim().Length>120||string.IsNullOrWhiteSpace(input.Email)||input.Email.Length>254||!input.Email.Contains('@')||
                string.IsNullOrWhiteSpace(input.PhoneNumber)||!System.Text.RegularExpressions.Regex.IsMatch(input.PhoneNumber.Trim(),@"^\+[1-9]\d{7,14}$")||
                !Enum.TryParse<UserRole>(input.Role,true,out var role)||role is not (UserRole.FarmManager or UserRole.FarmStaff)||
                string.IsNullOrWhiteSpace(input.IdToken)||input.IdToken.Length>10000)
                return BadRequest(new{error="validation_error",message="Provide a name, email, international phone number, a valid team role, and the new member's Firebase sign-in token."});

            FirebaseToken memberToken;
            try { memberToken=await FirebaseAuth.GetAuth(app).VerifyIdTokenAsync(input.IdToken,checkRevoked:false,cancellationToken:ct); }
            catch(FirebaseAuthException) { return Unauthorized(new{error="invalid_member_token",message="The new member account could not be verified. Please try again."}); }
            if(!memberToken.Claims.TryGetValue("email",out var emailValue)||emailValue is not string memberEmail||
                !string.Equals(memberEmail.Trim(),input.Email.Trim(),StringComparison.OrdinalIgnoreCase))
                return BadRequest(new{error="email_mismatch",message="The Firebase account email must match the team member email."});

            try
            {
                var profile=await Repository.CreateFarmTeamMemberAsync(farm.Id,memberToken.Uid,input.FullName.Trim(),memberEmail.Trim(),input.PhoneNumber.Trim(),role,Uid,ct);
                return Created($"/api/v1/users/{profile.Uid}",new{uid=profile.Uid,role=profile.Role.ToString(),farmId=farm.Id,message="Team member added. They can sign in on another device with this email and password."});
            }
            catch(DomainRuleException ex) when(ex.Code is "account_exists" or "phone_exists")
            {return Conflict(new{error=ex.Code,message=ex.Message});}
        }
        catch(DomainRuleException ex){return Rule(ex);}
    }
}
public sealed record ManagerAssignmentInput(string ManagerUid);
public sealed record FarmCreateInput(string? OwnerId,FarmInput Farm);
public sealed record CreateTeamMemberInput(string FullName,string Email,string PhoneNumber,string Role,string IdToken);
public sealed record FarmTeamMemberDto(string Id,string FarmId,string ManagerUid,string FullName,string Email,string? PhoneNumber,string Role,string AssignedBy,DateTime AssignedAt,bool IsActive);

