# Figma V5 Design Reference & Cached Visual Tokens

This document tracks the **Figma V5** reference (`https://www.figma.com/design/3bFCTZasxL3wtEeKKRq5jR/SmartFarms?node-id=8-2`) and caches verified visual identity tokens locally to minimize Figma API/browser lookups.

---

## 1. Access Status (`2026-12-15`)

- **Figma V5 URL**: `https://www.figma.com/design/3bFCTZasxL3wtEeKKRq5jR/SmartFarms?node-id=8-2` (40 editable V5 screens; V4 preserved in same file).
- **Current Blocker**: Attempting to inspect the URL via browser automation hit a Figma sign-in wall (`HTTP 403` / modal `"Sign up or log in to view 'SmartFarms'"`), and the official Figma plugin (`antigravity-plugins-partners/plugin/figma`) is not yet installed.
- **Resolution Path**: Install and authenticate the Figma plugin or grant view access in the browser session to fetch exact V5 frame specs and refine component spacing/copy 1-to-1 without re-architecting the frontend.

---

## 2. Cached SmartFarms Visual Identity Tokens (Verified from Existing Repo Assets)

Until V5 frame inspection is unlocked, all frontend screens use centralized CSS custom properties in `SmartFarms/frontend/src/app/globals.css` preserving the existing SmartFarms visual identity verified from `Web ssms/SmartPoultry-SQLServer/web/SmartPoultry.Web/wwwroot/css/site.css` and `Web ssms/App/lib/theme/app_colors.dart`:

| Token | Value | Usage |
| --- | --- | --- |
| `--sf-canvas` | `#fffdf7` | Main application canvas background |
| `--sf-paper` | `#ffffff` | Card, modal, and form panel surfaces |
| `--sf-ink` | `#30291d` | Primary body & heading text |
| `--sf-ink-deep` | `#30291b` | Dark espresso sidebar & primary button text |
| `--sf-ink-soft` | `#70695d` | Secondary labels, captions, helper text |
| `--sf-yolk` | `#e5ad00` | Primary brand CTA buttons & active indicator dots |
| `--sf-yolk-hover` | `#cb9700` | Primary CTA hover state |
| `--sf-yolk-deep` | `#8b6500` | Links, brand accents, badge foreground |
| `--sf-yolk-soft` | `#fff2c3` | Soft gold badge/icon surface & hero gradient base |
| `--sf-line` | `#efe5c6` | Card, input, and divider borders |
| Headings Font | `Georgia, "Times New Roman", serif` | Display & page titles |
| Body Font | `Inter, "Segoe UI", system-ui, sans-serif` | Controls, tables, navigation, and body copy |

---

## 3. Screen Alignment Checklist

| Screen / Component | Implementation Status | V5 Pixel Audit Status |
| --- | --- | --- |
| Login (`/login`) | Implemented with SmartFarms visual tokens + backend auth | Pending V5 frame verification once Figma access is unlocked |
| Mandatory Password Change (`/change-password`) | Implemented with SmartFarms visual tokens + backend auth | Pending V5 frame verification |
| Responsive App Shell (Sidebar, Header, Profile, Notifications, Farm/Shed selector) | Implemented | Pending V5 frame verification |
| Role Dashboards (`/dashboard/admin`, `/dashboard/owner`, `/dashboard/manager`, `/dashboard/worker`) | Implemented with strict RBAC + labeled demonstration data | Pending V5 frame verification |
| Unauthorized (`403` `/forbidden`) & Not Found (`404`) | Implemented | Pending V5 frame verification |
