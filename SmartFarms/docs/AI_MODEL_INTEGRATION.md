# AI Model Integration & Weather Service (C2)

This document describes the recovered AI dataset, versioned model artifact, Python HTTP inference service (`SmartFarms/ai/`), and outside weather integration.

---

## 1. Recovered Repository Dataset (`AI & datasets/S1_Dataset.csv`)

- **File**: `AI & datasets/S1_Dataset.csv` (9,708 data rows, read-only, preserved untouched).
- **Format**: Semicolon-delimited (`;`), European comma decimal separator (`,`), ~10-minute sampling intervals across `15` poultry house zones (`2014-03-27` to `2014-05-15`).
- **Columns**: `zone`, `date`, `hour`, `humidity`, `temperature`, `ammonia`, `windspeed`, `nodo`, `dma`, `height`, `hourofday(s)`, `ws`, `pma`, `hi`.
- **Previously Trained Models**: None existed in the repository prior to this milestone.
- **Known Limitations**:
  - External 2014 dataset; lacks CO₂, lacks outside weather, and does not represent Pakistani summer broiler cycles or Cobb500 batch ages.
  - Offline metrics on `S1_Dataset.csv` validate the software forecasting pipeline only and do **not** satisfy physical partner-farm validation.

---

## 2. Forecasting Pipeline & Inference Service (`SmartFarms/ai/`)

- **Shared Preprocessing (`features.py`)**: Aggregates readings into UTC hourly buckets and computes an identical 15-feature vector during training and live inference: `temp_now`, `temp_lag_1h`, `temp_lag_2h`, `temp_lag_3h`, `delta_1h`, `delta_2h`, `roll_mean_3h`, `roll_std_3h`, `roll_min_3h`, `roll_max_3h`, `humidity_now`, `ammonia_now`, `outside_temp_c`, `sin_hour`, `cos_hour`.
- **Chronological Training (`train.py`)**:
  - Strict chronological **70% train / 15% validation / 15% test** split per zone (zero data leakage).
  - Trains L2-regularized Ridge Regression models for **1h, 2h, and 3h** horizons (selecting regularization `alpha` on validation only) and exports versioned artifact `SmartFarms/ai/models/temp_forecast_v1.json`.
- **HTTP Inference Service (`service.py`, Python stdlib, default `http://127.0.0.1:8001`)**:
  - `GET /health` — Model health, version, supported horizons, and `partnerFarmValidated: false`.
  - `GET /model/metadata` — Full feature schema, chronological split counts, limitations, and historical test metrics.
  - `POST /predict` — Validates input bounds (`-40°C` to `85°C`), applies artifact standardization, and returns 1h/2h/3h predictions + persistence baseline.
- **Graceful Backend Fallback (`AiClientService`)**:
  - NestJS calls `AI_SERVICE_URL` (default `http://127.0.0.1:8001`, 2.5s timeout).
  - If unreachable or disabled, NestJS transparently falls back to the clearly labeled **`persistence_baseline`** (`model_type = 'persistence_baseline'`, `model_version = 'persistence-baseline-v1'`) and never presents baseline predictions as trained AI.

---

## 3. Outside Weather Integration (`WeatherService`)

- Configured per farm via `heat_stress_configs` (`location_name`, `latitude`, `longitude`, `weather_enabled`) and `WEATHER_API_URL` (default Open-Meteo public forecast API; no API credentials exposed).
- Observations are stored in `weather_observations` with explicit `source` (`live` | `simulated`) and staleness detection (`> 2 hours`).
- When disabled or unreachable, returns `{ available: false, source: 'unavailable', stale: true }` gracefully without disrupting risk assessment or forecasting.
