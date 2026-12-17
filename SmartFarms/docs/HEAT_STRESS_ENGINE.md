# Heat-Stress Risk Engine & Advisory Ventilation (C2)

This document specifies the poultry-specific environmental risk assessment engine implemented in `SmartFarms/backend/src/heat-stress/risk-engine.ts`.

---

## 1. Poultry-Specific Formulas

### Broiler Temperature-Humidity Index (Tao & Xin, 2003)
SmartFarms uses the broiler-specific THI formula rather than human heat-index equations:

$$\text{THI}_{\text{broiler}} = 0.85 \cdot T_{\text{db}} + 0.15 \cdot T_{\text{wb}}$$

where $T_{\text{db}}$ is dry-bulb shed temperature (°C) and $T_{\text{wb}}$ is wet-bulb temperature (°C) computed from $T_{\text{db}}$ and relative humidity $RH$ (%) via the Stull (2011) psychrometric approximation.

### Age-Specific & Breed-Specific Broiler Target Ranges (Cobb500 / Ross308 Guides)
| Broiler Age (days) | Target Temp Min (°C) | Target Temp Max (°C) | Target RH (%) |
|---|---:|---:|---|
| 0–3 | 32.0 | 34.0 | 50–70 |
| 4–7 | 30.0 | 32.0 | 50–70 |
| 8–14 | 27.0 | 30.0 | 50–70 |
| 15–21 | 24.0 | 27.0 | 50–70 |
| 22–28 | 21.0 | 24.0 | 50–70 |
| 29+ (Finisher) | 19.0 | 22.0 | 50–70 |
| Unknown age | 20.0 | 23.0 | 50–70 |

---

## 2. Classification, Hysteresis & Data Quality

- **Risk Levels**: `Low`, `Medium`, `High`, or `Unknown`.
- **Reliable Telemetry Rule**: If the shed temperature sensor is missing, stale (`age > staleTimeoutSeconds`, default `600 s`), or has an open confirmed fault, the risk level is strictly **`Unknown`** and no fabricated forecast is generated.
- **Default Configurable Thresholds (`heat_stress_configs`)**:
  - Medium temperature excess: `+2.0°C` above age-specific max; High excess: `+4.0°C`.
  - Broiler THI (applied past brooding, age > 14 days or unknown): Medium `>= 26.0`, High `>= 29.0`.
  - Hysteresis band: `0.5°C` / `0.5 THI` — once in `High` or `Medium`, risk does not downgrade until conditions drop below threshold minus hysteresis, preventing oscillation.
  - Ammonia: Medium `>= 15 ppm`, High `>= 25 ppm`; CO₂: Medium `>= 2500 ppm`, High `>= 3000 ppm`; High humidity: `> 75% RH`.
- **Advisory Ventilation Recommendations**:
  - Generates explainable inspection recommendations for heat stress, minimum ventilation / cold stress, excess humidity, ammonia, CO₂, and stale sensors.
  - All recommendations are strictly **advisory (`advisoryOnly: true`)**. Production-farm closed-loop fan/heater/cooling-pad actuation remains disabled.
- **Deduplicated Risk Events (`risk_events`)**:
  - Escalated risk assessments (`Medium`/`High`) and predicted forecast breaches write deduplicated events (`UNIQUE(dedup_key)`) ready for the upcoming C3 Alert & Escalation milestone.
