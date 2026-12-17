# Alerts and Escalation (C3)

This document describes the SmartFarms **Intelligent Alerts and Manager-to-Owner Escalation** module (`SmartFarms/backend/src/alerts/`).

---

## 1. Integrated Event Sources

`AlertsService.scanFarmEvents(farmId)` ingests events from existing verified modules without duplicating risk or telemetry engines:

| Source Module | Source Table / Contract | Alert Category | Default Priority |
|---|---|---|---|
| Heat-Stress & Forecasts (C2) | `risk_events` (`status = 'open'`) | `heat_stress`, `temperature_forecast` | `Critical` (High severity) / `High` (Medium severity) |
| Environmental Risk (C2) | `shed_risk_assessments` (RH >= 75%, NH3 >= 20 ppm, CO2 >= 2500 ppm) | `humidity`, `ammonia`, `co2` | `High` / `Medium` |
| Sensor Telemetry (C1) | `sensor_faults` (`resolved_at IS NULL`) | `sensor_fault` | `High` (`silent`) / `Medium` |
| Power & Generator (P4) | `electricity_outages` (`ended_at IS NULL`) | `power_outage` | `Critical` |
| Power & Generator (P4) | `generator_sessions` (`ended_at IS NULL`) | `generator_status` | `Medium` |
| Flock Production (C4) | `flock_records` + `flock_batches` (abnormal water-to-feed ratio, daily mortality >= 1%) | `water_abnormal`, `mortality_abnormal` | `Critical` (>= 2% mortality) / `High` |
| Future Camera Module (C5) | `POST /api/v1/farms/:farmId/alerts/camera-event` (`c5-camera-alert-v1`) | `camera_alert` | `Medium` / `High` / `Critical` (`requiresManualConfirmation: true`) |

A background timer (`setInterval(..., 30_000).unref()`, disabled when `NODE_ENV === 'test'`) scans active farms, processes due escalations, and dispatches pending notifications even when no user has the dashboard open.

---

## 2. Alert Lifecycle, Grouping, and Cooldown

- **States**: `Open` → `Acknowledged` → `Resolved`.
- **Grouping & Deduplication**: Repeated events sharing `(farm_id, dedup_key)` within `grouping_window_minutes` (default `60`) for active alerts or `cooldown_minutes` (default `30`) after resolution increment `occurrence_count` and update `last_occurred_at`.
- **Preserved History**: Every raw event is appended to `alert_events` (`source_module`, `source_ref`, `occurred_at`, `summary`, `payload`) even when grouped, and every lifecycle transition is recorded in `alert_actions`.

---

## 3. Manager-to-Owner Escalation

1. When a new alert is created, SmartFarms looks up active `FARM_MANAGER` memberships for the farm first.
2. If an eligible Manager is assigned, the alert is assigned to the Manager and `escalation_due_at` is persisted in PostgreSQL based on `alert_policies` (defaults: `Critical` = 10 min, `High` = 20 min, `Medium` = optional, `Low` = disabled).
3. If no eligible Manager is assigned and `auto_escalate_if_no_manager` is enabled, the Farm Owner is notified directly.
4. `processEscalations()` checks `status = 'Open' AND escalated_at IS NULL AND escalation_cancelled_at IS NULL AND escalation_due_at <= now()`. Because timers are persisted in PostgreSQL, pending escalations survive backend restarts.
5. Acknowledging or resolving an alert immediately sets `escalation_cancelled_at = now()`, preventing unnecessary escalation spam.

---

## 4. Security and Access Control

- `FARM_OWNER` and `FARM_MANAGER` can view, scan, acknowledge, and resolve alerts for their authorized farms.
- Only `FARM_OWNER` can update farm-level `alert_policies` (`PATCH /api/v1/farms/:farmId/alerts/policy`) and inspect `notification_audit_logs`.
- Cross-farm requests return `404`. `SUPER_ADMIN` does not have unrestricted access to private farm alert content (`404`). `FARM_WORKER` remains restricted to verified on-site controller lighting controls.

---

## 5. Research Evaluation Boundary

The evaluation script [`SmartFarms/edge/evaluate_alerts.py`](../edge/evaluate_alerts.py) computes generation-to-delivery latency (P50 / P95 vs `< 60s`), recovery-to-delivery latency, duplicate reduction percentage, escalation success rate, delivery failure rate, and logged farm actions. Software tests use `provenance: "mock_provider"` (`partnerFarmValidated: false`). Partner-farm field metrics remain **Unmeasured** until pilot trials are conducted.
