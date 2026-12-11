# SmartPoultry

SmartPoultry is a web-only poultry farm management solution built with ASP.NET Core MVC, ASP.NET Core Web API, EF Core, and Microsoft SQL Server. The active solution is `SmartPoultry.sln`. The separate Flutter/Firebase client and duplicate project folders are outside the active web scope.

## Run locally

1. Start a SQL Server instance that accepts the connection in `backend/SmartPoultry.Api/appsettings.json`, or set `ConnectionStrings__SmartPoultry` to your instance.
2. Start the API from the repo root: `dotnet run --project backend/SmartPoultry.Api`. The Development launch profile supplies a local-only token signing key and enables first-account administrator bootstrap. Never deploy those launch settings.
3. Start MVC in another terminal: `dotnet run --project web/SmartPoultry.Web`.
4. Open `http://localhost:5279/Auth/SignUp` and create an account. Farm data and account records are stored in SQL Server.

The API applies EF Core migrations on startup. A new database is created through migrations. For an existing database previously created by `EnsureCreated`, the API checks the expected baseline tables/columns, records the baseline migration only when that schema matches, then applies additive migrations. If it detects a schema mismatch, startup stops without attempting a destructive conversion. Back up existing data before any production schema upgrade.

Password reset email requires SMTP configuration. `.env.example` lists the setting names; .NET does not automatically load that file, so configure environment variables or user secrets. Until SMTP is configured, the UI shows a generic response and no reset email is sent.

## Projects and docs

- `backend/SmartPoultry.Domain`, `Application`, `Infrastructure`, `Api`: layered SQL-backed server implementation.
- `web/SmartPoultry.Web`: ASP.NET Core MVC browser application.
- `backend/SmartPoultry.Tests`: domain/access unit tests.
- `docs/phase1-requirement-checklist.md`: audit baseline and current implementation gaps.
- `docs/phase1-report.md`: verified implementation status and remaining work.
- `docs/sql-server-setup.md`: SQL Server setup and migration guidance.

## Verify

```powershell
dotnet build SmartPoultry.sln --no-restore -m:1
dotnet test SmartPoultry.sln --no-build --no-restore -m:1
```

SQL-backed integration tests, live database migration verification, and browser acceptance testing still require a reachable SQL Server and test account; see the Phase 1 report.
