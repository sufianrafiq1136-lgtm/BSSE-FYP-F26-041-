# Development Plan

This document outlines the phased roadmap for **SmartFarms**, separating completed foundation work from planned engineering tasks and specification-blocked business phases.

---

## Phase 0 — Backend & Database Foundation (`Completed`)
- [x] Initialize NestJS 12 TypeScript (CommonJS) backend in `SmartFarms/backend`.
- [x] Configure PostgreSQL (`SmartFarms_db`) via `@nestjs/typeorm` and `@nestjs/config` with `synchronize: false` and `dropSchema: false`.
- [x] Configure CORS for `http://localhost:3000` and listen on port `3001`.
- [x] Implement `GET /health` executing `SELECT 1` against PostgreSQL.
- [x] Configure `.env.example`, `.gitignore`, `oxlint`, Jest unit tests, and Supertest e2e tests.
- [x] Independently verify build, lint, unit/e2e tests, and live `/health` + CORS response.

## Phase 1 — Frontend Initialization (`Completed` — Browser Runtime Check `Unverified`)
- [x] Initialize Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4, TanStack Query, Axios, Zod, React Hook Form, Lucide React, and Recharts in `SmartFarms/frontend`.
- [x] Scaffold modular `src/` folder structure (`components/`, `features/`, `hooks/`, `lib/`, `providers/`, `services/`, `types/`, `utils/`).
- [x] Implement Axios API client (`src/lib/api.ts`), Zod health check service (`src/services/health.ts`), and temporary development connection status page (`src/app/page.tsx`).
- [x] Independently verify `npm run lint` and `npm run build`.
- [ ] **Unverified**: Interactive browser check of `http://localhost:3000` communicating live with `http://localhost:3001/health`.

## Phase 2 — Centralized Documentation & Foundation Checkpoint (`Completed`)
- [x] Create root `SmartFarms/AGENTS.md`, `SmartFarms/README.md`, `SmartFarms/CHANGELOG.md`, and `SmartFarms/docs/*.md`.
- [x] Require future coding agents to consult and synchronize documentation with code changes.
- [x] Create clean foundation commit on `main` (local only; push awaits user approval).

## Phase 3 — Core Engineering Infrastructure (`Planned`)
- [ ] Configure TypeORM CLI `DataSource` and migration workflow (`migration:generate`, `migration:run`, `migration:revert`) in `SmartFarms/backend`.
- [ ] Confirm and implement backend request validation standard, error response contract, and API prefix/versioning convention.
- [ ] Verify live browser connectivity between `http://localhost:3000` and `http://localhost:3001/health`.
- [ ] Configure frontend automated testing tooling (unit/component and/or e2e) once selected.

## Phase 4 — Requirements, Schema, RBAC & Design Confirmation (`Pending Confirmation`)
- [ ] Confirm official functional requirements in [REQUIREMENTS.md](./REQUIREMENTS.md).
- [ ] Confirm PostgreSQL ERD / entity definitions in [DATABASE.md](./DATABASE.md).
- [ ] Confirm authentication and role permission matrix in [RBAC.md](./RBAC.md).
- [ ] Confirm Figma V5 links, tokens, layouts, and screen inventory in [FIGMA.md](./FIGMA.md).

## Phase 5+ — Business Feature Modules (`Pending Confirmation`)
- Feature breakdown, milestones, and sprint sequencing will be populated here only after Phase 4 specifications are confirmed by the project owner.
