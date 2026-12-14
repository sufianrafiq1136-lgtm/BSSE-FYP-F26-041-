# Changelog

All notable changes to the **SmartFarms** application are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- **TypeORM Migrations (`SmartFarms/backend`)**:
  - Added shared PostgreSQL configuration factory (`src/database/database.config.ts`) reused by `AppModule` and TypeORM CLI (`synchronize: false`, `dropSchema: false`, `migrationsTableName: 'typeorm_migrations'`).
  - Added TypeORM CLI `DataSource` (`src/database/data-source.ts`) loading `.env` via `dotenv` and scaffolded `src/database/migrations/`.
  - Added migration npm scripts: `typeorm`, `migration:create`, `migration:generate`, `migration:run`, `migration:show`, and `migration:revert`.
- **Backend API Standards (`SmartFarms/backend`)**:
  - Installed `class-validator` (`^0.15.1`), `class-transformer` (`^0.5.1`), and `dotenv` (`^18.0.10`).
  - Registered global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`) via `APP_PIPE` (`src/common/pipes/validation.pipe.ts`).
  - Registered global `AllExceptionsFilter` via `APP_FILTER` (`src/common/filters/all-exceptions.filter.ts`) to standardize HTTP error responses, sanitize TypeORM/PostgreSQL and unhandled errors (no SQL or stack trace leakage), and preserve the exact `GET /health` `503` contract.
- **Tests (`SmartFarms/backend`)**:
  - Added unit tests `src/database/database.config.spec.ts` and `src/common/filters/all-exceptions.filter.spec.ts`.
  - Added end-to-end validation and error-sanitization suite `test/api-standards.e2e-spec.ts`.

### Verified
- Published foundation commits `2c42508` and `3aa55cb` to `origin/main` after secret and branch-divergence audit.
- Verified backend `npm run build`, `npm run lint` (0 warnings, 0 errors), `npm test` (3 suites, 12 tests), `npm run test:e2e` (2 suites, 10 tests), `npm run migration:show`, live PostgreSQL `/health` + CORS + standardized `404` response on restarted port `3001`, frontend `npm run lint` + `npm run build`, and live browser connected/failure/recovery flows at `http://localhost:3000`.

### Planned
- Confirm functional requirements, database schema, RBAC matrix, API prefixing, and Figma V5 specifications before implementing business features.

## [0.1.0-foundation] - 2026-12-14

### Added
- **Backend (`SmartFarms/backend`)**:
  - Initialized NestJS `12.0.1` TypeScript (CommonJS) API listening on port `3001` (configurable via `PORT`).
  - Configured `@nestjs/config` (`ConfigModule.forRoot({ isGlobal: true })`) and `@nestjs/typeorm` (`TypeOrmModule.forRootAsync`) for PostgreSQL database `SmartFarms_db` with `autoLoadEntities: true`, `synchronize: false`, `dropSchema: false`, and `connectTimeoutMS: 5000`.
  - Enabled CORS for `http://localhost:3000`.
  - Implemented `GET /` and `GET /health` (executes `SELECT 1` via TypeORM `DataSource`; returns `200 {"status":"ok","database":"up"}` or `503 {"status":"error","database":"down"}`).
  - Added `.env.example` and `.gitignore` rules excluding `.env`, `node_modules/`, `dist/`, `coverage/`, and `*.tsbuildinfo`.
  - Added Jest unit test (`src/app.controller.spec.ts`) and Supertest e2e tests (`test/app.e2e-spec.ts`), plus `oxlint` type-aware linting.
- **Frontend (`SmartFarms/frontend`)**:
  - Initialized Next.js `16.5.1` (App Router, Turbopack), React `19.3.1`, TypeScript, Tailwind CSS `4.3.3`, TanStack Query `5`, Axios, Zod `4`, React Hook Form, Lucide React, and Recharts.
  - Scaffolded `src/` structure (`app/`, `components/{layout,shared,ui}/`, `features/`, `hooks/`, `lib/`, `providers/`, `services/`, `types/`, `utils/`).
  - Implemented `QueryProvider`, Axios API client (`src/lib/api.ts`), Zod-validated health service (`src/services/health.ts`), and temporary development connection status page (`src/app/page.tsx`).
  - Added `.env.example` (`NEXT_PUBLIC_API_URL=http://localhost:3001`) and `.gitignore` rules excluding `.env*` (except `.env.example`), `node_modules/`, and `.next/`.
- **Documentation (`SmartFarms/`)**:
  - Added root `AGENTS.md`, `README.md`, `CHANGELOG.md`, and centralized `docs/` suite (`REQUIREMENTS.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `RBAC.md`, `DEVELOPMENT_PLAN.md`, `PROGRESS.md`, `FIGMA.md`, `TESTING.md`).

### Verified
- Backend `npm run build`, `npm run lint` (0 warnings, 0 errors), `npm test` (1/1 passed), and `npm run test:e2e` (3/3 passed).
- Live backend `GET http://localhost:3001/health` with `Origin: http://localhost:3000` returned HTTP `200`, `{"status":"ok","database":"up"}`, and `Access-Control-Allow-Origin: http://localhost:3000`.
- Frontend `npm run lint` and `npm run build` passed.
- Git ignore verification confirmed `.env` and `.env.local` are excluded from version control.
