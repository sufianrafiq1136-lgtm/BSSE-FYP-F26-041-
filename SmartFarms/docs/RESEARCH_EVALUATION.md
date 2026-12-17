# Research evaluation

These criteria were recovered from previously shared teacher requirements and the FarmCare development plan and report. The original standalone teacher-issued rubric has not been independently retrieved. Refer any discrepancy to the supervisor for confirmation.

All targets are planned. Real farm measurements and the field evidence specified below are required before recording an achieved result. Synthetic data, simulations, unit tests and demonstrations provide software verification only.

## Quantitative targets

| Evaluation metric | Required target | Evaluation status |
|---|---|---|
| Sensor data completeness | ≥98% | Planned |
| Data loss during induced outages up to 12 hours | Zero readings lost | Planned |
| Temperature sensor accuracy | ±0.5°C | Planned |
| Relative humidity sensor accuracy | ±3% RH | Planned |
| Ammonia sensor accuracy | Report measured error and drift | Planned |
| Sensor fault detection recall | ≥90% | Planned |
| One-hour temperature forecast MAE | <1.0°C | Planned |
| Forecast improvement over persistence baseline | ≥20% | Planned |
| Heat-stress early warning lead time | ≥30 minutes before threshold breach | Planned |
| False heat-stress alarms | ≤2 per day | Planned |
| Alert delivery latency (95th percentile) | <60 seconds once network is available | Planned |
| Possible dead-bird detection recall | ≥80% | Planned |
| Possible dead-bird detection precision | ≥70% | Planned |
| Mortality and feed records versus paper register | 100% match | Planned |
| System Usability Scale (SUS) | ≥70 | Planned |
| Daily flock record entry time | <3 minutes per day | Planned |

## Evaluation protocol

- **C1.1**. Monitor temperature, humidity, ammonia and CO₂ with synchronized timestamps. Compare unique readings with expected sampling slots. Required evidence includes timestamped logs and completeness calculation.
- **C1.2**. Buffer readings offline, forward on reconnection and prevent duplicates. Reconcile unique source IDs and timestamps before and after controlled outages, including duplicate replays. Required evidence includes buffer logs and reconciled reading ledger.
- **C1.3**. Calibrate temperature readings. Compare paired readings against the reference. Required evidence includes calibration records and paired errors.
- **C1.4**. Calibrate relative humidity readings. Compare paired readings against the reference. Required evidence includes calibration records and paired errors.
- **C1.5**. Characterize ammonia accuracy and drift. Compare paired readings across the field period. Required evidence includes dated calibration and drift report.
- **C1.6**. Detect stuck sensors, impossible jumps, drift and silent nodes. Match detections to labelled faults by type. Required evidence includes labels, detection logs and confusion counts.
- **C2.1**. Classify Low, Medium and High risk using THI and age-specific broiler temperature targets. Review risk decisions against measured conditions and age targets. Required evidence includes target definitions and timestamped risk decisions.
- **C2.2**. Forecast temperature for the next 1–3 hours. Compare held-out observations to forecasts at matching timestamps. Required evidence includes forecasts, observations, evaluation split and mae.
- **C2.3**. Benchmark forecasts against persistence. Compare forecast errors on identical timestamps. Required evidence includes paired model and baseline error report.
- **C2.4**. Warn before heat-stress threshold breaches and apply hysteresis. Match warnings to observed breaches and count unmatched alarms by day. Required evidence includes event timeline and daily false alarm counts.
- **C3.1**. Send priority SMS and WhatsApp alerts; preserve pending deliveries and history across restarts. Measure from network availability to delivery and exercise restart recovery. Required evidence includes receipt times, availability log, durable history and p95 report.
- **C3.2**. Group repeated alerts, track Open, Acknowledged and Resolved states and escalate from manager to owner after a configurable acknowledgement period. Check timed escalation, acknowledgements and grouped repeats, then match alerts to actions. Required evidence includes alert history, action records and manager interviews.
- **C4.1**. Record mortality, culls, feed, water and sample bird weights; allow offline Urdu entry on authorized smartphones. Reconcile matched register dates, time daily entry, administer SUS and verify offline sync. Required evidence includes paper comparison, timings, sync records and sus responses.
- **C4.2**. Calculate mortality percentage, FCR, EPEF, actual versus standard growth, water-to-feed ratio and abnormal water flags. Recalculate from source records and compare results and flagged days. Required evidence includes calculation worksheets, growth curves and flag review.
- **C5.1**. Fine-tune on partner footage from one fixed camera covering one defined shed zone. Audit labels, frame counts, day partitions and fine-tuning run. Required evidence includes dataset manifest, split and training record.
- **C5.2**. Produce bird distribution heatmaps and activity index. Evaluate held-out days and align activity with environmental conditions. Required evidence includes annotated heatmaps, activity series and evaluation report.
- **C5.3**. Flag possible dead birds after configurable immobility duration. Compare possible flags with manual inspection outcomes. Required evidence includes inspection log, matched flags and confusion counts.
- **P1**. Multi-farm and multi-shed dashboard with risk and FCR comparisons. Compare dashboard values to farm and shed source records. Required evidence includes scoped views and paired field records.
- **P2**. Send the Farm Owner a daily Urdu WhatsApp summary. Track deliveries and owner interactions and interview the owner. Required evidence includes delivery history and engagement feedback.
- **P3**. Compare chicks, feed, medicine and diesel costs against sales revenue. Recalculate totals from partner records. Required evidence includes batch worksheet, receipts and sales ledger.
- **P4**. Monitor main electricity and generator operation, load-shedding duration and diesel costs. Compare measured run times with meter deltas and reconcile diesel costs. Required evidence includes timestamped outage log, hour-meter readings and diesel receipts.

