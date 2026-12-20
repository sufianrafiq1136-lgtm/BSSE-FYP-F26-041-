# Figma V5 Design Reference & Local Cache

Cached directly from Figma file `3bFCTZasxL3wtEeKKRq5jR` (`https://www.figma.com/design/3bFCTZasxL3wtEeKKRq5jR/SmartFarms?node-id=8-2`) on **2026-12-15**. Reuse this local cache instead of re-fetching identical screens.

> **Source of Truth Rule**: Use Figma V5 for visual identity and layout structure, while treating [REQUIREMENTS.md](./REQUIREMENTS.md) and [RBAC.md](./RBAC.md) as the source of truth for permissions, security, and scope (for example, omit legacy public registration links and out-of-scope modules like procurement, ledgers, payments, AI disease classification, and production closed-loop automation).

---

## 1. Extracted Figma V5 Visual Tokens (`node-id=8:2`, `8:3867`, `9:2`, `8:2181`)

| Token | Hex / Value | Usage |
| --- | --- | --- |
| `--sf-canvas` | `#F3F6F3` | Main page canvas background |
| `--sf-surface` | `#FFFFFF` | Floating sidebar (`18px` radius), workspace cards (`11px–16px` radius), auth cards |
| `--sf-primary` | `#24684D` | Primary CTA buttons (`Sign in`, `Update password`, `Priority alerts`, `8px` radius) |
| `--sf-primary-hover` | `#1C533D` | Primary CTA hover state |
| `--sf-ink-strong` | `#173D30` | Brand lockup, headings, summary KPIs, workspace eyebrows |
| `--sf-ink` | `#34483E` | Primary body text and sidebar links |
| `--sf-ink-muted` | `#657A70` | Breadcrumb eyebrows (`OWNER / OVERVIEW`), subtitles, card captions |
| `--sf-sage-soft` | `#DDEBDD` | Summary hero banner (`16px` radius), brand icon tile (`7px` radius) |
| `--sf-nav-active` | `#E5F2E8` | Active sidebar navigation pill (`7px–8px` radius) |
| `--sf-input-bg` | `#F1F4F1` | Soft-tinted form inputs inside white auth cards |
| `--sf-border` | `#E2EBE3` | Subtle card, input, and divider borders |
| Pastel Icon Tiles | `#E0F2DC` (mint), `#E0E7FF` (indigo), `#FCE7F3` (rose), `#D1FAE5` (emerald), `#FEF3C7` (amber), `#E0F2FE` (sky), `#F3E8FF` (purple) | `28x28` sidebar tiles & `42x42` dashboard card tiles |
| Typography | `Inter` (Bold `20px` brand, Bold `10px` eyebrow, Regular/Bold `12–14px` UI) | Clean geometric sans-serif across all screens |

---

## 2. Cached Figma V5 Screen Catalog (40 Editable Screens)

