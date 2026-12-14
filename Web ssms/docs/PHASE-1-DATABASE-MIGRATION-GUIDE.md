# Database provisioning

Normal API startup performs no DDL and never creates an administrator. The service account needs SELECT/INSERT/UPDATE on approved application tables and read access to migration history. Give the deployment identity the DDL privileges separately. GET /health is liveness. GET /health/ready returns 503 for an unreachable database or pending migrations.

Set SMARTPOULTRY_MIGRATIONS_CONNECTION through your secret store for the intended catalog. The explicit CLI accepts an empty/new catalog or a database whose recorded migrations are a recognized prefix. An untracked nonempty catalog requires a restored copy, a schema comparison and an explicitly reviewed conversion. It is never automatically stamped.

```powershell
dotnet ef migrations script --idempotent --project backend/SmartPoultry.Infrastructure --startup-project backend/SmartPoultry.Api --output reviewed-upgrade.sql
dotnet ef migrations has-pending-model-changes --project backend/SmartPoultry.Infrastructure --startup-project backend/SmartPoultry.Api
dotnet run --project backend/SmartPoultry.Api -- --provision
```

Use the last command only against an explicitly selected and approved target. For the working database, first back up and verify restoration, review the generated script, rehearse with a restored copy and obtain the owner's approval. Rehearse rollback by restoring the backup. The optional --seed-admin command accepts SMARTPOULTRY_INITIAL_ADMIN_EMAIL and SMARTPOULTRY_INITIAL_ADMIN_PASSWORD from the environment and refuses a second administrator.

Roman Urdu: Pehle backup ki copy par script check karein. API chalane se schema khud nahin badalta. Test ke liye xUnit apna alag database banata hai.

AddAccountSessionVersion only adds Users.SecurityStamp with a per-row NEWID() default and nullable PasswordResets.IssuedStamp. It preserves existing IDs, relationships and password hashes. Previously issued recovery tokens need reissuing. Previous bearer tokens do not satisfy the new validator, so users sign in again at deployment. Existing MustChangePassword accounts must request an emailed setup link. Configure Email:SmtpHost, Email:From and the HTTPS WebApp:BaseUrl before rollout. Only Testing enables local Email:TestPickupDirectory. No working database upgrade has been applied. For deployment use the supported patched ASP.NET Core 10 runtime (10.0.16 or later) for both hosts.
