# Changelog

All notable changes to the **SmartFarms** application are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Planned
- Configure TypeORM CLI `DataSource` and migration workflow in `SmartFarms/backend`.
- Confirm functional requirements, database schema, RBAC matrix, API conventions, and Figma V5 specifications before implementing business features.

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
