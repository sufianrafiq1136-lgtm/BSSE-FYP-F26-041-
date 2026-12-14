# API Documentation

This document records verified HTTP endpoints and tracks pending API standards for **SmartFarms**.

---

## 1. Base Configuration (Verified)

| Setting | Value | Source |
| --- | --- | --- |
| Local Backend URL | `http://localhost:3001` (`PORT` env var, default `3001`) | `SmartFarms/backend/src/main.ts` |
| Allowed CORS Origin | `http://localhost:3000` | `SmartFarms/backend/src/main.ts` |
| Frontend Env Variable | `NEXT_PUBLIC_API_URL=http://localhost:3001` | `SmartFarms/frontend/.env.example` |
| Frontend Request Timeout | `5000 ms` | `SmartFarms/frontend/src/lib/api.ts` |

---

## 2. Implemented Endpoints

### `GET /health`
- **Status**: Completed & Verified (e2e tests + live check against PostgreSQL `SmartFarms_db`)
- **Controller / Service**: `AppController.getHealth()` -> `AppService.getHealth()`
- **Behavior**: Executes `SELECT 1` through TypeORM `DataSource`.
- **Success Response (`200 OK`)**:
  ```json
  {
    "status": "ok",
    "database": "up"
  }
  ```
- **Failure Response (`503 Service Unavailable`)**:
  ```json
  {
    "status": "error",
    "database": "down"
  }
  ```
- **CORS Verification**: Confirmed `Access-Control-Allow-Origin: http://localhost:3000` when requested with `Origin: http://localhost:3000`.
- **Frontend Consumer**: `SmartFarms/frontend/src/services/health.ts` (`fetchHealth`, validated with Zod).

### `GET /`
- **Status**: Implemented; verified in unit and e2e tests (default NestJS starter route; live HTTP probe not separately executed).
- **Controller / Service**: `AppController.getHello()` -> `AppService.getHello()`
- **Success Response (`200 OK`)**:
  ```text
  Hello World!
  ```

---

## 3. Global Validation & Error-Handling Conventions (Verified)

Registered globally in `SmartFarms/backend/src/app.module.ts` via `APP_PIPE` and `APP_FILTER`.

### Global Request Validation (`src/common/pipes/validation.pipe.ts`)
- Uses NestJS `ValidationPipe` with `class-validator` (`^0.15.1`) and `class-transformer` (`^0.5.1`).
- Enabled options:
  - `whitelist: true` — Strips properties not decorated on the target DTO.
  - `forbidNonWhitelisted: true` — Rejects requests containing unknown properties with HTTP `400`.
  - `transform: true` — Transforms payloads and primitive params/queries into typed DTO instances.

### Standardized HTTP Error Response (`src/common/filters/all-exceptions.filter.ts`)
All non-`/health` error responses follow a consistent JSON envelope without stack traces or internal database details:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": ["property unexpectedField should not exist"],
  "path": "/example",
  "timestamp": "2026-12-14T16:10:00.000Z"
}
```

- `details` (`string[]`) is included when `ValidationPipe` (or an `HttpException`) supplies multiple error messages and omitted otherwise.
- **`GET /health` Preservation**: `ServiceUnavailableException` thrown on `/health` preserves the exact `{ "status": "error", "database": "down" }` (`503`) contract consumed by tests and `SmartFarms/frontend/src/services/health.ts`.
- **Database & Internal Error Sanitization**:
  - TypeORM `EntityNotFoundError` -> `404 Not Found` (`"Requested resource was not found."`).
  - TypeORM `QueryFailedError`:
    - PostgreSQL `23505` (unique violation) -> `409 Conflict` (`"A conflicting record already exists."`).
    - PostgreSQL `23503` (foreign key violation) -> `400 Bad Request` (`"Invalid reference to a related resource."`).
    - PostgreSQL `22P02` (invalid input syntax) -> `400 Bad Request` (`"Invalid input syntax."`).
    - Other SQL errors / `TypeORMError` -> `500 Internal Server Error` (`"Internal server error"`).
  - Unhandled exceptions and `5xx` `HttpException`s -> generic `500` / `503` message with server-side logging only; SQL queries, constraint names, parameters, and stack traces are never sent to clients.

---

## 4. Pending API Conventions & Business Endpoints

> **Status: Pending Confirmation**
>
> No business endpoints are implemented yet. Confirm the conventions and domain specifications below before adding feature routes.

- **Route Prefix & Versioning**: Pending confirmation (e.g., `/api/v1/...` vs root paths; keep `/health` consistent with frontend checks).
- **Authentication & Authorization Headers/Cookies**: Pending confirmation (see [RBAC.md](./RBAC.md)).
- **Pagination, Sorting & Filtering**: Pending confirmation.
- **OpenAPI / Swagger**: Planned (not yet installed or configured).
- **Domain Endpoints**: Pending confirmation of business requirements and database schema.
