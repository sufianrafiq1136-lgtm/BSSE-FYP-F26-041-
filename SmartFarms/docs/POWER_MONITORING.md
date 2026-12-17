# Power and Generator Monitoring (P4)

This module monitors main electricity availability, load-shedding outages, standby generator operating sessions, manual hour-meter comparisons, and Owner-only diesel consumption and batch costing allocation. It reuses the existing IoT telemetry ingestion pipeline, registered controller devices, persistent Python edge simulator, farm isolation (`404` cross-farm), and batch costing `diesel_ref` integration.

> **Physical Hardware & Research Scope**: Physical current-clamp integration and real partner-farm evaluation remain **Planned / Unmeasured**. All simulator outputs are explicitly labeled `"source": "simulator"`.

---

## 1. Telemetry Reuse & State Machine

- Register `main_current` (unit: `A`) and `generator_current` (unit: `A`) sensor nodes via `POST /api/v1/farms/:farmId/environment/nodes` (Owner only) against an active shed and registered controller.
- Device readings upload through the existing authenticated endpoints:
  - `GET /api/v1/telemetry/time`
  - `POST /api/v1/telemetry/readings`
  - `POST /api/v1/telemetry/bulk`
- **Hysteresis & Debounce (`power_configs`)**:
  - Main electricity defaults: `mainOnThresholdAmps = 1.0 A`, `mainOffThresholdAmps = 0.3 A`, `mainDebounceSamples = 2`.
  - Generator defaults: `generatorOnThresholdAmps = 1.5 A`, `generatorOffThresholdAmps = 0.5 A`, `generatorDebounceSamples = 2`.
  - Stale timeout default: `staleTimeoutSeconds = 300 s`.
- **Missing Telemetry Rule**: Missing readings or telemetry gaps (`> staleTimeoutSeconds`) reset pending debounce candidates and surface as `stale` or `unknown`. **Missing telemetry is never interpreted as a confirmed electricity outage**, and unmeasured gaps close open generator sessions at the last measured running timestamp so missing data never inflates runtime.
- **Estimated vs. Measured Separation**:
  - Generator session diesel liters (`durationHours × dieselRateLph`) and estimated PKR (`estimatedLiters × defaultDieselPricePkr`) are always labeled **Estimated**.
  - Manual hour-meter entries (`generator_hour_meters`) and actual fuel receipt logs (`diesel_consumption_logs`) are stored separately and compared against calculated figures without overwriting raw readings.

---

## 2. Batch Costing Integration & Allocation Methods

Diesel consumption and cost endpoints (`/api/v1/farms/:farmId/power/diesel*`) are strictly **Farm Owner only** (`@Roles(FarmRole.FARM_OWNER)` + `@RequirePermissions(Permission.FARM_FINANCIALS_READ)`). Farm Managers receive `403 Forbidden` on diesel endpoints and `null` for PKR fields on overview/session/analytics responses.

When allocating an actual `diesel_consumption_logs` entry to batch costing (`POST /api/v1/farms/:farmId/power/diesel/:id/allocate`), the Owner must select one explicit allocation method:

1. **`single_batch`**: 100% of liters and PKR cost assigned to one active or completed (unfinalized) batch.
2. **`equal_split`**: Equal split across all selected batches (exact integer-paisa / integer-milliliter distribution; final batch absorbs rounding remainder).
3. **`bird_count_weighted`**: Proportional to each selected batch's current recorded live bird count (`initial chicks − mortality − culls − birds sold`).
4. **`custom_percentage`**: Owner-entered positive percentages totaling `100%`.

Each allocated batch receives one `Diesel` expense row in `batch_finance_entries` (and an audit entry in `batch_finance_history`) linked via deterministic `diesel_ref = "diesel:<diesel_log_id>:<batch_id>"`. Both `diesel_consumption_logs.allocated_at` (row-locked `FOR UPDATE`) and `UNIQUE(farm_id, diesel_ref)` prevent duplicate financial entries (`409 Conflict`).

---

## 3. API Endpoints (`/api/v1/farms/:farmId/power`)

| Method | Path | Access | Purpose |
|---|---|---|---|
| `GET` | `/overview` | Owner, Manager | Live main supply & generator states, amps, 24h/7d/30d outages, daily/weekly/monthly/cumulative runtime, config, nodes; `financials` for Owner only |
| `GET` / `PATCH` | `/config` | Owner, Manager | Read or update thresholds, debounce counts, stale timeout, diesel L/h rate, default PKR/L price (recomputes outages/sessions atomically) |
| `GET` | `/outages` | Owner, Manager | Paginated confirmed `electricity_outages`, total outage minutes, availability % |
| `GET` | `/generator` | Owner, Manager | Generator status, runtime totals, manual hour-meter history, measured-vs-calculated runtime comparisons |
| `GET` | `/sessions` | Owner, Manager | Paginated `generator_sessions` (`estimatedCostPkr` returned to Owner only) |
| `GET` / `POST` | `/hour-meters` | Owner, Manager | List or record manual physical hour-meter readings (`requestId` idempotent) |
| `GET` / `POST` | `/diesel` | **Owner only** | List actual diesel logs + allocations + estimated-vs-actual summary, or record actual diesel receipt (`requestId` idempotent) |
| `POST` | `/diesel/:id/allocate` | **Owner only** | Allocate unallocated diesel log to 1+ batches in `batch_finance_entries` with duplicate prevention (`409`) |
| `GET` | `/analytics` | Owner, Manager | Power sensor telemetry completeness/duplicates/clock flags, daily outage & runtime series, hour-meter accuracy, and Owner-only diesel estimation error |

---

## 4. Frontend Routes

- `/power/overview` — Power Monitoring Overview + threshold/rate configuration
- `/power/outages` — Electricity Outage History
- `/power/generator` — Generator Monitoring + Manual Hour-Meter Entry & Comparison
- `/power/runtime` — Generator Runtime History
- `/power/diesel` — Diesel Consumption & Costs + Batch Costing Allocation (**Owner only**)
- `/power/analytics` — Power Reliability Analytics

Owner and Manager dashboards (`/dashboard/owner`, `/dashboard/manager`) also display the database-backed `PowerSummary` card (with PKR figures shown only to Owners).

---

## 5. Persistent Edge Simulator & Research Evaluation CLI

From `SmartFarms/edge` (with `SF_DEVICE_ID` and `SF_DEVICE_KEY` set in the process environment):

```powershell
python simulator.py power-scenario --queue power.sqlite --main-node <MAIN_NODE_UUID> --gen-node <GEN_NODE_UUID> --outage-minutes 10 --step-seconds 60
python simulator.py status --queue power.sqlite
python simulator.py sync --queue power.sqlite --url http://localhost:3001
```

Research evaluation helpers in `SmartFarms/edge/evaluate.py` (for partner-farm CSV evidence; never claims field validation on simulator data):

```powershell
python evaluate.py power-outages outages.csv --source physical
python evaluate.py runtime runtime-comparison.csv --source physical
python evaluate.py diesel diesel-comparison.csv --source physical
```
