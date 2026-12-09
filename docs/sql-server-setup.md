# SQL Server setup for the ASP.NET web app

## Local setup

The API uses Entity Framework Core with the SQL Server provider. The default development connection string is:

```text
Server=localhost;Database=SmartPoultry;Trusted_Connection=True;TrustServerCertificate=True;MultipleActiveResultSets=True
```

It expects the Windows default SQL Server instance and Windows Authentication. If your instance name differs, edit `backend/SmartPoultry.Api/appsettings.json` or set `ConnectionStrings__SmartPoultry` in the API process environment. The API calls `EnsureCreated` on startup; the `SmartPoultry` database and tables appear in SSMS after the first successful API launch.

Start the API and web app from the repository root:

```powershell
dotnet run --project backend/SmartPoultry.Api
dotnet run --project web/SmartPoultry.Web
```

The API listens on `http://localhost:5080` and the web app on `http://localhost:5279` in the supplied Development launch profiles.

## Admin bootstrap

For local Development, if the database has no SuperAdmin, the first account registered on the web signup page receives the `SuperAdmin` role. Subsequent public signups receive `FarmOwner`. Team members and accounts created by an administrator start with `farm1234` and must change it after their first sign-in.

For a deployment that needs a pre-seeded admin, set both `SMARTPOULTRY_INITIAL_ADMIN_EMAIL` and `SMARTPOULTRY_INITIAL_ADMIN_PASSWORD` before starting the API. Set a strong `SMARTPOULTRY_TOKEN_KEY` (at least 32 characters) outside Development and disable first-signup admin bootstrapping. Do not reuse the local development signing key in a deployed environment.

## Firebase data

The SQL database is a new store. This change does not import Firebase Authentication users or Firestore records. Existing Firebase data remains in the Firebase project and the retained Flutter/Firebase folders; import any farm data separately before switching users to the SQL-backed web app.