## Pilot scope

Environment-controlled broiler sheds only. Use one partner poultry farm and one to two instrumented sheds. Broiler cycles last approximately 35–42 days. Run one late-FYP-I shake-down cycle and two to three FYP-II pilot cycles during February–June, including hot-weather coverage. Obtain a signed partner farm owner letter before approval. Conduct mid-pilot and end-pilot manager interviews. Document alerts that resulted in real farm actions.

## Optional research extensions

Only after the compulsory requirements are addressed, consider closed-loop fan/heater automation on an experimental bench testbed with watchdog and fail-safe mechanisms, camera-based bird weight estimation validated against physical weighing, and audio-based cough detection using appropriately labelled farm recordings.

[Requirements traceability matrix](./REQUIREMENTS_TRACEABILITY.md)

## Daily flock pilot collection

The [daily comparison and SUS worksheets](./FLOCK_PRODUCTION.md#partner-farm-evidence-collection) record paper agreement, entry duration and participant responses. Software availability is verified. Actual agreement, timing and SUS remain unmeasured.

## P3 batch reconciliation

Use the [batch costing formulas](./BATCH_COSTING.md#formulas) to independently compare the four receipt totals and sale proceeds with the owner's final batch result. Keep weights, sale quantities, corrections and source documents with the private pilot evidence. P3 field results remain unmeasured.

## C1 evidence preparation

The [sensor reliability protocol](./SENSOR_RELIABILITY.md) defines controlled outage, reference calibration and independent fault-labelling procedures. Monitoring calculates reporting-slot completeness, missing counts, replay counts and P95 synchronization delay. The edge evaluation CLI calculates calibration error and labelled-case precision/recall. Every physical target remains planned and unmeasured. Simulator verification does not establish hardware integration or research acceptance.

## P4 power and generator evidence preparation

[Power and generator monitoring](./POWER_MONITORING.md) tracks confirmed load-shedding outages, generator runtime sessions, manual hour-meter deltas, and Owner-only diesel logs linked to batch costing. `SmartFarms/edge/evaluate.py` provides `power-outages`, `runtime`, and `diesel` CSV evaluation modes for partner-farm evidence without adding new teacher-mandated numeric thresholds. Physical current clamps, hour-meter comparisons, and receipt reconciliation remain planned and unmeasured.

## C2 heat-stress and forecasting evidence preparation

[Forecast evaluation](./FORECAST_EVALUATION.md) records the offline chronological benchmark of `temp-ridge-v1` on `AI & datasets/S1_Dataset.csv` (`1h MAE 0.7792°C`, `+19.88%` vs persistence; `2h +29.18%`; `3h +39.89%`) and provides `SmartFarms/ai/evaluate_forecast.py` (`forecast`, `warnings`, `risk`) for partner-farm evidence. All four C2 quantitative targets remain `Planned` / `Unmeasured` until real partner-farm data is collected.
