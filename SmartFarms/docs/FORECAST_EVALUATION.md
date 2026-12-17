# Forecast & Heat-Stress Evaluation (C2)

This document records the offline historical dataset evaluation results and the standalone evaluation CLI for C2 research targets.

> **Evidence Distinction**: All numbers below are **offline historical dataset results on `AI & datasets/S1_Dataset.csv`**. Physical partner-farm validation for C2.1–C2.4 remains **Planned / Unmeasured**.

---

## 1. Recorded Teacher Targets (Preserved Unchanged)

| ID | Metric | Required Target | Partner-Farm Status |
|---|---|---|---|
| C2.1 | Risk classification (Low / Medium / High) | Three risk levels | Planned / Unmeasured |
| C2.2 | 1-hour temperature forecast MAE | `< 1.0°C` | Planned / Unmeasured |
| C2.3 | Forecast improvement over persistence baseline | `≥ 20%` | Planned / Unmeasured |
| C2.4 | Heat-stress warning lead time / false alarms | `≥ 30 min` lead; `≤ 2` false alarms/day | Planned / Unmeasured |

---

## 2. Offline Historical Dataset Evaluation (`temp-ridge-v1` on `S1_Dataset.csv`)

Evaluated on the strictly held-out chronological final 15% test split per zone (`SmartFarms/ai/train.py`, zero leakage):

| Horizon | Validation MAE (°C) | Held-Out Test MAE (°C) | Persistence Baseline MAE (°C) | Improvement vs. Persistence |
|---|---:|---:|---:|---:|
| **1 hour** | 0.8941 | **0.7792** | 0.9725 | **+19.88%** |
| **2 hours** | 1.3617 | **1.1528** | 1.6277 | **+29.18%** |
| **3 hours** | 1.6764 | **1.3443** | 2.2365 | **+39.89%** |

*Note*: On the 2014 external dataset, 1-hour MAE (`0.7792°C`) is below `1.0°C` and 2h/3h improvements (`+29.18%`, `+39.89%`) exceed `20%`, while 1-hour improvement (`+19.88%`) is just under `20%` because `S1_Dataset.csv` lacks outside weather and ventilation signals. Retraining on partner-farm data with outside weather and active shed telemetry is required before any C2 field claim.

---

## 3. Standalone Evaluation CLI (`SmartFarms/ai/evaluate_forecast.py`)

```powershell
Set-Location SmartFarms\ai
python evaluate_forecast.py forecast predictions.csv --provenance partner_farm
python evaluate_forecast.py warnings warnings.csv --provenance partner_farm
python evaluate_forecast.py risk risk_labels.csv --provenance partner_farm
```

- `forecast`: computes MAE by horizon (1h/2h/3h), persistence baseline MAE, and improvement %.
- `warnings`: computes matched/missed breaches, mean & minimum lead time (minutes), and false alarms per day.
- `risk`: computes overall accuracy and High-risk precision/recall confusion counts.
