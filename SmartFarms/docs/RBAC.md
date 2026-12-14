# Role-Based Access Control (RBAC)

This document defines authentication, roles, and permission rules for **SmartFarms**.

---

## 1. Current Implementation Status

- **Authentication**: Not implemented (**Pending Confirmation**).
- **Authorization / RBAC**: Not implemented (**Pending Confirmation**).
- **Current Public Endpoints**: `GET /` and `GET /health` are unauthenticated diagnostic/starter routes.

> **Strict Rule**: Do not invent role names, permission matrices, or authentication mechanisms until the project owner confirms the official RBAC specification.

---

## 2. Pending Specifications

### 2.1 Roles
- **Pending Confirmation**: Exact list of user roles and role hierarchy.

### 2.2 Authentication Strategy
- **Pending Confirmation**:
  - Credential/identity flow (e.g., email/username + password, password hashing algorithm)
  - Session/token transport (e.g., HttpOnly cookies vs Bearer JWTs, access/refresh token TTLs)
  - NestJS implementation approach (e.g., `@nestjs/authentication` / `@nestjs/authorization` or custom guards)

### 2.3 Permission Matrix
- **Pending Confirmation**: Create/Read/Update/Delete and workflow-action permissions per role and resource.

### 2.4 Frontend Route Protection
- **Pending Confirmation**: Public vs authenticated routes, role-based navigation visibility, and unauthorized redirect behavior.
