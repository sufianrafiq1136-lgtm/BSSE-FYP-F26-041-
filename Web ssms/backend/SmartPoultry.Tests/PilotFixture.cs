using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using SmartPoultry.Domain;
using SmartPoultry.Infrastructure;

namespace SmartPoultry.Tests;

internal sealed record PilotFixture(string Password, Farm North, Farm South, Shed A, Shed B, Batch Active)
{
    public static async Task<PilotFixture> SeedAsync(SqlPlatformDbContext db)
    {
        var password = Convert.ToHexString(RandomNumberGenerator.GetBytes(24)) + "a!";
        foreach (var (id, role) in new[] {
            ("admin", UserRole.SuperAdmin), ("owner1", UserRole.FarmOwner), ("owner2", UserRole.FarmOwner),
            ("manager", UserRole.FarmManager), ("staff", UserRole.FarmStaff) })
        {
            var email = id + "@example.invalid";
            db.Users.Add(new SqlUser { Uid = id, Email = email, NormalizedEmail = email.ToUpperInvariant(),
                FullName = "Pilot " + role, Role = role.ToString(), PasswordHash = PasswordHashing.Hash(password),
                IsActive = true, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow });
        }
        await db.SaveChangesAsync();
        var repo = new SqlServerPlatformRepository(db);
        var ct = CancellationToken.None;
        var north = await repo.CreateFarmAsync(new FarmInput("Green Valley North Cooperative","Canal Road",null,"Lahore"),"owner1",ct);
        var south = await repo.CreateFarmAsync(new FarmInput("Southern Fields","Sahiwal Road",null,"Multan"),"owner2",ct);
        var a = await repo.CreateShedAsync(new ShedInput(north.Id,"Broiler House A",1500),ct);
        var b = await repo.CreateShedAsync(new ShedInput(north.Id,"Broiler House B",1800),ct);
        await repo.AssignManagerAsync(north.Id,"manager","admin",ct);
        await repo.AssignManagerAsync(south.Id,"manager","admin",ct);
        db.ManagerAssignments.Add(new SqlFarmManagerAssignment { Id = north.Id + "_staff", FarmId = north.Id,
            ManagerUid = "staff", AssignedBy = "owner1", AssignedAt = DateTime.UtcNow, IsActive = true });
        await db.SaveChangesAsync();
        await repo.SetShedAssignmentsAsync(north.Id,"staff",[a.Id],ct);
        await repo.SetShedAssignmentsAsync(north.Id,"manager",[a.Id,b.Id],ct);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        var old = await repo.CreateBatchAsync(new BatchInput(a.Id,"Winter cycle","Ross",today.AddDays(-50),550,"Pilot Hatchery"),ct);
        await repo.CompleteBatchAsync(old,today.AddDays(-10),ct);
        var active = await repo.CreateBatchAsync(new BatchInput(a.Id,"Spring cycle","Cobb",today.AddDays(-5),600,"Pilot Hatchery"),ct);
        await repo.CreateDailyRecordAsync(new DailyOperationalInput(active.Id,today,2,0,0,0,48,90,null,null,null,"Routine check"),"staff",ct);
        return new(password,north,south,a,b,active);
    }
}
