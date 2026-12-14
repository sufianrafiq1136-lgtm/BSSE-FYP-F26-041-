using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace SmartPoultry.Infrastructure;

// Users.Email is the login name. Keep the existing primary key and all farm FKs.
public sealed class PlatformIdentityStore(SqlPlatformDbContext db) :
    IUserPasswordStore<SqlUser>, IUserSecurityStampStore<SqlUser>
{
    public void Dispose() { }
    public Task<string> GetUserIdAsync(SqlUser u, CancellationToken ct) => Task.FromResult(u.Uid);
    public Task<string?> GetUserNameAsync(SqlUser u, CancellationToken ct) => Task.FromResult<string?>(u.Email);
    public Task SetUserNameAsync(SqlUser u, string? name, CancellationToken ct)
    {
        u.Email = name ?? throw new ArgumentNullException(nameof(name));
        return Task.CompletedTask;
    }
    public Task<string?> GetNormalizedUserNameAsync(SqlUser u, CancellationToken ct) => Task.FromResult<string?>(u.NormalizedEmail);
    public Task SetNormalizedUserNameAsync(SqlUser u, string? name, CancellationToken ct)
    {
        u.NormalizedEmail = name ?? throw new ArgumentNullException(nameof(name));
        return Task.CompletedTask;
    }
    public Task<SqlUser?> FindByIdAsync(string id, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.Uid == id, ct);
    public Task<SqlUser?> FindByNameAsync(string name, CancellationToken ct) => db.Users.SingleOrDefaultAsync(u => u.NormalizedEmail == name, ct);
    public Task SetPasswordHashAsync(SqlUser u, string? hash, CancellationToken ct) { u.PasswordHash = hash ?? ""; return Task.CompletedTask; }
    public Task<string?> GetPasswordHashAsync(SqlUser u, CancellationToken ct) => Task.FromResult<string?>(u.PasswordHash);
    public Task<bool> HasPasswordAsync(SqlUser u, CancellationToken ct) => Task.FromResult(u.PasswordHash.Length > 0);
    public Task<string?> GetSecurityStampAsync(SqlUser u, CancellationToken ct) => Task.FromResult<string?>(u.SecurityStamp.ToString("N"));
    public Task SetSecurityStampAsync(SqlUser u, string stamp, CancellationToken ct)
    {
        // UserManager supplies an opaque random stamp. Store its change as a fresh UUID.
        u.SecurityStamp = Guid.NewGuid();
        return Task.CompletedTask;
    }
    public Task<IdentityResult> DeleteAsync(SqlUser u, CancellationToken ct) =>
        Task.FromResult(IdentityResult.Failed(new IdentityError { Description = "Deactivate an account to preserve its history." }));
    public async Task<IdentityResult> CreateAsync(SqlUser u, CancellationToken ct)
    {
        db.Users.Add(u);
        try { await db.SaveChangesAsync(ct); return IdentityResult.Success; }
        catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException { Number: 2601 or 2627 })
        {
            db.Entry(u).State = EntityState.Detached;
            return IdentityResult.Failed(new IdentityError { Code = "DuplicateUserName", Description = "Email or phone already registered." });
        }
    }
    public async Task<IdentityResult> UpdateAsync(SqlUser u, CancellationToken ct)
    {
        u.UpdatedAt = DateTime.UtcNow;
        try { await db.SaveChangesAsync(ct); return IdentityResult.Success; }
        catch (DbUpdateConcurrencyException) { return IdentityResult.Failed(new IdentityErrorDescriber().ConcurrencyFailure()); }
    }
}

public sealed class CompatiblePasswordHasher : PasswordHasher<SqlUser>
{
    public override PasswordVerificationResult VerifyHashedPassword(SqlUser user, string hash, string password)
    {
        if (hash.StartsWith("pbkdf2-sha256$", StringComparison.Ordinal))
            return PasswordHashing.Verify(hash, password) ? PasswordVerificationResult.SuccessRehashNeeded : PasswordVerificationResult.Failed;
        return base.VerifyHashedPassword(user, hash, password);
    }
}