| Node ID | V5 Screen Name | Size | Status |
| --- | --- | --- | --- |
| `8:2` | `V5 / Owner/Overview` | 1280×600 | Inspected & aligned (`/dashboard/owner`) |
| `8:170` | `V5 / Owner/Farms & sheds` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:334` | `V5 / Owner/Active batches` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:498` | `V5 / Owner/Batch history` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:633` | `V5 / Owner/Daily feed consumption` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:773` | `V5 / Owner/Feed and water records` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:908` | `V5 / Owner/Batch sales summary` | 1280×600 | Implemented in `/costing/sales` and `/costing/sale` |
| `8:1053` | `V5 / Owner/Batch costing` | 1280×600 | Implemented in `/costing/overview`, `/costing/expenses`, `/costing/expense` and `/costing/profitability` |
| `8:1195` | `V5 / Owner/Team & roles` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:1332` | `V5 / Owner/Environmental settings` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:1463` | `V5 / Admin/Overview` | 1280×600 | Aligned with V5 shell (`/dashboard/admin`) |
| `8:1544` | `V5 / Admin/Users & farms` | 1280×600 | Cached ID (farm and owner registration implemented) |
| `8:1626` | `V5 / Admin/Registered devices` | 1280×600 | Cached ID (platform CRUD pending) |
| `8:1701` | `V5 / Admin/Audit logs` | 1280×600 | Cached ID (planned) |
| `8:1776` | `V5 / Manager/Overview` | 1280×600 | Aligned with V5 shell (`/dashboard/manager`) |
| `8:1883` | `V5 / Manager/Batch operations` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:1999` | `V5 / Manager/Feed and water records` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:2086` | `V5 / Manager/Tasks & team` | 1280×600 | Cached ID (domain CRUD pending) |
| `8:2181` | `V5 / Worker/Controller overview` | 1280×600 | Inspected & aligned (`/dashboard/worker`, RBAC-filtered) |
| `8:2279` | `V5 / IoT/Device overview` | 1280×600 | Cached ID (hardware integration track) |
| `8:2450` | `V5 / IoT/Ventilation monitoring` | 1280×600 | Cached ID (hardware integration track) |
| `8:2616` | `V5 / IoT/Heating monitoring` | 1280×600 | Cached ID (hardware integration track) |
| `8:2775` | `V5 / IoT/Sensors` | 1280×600 | Cached ID (hardware integration track) |
| `8:2928` | `V5 / IoT/Cameras` | 1280×600 | Cached ID (hardware integration track) |
| `8:3088` | `V5 / IoT/Water & ventilation` | 1280×600 | Cached ID (hardware integration track) |
| `8:3254` | `V5 / IoT/Device errors` | 1280×600 | Cached ID (hardware integration track) |
| `8:3407` | `V5 / IoT/Equipment history` | 1280×600 | Cached ID (hardware integration track) |
| `8:3526` | `V5 / IoT/Bird activity monitoring` | 1280×600 | Cached ID (hardware integration track) |
| `8:3638` | `V5 / IoT/Possible dead-bird alert` | 1280×600 | Cached ID (hardware integration track) |
| `8:3748` | `V5 / IoT/Priority alerts` | 1280×600 | Cached ID (planned) |
| `8:3867` | `V5 / Account/Sign in` | 1280×600 | Inspected & aligned (`/login`; public Register omitted per RBAC) |
| `9:2` | `V5 / Account/Change password` | 1280×600 | Inspected & aligned (`/change-password`) |
| `9:13` | `V5 / Account/Controller sign in` | 1280×600 | Cached ID (on-site controller UI track) |
| `9:24` | `V5 / Worker/Lighting controls` | 1280×600 | Cached ID (preview included in `/dashboard/worker`; relay hardware pending) |
| `9:37` | `V5 / Manager/Daily flock records` | 1280×600 | Cached ID (domain CRUD pending) |
| `9:54` | `V5 / IoT/Heat-stress forecast` | 1280×600 | Cached ID (hardware integration track) |
| `9:67` | `V5 / IoT/Power and generator log` | 1280×600 | Cached ID (hardware integration track) |
| `9:78` | `V5 / IoT/Sensor reliability` | 1280×600 | Cached ID (hardware integration track) |
| `9:91` | `V5 / IoT/Alert escalation` | 1280×600 | Cached ID (planned) |
| `9:104` | `V5 / Owner/Batch performance` | 1280×600 | Cached ID (domain CRUD pending) |

## Management screens

The administration overview and directories use the cached V5 overview and Users & farms references. Owner and manager pages use the shared responsive shell, sage summary banner, white tables, Inter typography and primary green form actions. The catalog above records the original frame inventory.

## Flock production screens

The production routes apply the cached active batch, batch history, daily feed, manager operations, daily flock record and performance references to the existing responsive management shell. The mobile record form supports Urdu RTL.

## Environmental monitoring screens

The eight /environment routes apply cached V5 Device overview (8:2279), Sensors (8:2775), Device errors (8:3254), Equipment history (8:3407) and Sensor reliability (9:78) references to the shared responsive shell. They use the cached Inter, canvas, card, heading, primary action, summary banner and active navigation tokens. No new Figma API calls were needed. Monitoring pages display stored readings and label simulator sources.


## Overview redesign & management card views (`2026-12-20`)

The redesigned Owner and Manager Overview (`/dashboard/owner`, `/dashboard/manager`), grouped sidebar (`Overview`, `Farm Operations`, `Management`, `General`), header Global Search, and card-based Farms (`/dashboard/{owner,manager}/farms`), Sheds, Team Management, Devices & Controllers, and Super Admin directories preserve all cached Figma V5 tokens (`#F3F6F3`, `#FFFFFF`, `#173D30`, `#24684D`, `#DDEBDD`, `#E5F2E8`, pastel icon tiles, `Inter` typography) with zero new Figma API calls.
