# Architecture

The ASP.NET web application and Flutter app currently use separate persistence paths:

```mermaid
flowchart LR
  B[Browser] --> W[ASP.NET MVC]
  W -->|Signed bearer token| A[ASP.NET API]
  A --> D[(SQL Server: SmartPoultry)]
  F[Flutter app] -->|Firebase Auth and Firestore SDK| G[Firebase]
```

## ASP.NET web/API

The browser posts email and password to MVC. The API verifies password hashes stored in SQL Server and returns a signed, short-lived platform token. MVC stores that token inside its protected HttpOnly authentication cookie and sends it to the API for authorized operations. The API reloads the user's current profile from SQL Server for each request, so disabled accounts and role changes take effect immediately.

EF Core creates the relational schema for users, farms, sheds, environment readings, batches, and manager assignments. SQL constraints enforce unique normalized emails, unique nonempty phone numbers, one SuperAdmin, foreign keys, and one active batch per shed. See [SQL Server setup](sql-server-setup.md).

In Development, the first public signup becomes SuperAdmin; later signups become FarmOwner. Production deployments should disable first-signup admin bootstrapping, provide a strong signing key, and configure a pre-seeded admin through environment variables.

## Flutter client

The separate Flutter client still uses Firebase Authentication and Firestore directly. Its Firebase rules and setup documentation remain applicable to mobile only. It has not yet been moved to the SQL-backed API.

## Layer responsibilities

- Domain: typed farm, shed, user, and batch models plus validation.
- Application: repository, account service, token, and access policy contracts.
- Infrastructure: EF Core SQL Server persistence and password hashing.
- API: authentication, role checks, and farm operations.
- MVC: browser views and protected session handling.
- Flutter: current independent Firebase client.
