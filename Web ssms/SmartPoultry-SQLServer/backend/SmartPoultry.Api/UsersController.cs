using FirebaseAdmin;
using FirebaseAdmin.Auth;
using Google.Cloud.Firestore;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Api;

[Authorize]
public sealed class UsersController(FirebaseApp app,FirestoreDb db,IPlatformRepository repository,IAccessPolicy access):ApiControllerBase(repository,access)
{
    [HttpGet("users/{uid}")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Get(string uid,CancellationToken ct){var profile=await Repository.GetUserAsync(uid,ct);return profile is null?NotFound(new{error="not_found"}):Ok(profile);}

    [HttpGet("users")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var result=new List<UserProfile>();
        await foreach(var user in FirebaseAuth.GetAuth(app).ListUsersAsync(null).WithCancellation(ct))
        {var profile=await Repository.GetUserAsync(user.Uid,ct);if(profile is not null)result.Add(profile);}
        return Ok(result.OrderBy(x=>x.FullName));
    }
    [HttpPost("users")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> Create(CreateUserInput input,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(input.FullName)||input.FullName.Trim().Length>120||string.IsNullOrWhiteSpace(input.Email)||input.Email.Length>254||!input.Email.Contains('@')||(input.PhoneNumber?.Length??0)>40||!Enum.TryParse<UserRole>(input.Role,true,out var role)||role==UserRole.SuperAdmin)
            return BadRequest(new{error="validation_error",message="Provide a name, email, optional phone and the FarmOwner or FarmManager role."});
        UserRecord? created=null;
        try
        {
            created=await FirebaseAuth.GetAuth(app).CreateUserAsync(new UserRecordArgs{Email=input.Email.Trim(),DisplayName=input.FullName.Trim(),PhoneNumber=input.PhoneNumber?.Trim(),Disabled=false},ct);
            await db.Collection("users").Document(created.Uid).CreateAsync(new Dictionary<string,object>{{"uid",created.Uid},{"fullName",input.FullName.Trim()},{"email",input.Email.Trim()},{"phoneNumber",input.PhoneNumber?.Trim()??""},{"role",role.ToString()},{"preferredLanguage","en"},{"isActive",true},{"createdAt",FieldValue.ServerTimestamp},{"updatedAt",FieldValue.ServerTimestamp}},ct);
            return Created($"/api/v1/users/{created.Uid}",new{uid=created.Uid,role=role.ToString(),message="Account created. The user can use Forgot Password to set their password."});
        }
        catch(FirebaseAuthException ex) when(ex.AuthErrorCode==AuthErrorCode.EmailAlreadyExists)
        {return Conflict(new{error="account_exists",message="An account with that email already exists."});}
        catch
        {
            if(created is not null)try{await FirebaseAuth.GetAuth(app).DeleteUserAsync(created.Uid,ct);}catch(Exception rollbackError){HttpContext.RequestServices.GetRequiredService<ILogger<UsersController>>().LogError(rollbackError,"Could not roll back a partially provisioned Firebase account.");}
            throw;
        }
    }
    [HttpPut("users/{uid}/status")][Authorize(Roles="SuperAdmin")]
    public async Task<IActionResult> SetStatus(string uid,UserStatusInput input,CancellationToken ct)
    {
        var doc=db.Collection("users").Document(uid);var snapshot=await doc.GetSnapshotAsync(ct);if(!snapshot.Exists)return NotFound(new{error="not_found"});
        var profile=await Repository.GetUserAsync(uid,ct);if(profile?.Role==UserRole.SuperAdmin&&uid==Uid&&!input.IsActive)return Conflict(new{error="self_disable",message="A Super Admin cannot disable their own account."});
        await FirebaseAuth.GetAuth(app).UpdateUserAsync(new UserRecordArgs{Uid=uid,Disabled=!input.IsActive},ct);
        await doc.UpdateAsync(new Dictionary<string,object>{{"isActive",input.IsActive},{"updatedAt",FieldValue.ServerTimestamp}},cancellationToken:ct);
        return NoContent();
    }
}
public sealed record CreateUserInput(string FullName,string Email,string? PhoneNumber,string Role);
public sealed record UserStatusInput(bool IsActive);

