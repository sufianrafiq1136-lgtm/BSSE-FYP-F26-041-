# Architecture

```mermaid
flowchart LR
  Browser --> MVC[ASP.NET Core MVC]
  MVC -->|short-lived signed bearer token| API[ASP.NET Core Web API]
  API --> App[Application contracts and access policies]
  App --> Infra[EF Core SQL Server infrastructure]
  Infra --> SQL[(SQL Server)]
  API --> Domain[Domain rules and models]
```

The browser signs in through MVC. MVC delegates credentials to the API, stores the resulting short-lived token in a protected HttpOnly cookie, and sends the bearer token for API requests. The API reloads current account status and role from SQL Server for authenticated requests so disabled accounts and changed roles take effect on the next request. The current bearer handler validates the project's HMAC-signed JWT format; migration to the framework `JwtBearer` handler remains a security improvement to complete.

## Layer responsibilities

- **Domain:** farm, shed, batch, user and daily-operation models; input rules and poultry bird-balance calculations.
- **Application:** repository, account, access-policy and password-reset contracts.
- **Infrastructure:** SQL Server `DbContext`, SQL repositories, password hashing, reset token persistence/email delivery, and migration startup checks.
- **API:** versioned REST endpoints, token authentication, role gates, and problem responses.
- **MVC:** browser controllers, forms, view models and API client.
- **Flutter:** existing Firebase client is separate and out of current web scope.

Farm ownership and team assignments scope farm, shed, batch, and daily-operation queries. Daily records are append-only, unique per batch/date, and their closing counts are calculated from opening count plus receipts minus mortality, culling and dispatch. New historical dates are rejected after a later record exists, preserving sequential opening balances.

EF Core migration history uses a reviewed baseline migration and additive migrations. `SafeSqlMigrationRunner` adopts the prior `EnsureCreated` database only after checking baseline tables, required columns and key unique indexes, then runs pending migrations. It stops on a schema mismatch. See the migration notes in [the Phase 1 report](phase1-report.md).
