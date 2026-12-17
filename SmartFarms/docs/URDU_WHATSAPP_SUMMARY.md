# Daily Urdu WhatsApp Summary (P2)

This document describes the automated **Daily Urdu WhatsApp Summary** for Farm Owners (`SmartFarms/backend/src/alerts/urdu-summary.service.ts`).

---

## 1. Access Control

All Daily Urdu Summary endpoints and frontend routes (`/alerts/urdu-summary`, `/alerts/whatsapp-settings`) are strictly restricted to **`FARM_OWNER`**. Farm Managers receive `403 Forbidden`; other farms and Super Admin receive `404 Not Found`.

---

## 2. Summary Content (Natural Urdu, RTL)

Each daily report aggregates real PostgreSQL data for the farm and formats a natural Urdu message (`dir="rtl"`, `lang="ur"`):

- Farm name and reporting date (`Asia/Karachi` default timezone)
- Active batches and live bird population
- Daily mortality, feed consumption (kg), and water consumption (liters)
- FCR (computed only when valid sample weight and complete biomass inputs exist)
- Average shed temperature (°C) and relative humidity (% RH)
- Highest current environmental risk level (translated to Urdu)
- Unresolved priority alerts (`High` / `Critical`) count and top alert title
- Daily electricity outage duration (minutes) and generator runtime (minutes)
- Advisory recommended inspection actions in Urdu

**No Fabricated Measurements**: Any missing or unavailable metric is explicitly rendered in Urdu as `دستیاب نہیں` ("Unavailable"). If any included telemetry or alert came from a simulator source, the summary appends an explicit Urdu notice (`سمیولیٹڈ`).

---

## 3. Scheduling, Consent, Templates, and Duplicate Prevention

- **Schedule**: Configured per farm in `daily_urdu_summary_configs` (`delivery_time_local` in `HH:MM`, `timezone` defaulting to `Asia/Karachi`, `enabled`).
- **Consent & Verification**: Requires `phone_verified = true`, `consent_granted = true`, and `opted_out_at IS NULL` before sending.
- **WhatsApp Template Metadata**: Stores `whatsapp_template_name` (default `smartfarms_daily_urdu_summary_v1`) for Meta WhatsApp Business template compliance when live credentials are configured.
- **Duplicate Prevention**: A partial unique index `uq_daily_urdu_summary_scheduled ON daily_urdu_summaries(farm_id, report_date) WHERE is_test = false` guarantees at most one scheduled daily summary per farm per local date (`409 Conflict` on duplicate attempt). Authorized manual test sends (`is_test = true`) remain permitted for owner verification.

---

## 4. Provider & Research Status

- Without live WhatsApp Business API credentials (`WHATSAPP_API_URL`, `WHATSAPP_ACCESS_TOKEN`, `NOTIFICATION_ALLOW_REAL_SEND=true`), deliveries execute through the clearly labeled `mock` provider (`isMock: true`).
- Owner engagement and delivery/read receipt evaluation for P2 remain **Unmeasured** until partner-farm deployment with real WhatsApp Business credentials.
