# Figma V5 Design Reference

This document tracks the official **Figma V5** design specifications for **SmartFarms**.

> **Strict Rule**: Do not invent, approximate, or assume Figma V5 screens, layouts, color tokens, typography, or component hierarchies. Wait for verified Figma V5 links, exports, or specifications from the project owner before building business UI.

---

## 1. Current Frontend UI State (Verified)

- Only a temporary development connection status page exists at `SmartFarms/frontend/src/app/page.tsx`.
- It displays local Frontend, Backend, and PostgreSQL connection status via `GET /health` with a retry button.
- It is a diagnostic scaffold, **not** a Figma V5 production screen.
- UI component directories (`src/components/layout/`, `src/components/shared/`, `src/components/ui/`) are currently empty placeholders (`.gitkeep`).

---

## 2. Pending Figma V5 Specifications

| Section | Status | Notes |
| --- | --- | --- |
| Figma V5 File URL / Node References | Pending Confirmation | Awaiting official Figma V5 link(s) or exported references. |
| Design Tokens (Colors, Typography, Spacing, Radii) | Pending Confirmation | To be mapped into Tailwind CSS 4 theme configuration once provided. |
| Global Layout Shell (Sidebar, Topbar, Navigation) | Pending Confirmation | Awaiting approved desktop/mobile navigation specification. |
| Screen Inventory & User Flows | Pending Confirmation | List of screens per feature module and role. |
| Shared UI Components & States | Pending Confirmation | Buttons, inputs, tables, cards, modals, empty/loading/error states. |
| Responsive Breakpoints & Accessibility Targets | Pending Confirmation | Target viewport widths and contrast/keyboard requirements. |
