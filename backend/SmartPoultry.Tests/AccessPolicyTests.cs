using System.Reflection;
using SmartPoultry.Application;
using SmartPoultry.Domain;

namespace SmartPoultry.Tests;

public sealed class AccessPolicyTests
{
    private static readonly Farm Farm = new("farm-a", "North", "Canal Road", "Lahore", null, "Broiler", "owner-a", "", true, DateTime.UtcNow, DateTime.UtcNow);

    [Theory]
    [InlineData(UserRole.FarmManager)]
    [InlineData(UserRole.FarmStaff)]
    public async Task Assigned_team_roles_can_access_their_farm(UserRole role)
    {
        var policy = CreatePolicy([Assignment("member-a", isActive: true)]);

        Assert.True(await policy.CanAccessFarmAsync("member-a", role, Farm, CancellationToken.None));
    }

    [Theory]
    [InlineData(UserRole.FarmManager)]
    [InlineData(UserRole.FarmStaff)]
    public async Task Inactive_or_other_farm_assignments_do_not_grant_access(UserRole role)
    {
        var policy = CreatePolicy([Assignment("member-a", isActive: false), Assignment("member-b", isActive: true, farmId: "farm-b")]);

        Assert.False(await policy.CanAccessFarmAsync("member-a", role, Farm, CancellationToken.None));
        Assert.False(await policy.CanAccessFarmAsync("member-b", role, Farm, CancellationToken.None));
    }

    [Fact]
    public async Task Farm_owner_can_access_only_their_own_farm()
    {
        var policy = CreatePolicy([]);

        Assert.True(await policy.CanAccessFarmAsync("owner-a", UserRole.FarmOwner, Farm, CancellationToken.None));
        Assert.False(await policy.CanAccessFarmAsync("owner-b", UserRole.FarmOwner, Farm, CancellationToken.None));
    }

    [Fact]
    public async Task Super_admin_access_does_not_depend_on_a_team_assignment()
    {
        var policy = CreatePolicy([]);

        Assert.True(await policy.CanAccessFarmAsync("application-owner", UserRole.SuperAdmin, Farm, CancellationToken.None));
    }

    private static AccessPolicy CreatePolicy(IReadOnlyList<FarmManagerAssignment> assignments)
    {
        var repository = DispatchProxy.Create<IPlatformRepository, RepositoryStub>();
        ((RepositoryStub)(object)repository).Assignments = assignments;
        return new AccessPolicy(repository);
    }

    private static FarmManagerAssignment Assignment(string uid, bool isActive, string farmId = "farm-a") =>
        new($"{farmId}_{uid}", farmId, uid, "owner-a", DateTime.UtcNow, isActive);

    public class RepositoryStub : DispatchProxy
    {
        public IReadOnlyList<FarmManagerAssignment> Assignments { get; set; } = [];

        protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
        {
            if (targetMethod?.Name == nameof(IPlatformRepository.ListManagersAsync))
            {
                var farmId = args?[0] as string;
                return Task.FromResult<IReadOnlyList<FarmManagerAssignment>>(
                    Assignments.Where(x => x.FarmId == farmId).ToArray());
            }

            throw new NotSupportedException($"Unexpected repository call: {targetMethod?.Name}");
        }
    }
}
