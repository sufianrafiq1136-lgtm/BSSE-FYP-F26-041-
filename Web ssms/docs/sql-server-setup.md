# SQL Server setup and migrations

## Local setup

The API uses EF Core and SQL Server. The default development connection string is:

```text
Server=localhost;Database=SmartPoultry;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True
```

It expects the Windows default SQL Server instance and Windows Authentication. If your instance differs, edit `backend/SmartPoultry.Api/appsettings.json` or set `ConnectionStrings__SmartPoultry` in the API process environment.

Start the API and MVC app in separate terminals:

```powershell
dotnet run --project backend/SmartPoultry.Api
dotnet run --project web/SmartPoultry.Web
```

The Development profiles use `http://localhost:5080` for the API and `http://localhost:5279` for MVC. The API uses a development-only signing key from its launch profile and first-account admin bootstrap. Replace the key and disable bootstrap outside local Development.

## Migration safety

The API calls `Database.Migrate` at startup. For a new database, the baseline migration creates the schema, followed by additive migrations for daily records, farm classification/hatchery data, reset tokens, and contact/bird type fields.

The older app used `EnsureCreated` without migration history. Before migration, startup checks that the existing database contains the reviewed core tables and required columns. If that baseline is present and migration history is absent, it records the baseline as applied and runs only the additive migrations. If the schema does not match the expected baseline, startup stops before making schema changes.

Before upgrading a database containing real data:

1. Take and verify a SQL Server backup.
2. Inspect the actual schema and compare it to the expected `EnsureCreated` baseline.
3. Generate/review the EF script using `dotnet ef migrations script --idempotent --project backend/SmartPoultry.Infrastructure --startup-project backend/SmartPoultry.Api`.
4. Apply first to a restored backup or staging database and verify records/relationships in SSMS.
5. Only then deploy to the target database.

The repository contains migration files, but an actual clean-database and existing-database SQL run still needs verification against a reachable SQL Server instance.

## Initial administrator and SMTP

For local Development, if there is no SuperAdmin, the first signup becomes SuperAdmin and later public signups are FarmOwners. To seed a deployment administrator, set `SMARTPOULTRY_INITIAL_ADMIN_EMAIL` and `SMARTPOULTRY_INITIAL_ADMIN_PASSWORD`; use a strong `SMARTPOULTRY_TOKEN_KEY` (at least 32 characters) and turn off first-signup bootstrap.

Password reset messages require SMTP settings (`Email__SmtpHost`, `Email__SmtpPort`, `Email__EnableSsl`, `Email__From`, `Email__Username`, `Email__Password`) and `WebApp__BaseUrl`. Keep SMTP credentials and production connection strings in environment variables or a secret store. `.env.example` documents variable names but is not loaded automatically by .NET.

The SQL database does not import Firebase Authentication or Firestore data. Existing Firebase data remains separate in the Flutter/Firebase project.
