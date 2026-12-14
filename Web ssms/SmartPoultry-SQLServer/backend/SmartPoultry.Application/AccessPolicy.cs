using SmartPoultry.Domain;

namespace SmartPoultry.Application;

public sealed class AccessPolicy(IPlatformRepository repository) : IAccessPolicy
{
    public async Task<bool> CanAccessFarmAsync(string uid, UserRole role, Farm farm, CancellationToken ct)
    {
        if (role == UserRole.SuperAdmin) return true;
        if (role == UserRole.FarmOwner) return farm.OwnerId == uid;
        if (role is UserRole.FarmManager or UserRole.FarmStaff)
            return (await repository.ListManagersAsync(farm.Id, ct)).Any(x => x.ManagerUid == uid && x.IsActive);
        return false;
    }
}
