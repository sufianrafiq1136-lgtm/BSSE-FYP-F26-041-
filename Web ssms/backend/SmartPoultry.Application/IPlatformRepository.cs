using SmartPoultry.Domain;

namespace SmartPoultry.Application;

public interface IPlatformRepository
{
    Task<UserProfile?> GetUserAsync(string uid, CancellationToken ct);
    Task<UserProfile?> RestoreOwnerProfileFromFarmAsync(string uid, string email, string fullName, string? phoneNumber, CancellationToken ct);
    Task RegisterFarmOwnerAsync(string uid, string fullName, string email, string? phoneNumber, CancellationToken ct);
    Task<UserProfile> CreateFarmTeamMemberAsync(string farmId, string uid, string fullName, string email, string? phoneNumber, UserRole role, string assignedBy, CancellationToken ct);
    Task<UserProfile> UpdateUserProfileAsync(string uid, string fullName, string? phoneNumber, string preferredLanguage, CancellationToken ct);
    Task<Page<Farm>> GetFarmPageAsync(string uid, UserRole role, int page, int size, string? search, CancellationToken ct, string? farmType = null, bool? active = null);
    Task<IReadOnlyList<Farm>> ListFarmsAsync(string uid, UserRole role, int page, int size, string? search, CancellationToken ct);
    Task<int> CountFarmsAsync(string uid, UserRole role, string? search, CancellationToken ct);
    Task<Farm?> GetFarmAsync(string id, CancellationToken ct);
    Task<Farm> CreateFarmAsync(FarmInput input, string ownerId, CancellationToken ct);
    Task<bool> CanSeeShedAsync(string uid,UserRole role,string shedId,CancellationToken ct);
    Task<TeamAssignments> TeamAssignmentsAsync(string farmId,string actor,UserRole role,CancellationToken ct);
    Task SetShedAssignmentsAsync(string farmId,string member,string[] shedIds,CancellationToken ct);
    Task<ShedsOverview> GetShedsOverviewAsync(string uid, UserRole role, CancellationToken ct);
    Task<Farm> UpdateFarmAsync(Farm farm, FarmInput input, CancellationToken ct);
    Task ArchiveFarmAsync(Farm farm, CancellationToken ct);
    Task ActivateFarmAsync(Farm farm, CancellationToken ct);
    Task<IReadOnlyList<Shed>> ListShedsAsync(string uid, UserRole role, string? farmId, CancellationToken ct, string? search = null, string? status = null);
    Task RecordEnvironmentAsync(Shed shed, EnvironmentInput input, string uid, CancellationToken ct);
    Task<Shed?> GetShedAsync(string id, CancellationToken ct);
    Task<Shed> CreateShedAsync(ShedInput input, CancellationToken ct);
    Task<Shed> UpdateShedAsync(Shed shed, ShedInput input, CancellationToken ct);
    Task ArchiveShedAsync(Shed shed, CancellationToken ct);
    Task ActivateShedAsync(Shed shed, CancellationToken ct);
    Task<IReadOnlyList<Batch>> ListBatchesAsync(string uid, UserRole role, string? farmId, string? shedId, CancellationToken ct, string? search = null, string? status = null);
    Task<Batch?> GetBatchAsync(string id, CancellationToken ct);
    Task<Batch> CreateBatchAsync(BatchInput input, CancellationToken ct);
    Task<Batch> UpdateBatchAsync(Batch batch, BatchInput input, CancellationToken ct);
    Task<Batch> CompleteBatchAsync(Batch batch, DateOnly completionDate, CancellationToken ct);
    Task AssignManagerAsync(string farmId, string managerUid, string assignedBy, CancellationToken ct);
    Task RemoveManagerAsync(string farmId, string managerUid, CancellationToken ct);
    Task<IReadOnlyList<FarmManagerAssignment>> ListManagersAsync(string farmId, CancellationToken ct);
    Task<IReadOnlyList<IssueView>> GetIssuesAsync(string uid,UserRole role,CancellationToken ct);
    Task ReportIssueAsync(string uid,UserRole role,IssueInput input,CancellationToken ct);
    Task<IReadOnlyList<ActivityEvent>> GetActivityAsync(string uid,UserRole role,CancellationToken ct);
    Task<DashboardSummary> GetDashboardAsync(string uid, UserRole role, CancellationToken ct);
    Task<IReadOnlyList<DailyOperationalRecord>> ListDailyRecordsAsync(string uid, UserRole role, string? farmId, string? batchId, DateOnly? from, DateOnly? to, CancellationToken ct);
    Task<DailyOperationalRecord> CreateDailyRecordAsync(DailyOperationalInput input, string uid, CancellationToken ct);
}

public interface IAccountService
{
    Task<UserProfile> RegisterOwnerAsync(string fullName,string email,string? phoneNumber,string password,CancellationToken ct);
    Task<UserProfile?> AuthenticateAsync(string email,string password,CancellationToken ct);
    Task<UserProfile> ProvisionTeamMemberAsync(string farmId,string fullName,string email,string phoneNumber,UserRole role,string assignedBy,CancellationToken ct);
    Task<UserProfile> CreateManagedUserAsync(string fullName,string email,string? phoneNumber,UserRole role,CancellationToken ct);
    Task<UserProfile> ChangePasswordAsync(string uid,string currentPassword,string newPassword,CancellationToken ct);
    Task<Page<UserProfile>> SearchUsersAsync(string? search,string? role,bool? active,int page,int size,CancellationToken ct);
    Task<UserProfile> EditMemberContactAsync(string actor,string farmId,string member,string name,string? phone,CancellationToken ct);
    Task<UserProfile> EditManagedUserAsync(string uid,string name,string? phone,UserRole role,CancellationToken ct);
    Task<IReadOnlyList<UserProfile>> ListUsersAsync(CancellationToken ct);
    Task<UserProfile?> SetActiveAsync(string uid,bool active,CancellationToken ct);
}

public interface IPasswordResetService
{
    Task RequestAsync(string email, CancellationToken ct);
    Task<bool> ResetAsync(string email, string token, string newPassword, CancellationToken ct);
}

public interface IAccessPolicy
{
    Task<bool> CanAccessFarmAsync(string uid, UserRole role, Farm farm, CancellationToken ct);
}
