# System Architecture

This document describes the verified architecture of **SmartFarms** and tracks planned architectural decisions.

---

## 1. High-Level Overview (Verified)

SmartFarms uses a separated client-server architecture inside `SmartFarms/`:

```text
+----------------------------------+         HTTP/JSON (CORS: localhost:3000)         +----------------------------------+
|  Frontend (SmartFarms/frontend)  |  --------------------------------------------->  |   Backend (SmartFarms/backend)   |
|  Next.js 16 + React 19 + TW 4    |  <---------------------------------------------  |   NestJS 12 + TypeORM 1 (CJS)    |
|  Port 3000                       |                 GET /health                      |   Port 3001                      |
+----------------------------------+                                                  +----------------+-----------------+
                                                                                                       |
                                                                                                       | pg (TCP :5432)
                                                                                                       | SELECT 1
                                                                                                       v
                                                                                      +----------------------------------+
                                                                                      |   PostgreSQL (SmartFarms_db)     |
                                                                                      +----------------------------------+
```

---

## 2. Repository Structure (Verified)

```text
BSSE-FYP-F26-041-/
├── Web ssms/                     # Legacy folder (read-only / untouched)
└── SmartFarms/                   # Active application workspace
    ├── AGENTS.md                 # Root agent rules and doc map
    ├── README.md                 # Setup and overview
    ├── CHANGELOG.md              # Release/change log
    ├── docs/                     # Centralized specifications and progress
    ├── backend/                  # NestJS API
    └── frontend/                 # Next.js web application
```

---

## 3. Backend Architecture (`SmartFarms/backend`) — Verified

- **Entry Point (`src/main.ts`)**:
  - Creates the NestJS Express application from `AppModule`.
  - Enables CORS for origin `http://localhost:3000`.
  - Listens on `PORT` from `ConfigService` (defaults to `3001`).
- **Root Module (`src/app.module.ts`)**:
  - Loads environment variables globally via `ConfigModule.forRoot({ isGlobal: true })`.
  - Configures PostgreSQL asynchronously via `TypeOrmModule.forRootAsync` (`autoLoadEntities: true`, `synchronize: false`, `dropSchema: false`, `connectTimeoutMS: 5000`).
  - Registers `AppController` and `AppService`.
- **Current Endpoints (`src/app.controller.ts`, `src/app.service.ts`)**:
  - `GET /` — Returns `"Hello World!"`.
  - `GET /health` — Executes `SELECT 1` through TypeORM `DataSource`; returns `200` when healthy or throws `ServiceUnavailableException` (`503`) on query failure.
- **Module System & Compilation**:
  - TypeScript `6.0.2` with `module: "nodenext"`, `moduleResolution: "nodenext"`, `target: "ES2023"`, `strict: true`.
  - CommonJS output (no `"type": "module"` in `package.json`), compiled to `dist/` via `nest build` using `tsconfig.build.json`.
  - Lint via `oxlint --type-aware src/ test/`.
- **Agent Guidance**: See `SmartFarms/backend/AGENTS.md` for NestJS 12 first-party package guidance.

---

## 4. Frontend Architecture (`SmartFarms/frontend`) — Verified

- **Framework & Build (`next.config.ts`)**:
  - Next.js `16.5.1` (App Router) with Turbopack, `cacheComponents: true`, `partialPrefetching: true`, and `@tailwindcss/turbopack` (`tailwindcss` `4.3.3`).
  - TypeScript strict mode with path alias `@/*` mapped to `./src/*`.
- **Application Root (`src/app/layout.tsx`, `src/app/globals.css`)**:
  - Wraps the app with `QueryProvider` (`@tanstack/react-query` `QueryClientProvider`).
  - Loads Tailwind CSS via `@import "tailwindcss";`.
- **API & Service Layer**:
  - `src/lib/api.ts`: Configures an Axios instance using `process.env.NEXT_PUBLIC_API_URL` (5s timeout), validates `baseURL` on request, and normalizes failures into `ApiError`.
  - `src/services/health.ts`: Calls `GET /health` and validates payloads with Zod (`4.6.7`).
- **Current UI (`src/app/page.tsx`)**:
  - Temporary development status screen showing Frontend, Backend, and PostgreSQL status with a manual retry button.
- **Scaffolded Directories (`.gitkeep`, not yet populated)**:
  - `src/components/layout/`, `src/components/shared/`, `src/components/ui/`
  - `src/features/`, `src/hooks/`, `src/types/`, `src/utils/`
- **Agent Guidance**: See `SmartFarms/frontend/AGENTS.md` (auto-maintained by Next.js 16) and local Next.js docs in `node_modules/next/dist/docs/`.

---

## 5. Planned & Pending Architectural Decisions

| Area | Status | Notes |
| --- | --- | --- |
| TypeORM CLI `DataSource` & migrations | Planned | Needed before creating domain entities since `synchronize: false`. |
| API versioning / global route prefix | Pending Confirmation | Decide whether business routes use `/api/v1` or root paths while preserving `GET /health`. |
| Request validation standard | Pending Confirmation | Choose between NestJS 12 `StandardSchemaValidationPipe` (Zod) or `ValidationPipe` (`class-validator`). |
| Authentication & session mechanism | Pending Confirmation | Token/cookie architecture, refresh flow, and guards (see [RBAC.md](./RBAC.md)). |
| OpenAPI / Swagger documentation | Planned | `@nestjs/swagger` candidate once domain endpoints are defined. |
| Frontend testing stack | Planned | Unit/component and browser e2e test tooling not yet selected. |
| Production deployment & hosting | Pending Confirmation | Deployment target, reverse proxy, TLS, and environment strategy. |
