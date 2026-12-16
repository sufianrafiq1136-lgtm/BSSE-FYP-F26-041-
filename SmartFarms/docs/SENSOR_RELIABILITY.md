# Sensor reliability and evaluation

All physical research targets remain planned. Simulator output, unit tests, PostgreSQL tests and browser screenshots verify software behavior only. No real instrument calibration, four-week farm collection or physical outage trial was performed in this milestone.

## Recorded teacher targets

| Measure | Target |
|---|---|
| Sensor data completeness | ≥98% |
| Readings lost in induced outages up to 12 hours | Zero |
| Temperature accuracy | ±0.5°C |
| Relative humidity accuracy | ±3% RH |
| Ammonia error and drift | Report measured error and drift |
| Sensor fault detection recall | ≥90% |
| Completeness observation period | At least four weeks of real sensor data |

Preserve all other targets in [Research evaluation](./RESEARCH_EVALUATION.md). These criteria were recovered from previously shared teacher requirements and the FarmCare plan and report. The original standalone teacher rubric has not been independently retrieved.

## Detection rules and limits

Each node stores a configurable policy. The policy used at ingestion is retained with each reading. Defaults are engineering starting points for software verification and need review against the selected instrument and shed conditions.

| Type | Plausible range | Maximum change per minute | Neighbor difference |
|---|---|---|---|
| Temperature | −40 to 85°C | 10°C | 3°C |
| Humidity | 0 to 100% RH | 30 percentage points | 10 percentage points |
| Ammonia | 0 to 1,000 ppm | 100 ppm | 20 ppm |
| CO₂ | 0 to 50,000 ppm | 5,000 ppm | 500 ppm |

The default stuck rule requires 10 consecutive samples within 0.001 native units. A jump compares a sample with the preceding event-time sample and scales the difference by elapsed minutes. Drift compares against the median of at least two other enabled sensors of the same type, source, farm and shed, sampled within one reporting interval. This is a suspected spatial disagreement. It does not prove calibration drift. Placement gradients, shared faults, sparse neighbors and sensor quantization can affect these checks.

The default silent limit is three reporting intervals. A persistent check runs every 30 seconds and on current-condition reads. Reconnection records gaps that occurred while the server was stopped. Gap start is the missed-report threshold, so short connection losses below that threshold are not classified as outages. Communication recovery closes the outage and silent observation. Historical buffered readings do not become fresh measurements simply because the controller has reconnected.

The default request clock discrepancy limit is 120 seconds. It compares server receipt with device sentAt. Network transit contributes to the estimate. Old buffered sample timestamps cannot be independently verified without a device clock audit.

Automatic flags are suspected anomalies. Authorized inspection can confirm or dismiss them and resolve them with notes. Reviews remain in history. Faulty status requires an open confirmed fault. Offline status takes precedence when communication is missing. Earlier observations remain available after resolution. Late data rechecks the inserted observations and up to 100 successors per insertion, enough for the allowed 100-sample stuck window. Late arrival of neighbor data does not retroactively recompute every cross-node drift decision.

## Completeness and synchronization

For each enabled schedule segment, expected sample starts occur at segment start plus integer multiples of the configured interval. Count starts within the requested half-open range. A reading occupies the slot obtained by flooring elapsed seconds from segment start divided by interval seconds. Count each slot once. Readings flagged for request clock discrepancies are excluded from occupied slots. Disabled schedule segments are excluded. A late reading can fill an earlier slot. Multiple unique observations in one slot do not raise completeness above 100%.

Missing equals expected minus occupied slots, bounded below by zero. Completeness equals 100 times occupied slots divided by expected, with null for no expected slots. Reporting interval changes retain segment boundaries. Installation timestamps must represent the intended monitoring start. Pause monitoring explicitly during excluded maintenance.

Duplicate count is the lifetime number of identical replayed records acknowledged by the server. It counts retry attempts, rather than extra database rows. Changed payload conflicts are rejected. P95 synchronization delay is the 95th percentile of nonnegative receipt-minus-measurement seconds over the selected observations. Inspect clock discrepancy counts before interpreting this delay because measurement clocks may be inaccurate.

## Controlled outage protocol

1. Record instrument identity, source, firmware version, sampling interval, durable storage capacity, clock source and initial sequence.
2. Reconcile a connected baseline against a separately retained source ledger.
3. Disconnect the gateway network for planned periods up to 12 hours while collection continues. Record actual start/end times. Do not infer elapsed outage duration from accelerated synthetic samples.
4. Restart the edge process during one outage and restart the server during another. Confirm pending IDs and sequence continuity remain on disk.
5. Restore connectivity. Exercise lost acknowledgements and repeated uploads. Record retry times, server acknowledgements and queue counts.
6. After draining, compare every source UUID, sequence, timestamp and value against PostgreSQL. Report missing IDs, changed values, duplicate submissions and extra stored rows. Retain logs and completeness exports.
7. Repeat with physical instruments for research acceptance. The software test with 720 queued synthetic entries is not a measured 12-hour physical trial.

## Calibration protocol

Use an appropriate reference instrument with a dated calibration certificate and recorded uncertainty. Collect paired instrument and reference values across the operating range. Record time, unit, sensor identity, placement, environmental conditions and reference identifier. Repeat pairs through the pilot period to characterize error and drift. Do not overwrite original readings or treat a configured threshold as measured accuracy.

Export chronological pairs into a CSV with sensor_value and reference_value columns. Keep timestamps, sensor identity and source in the evidence manifest. Run the evaluation tool separately per instrument and unit.

```powershell
python evaluate.py calibration pairs.csv --source physical
```

The report includes bias, mean absolute error, maximum absolute error and last-minus-first error. Review temperature and RH maximum errors against their respective targets and instrument uncertainty. Report ammonia error and change over the dated period. A simple endpoint difference is not a fitted drift rate.

## Fault precision and recall

Create an independent labelled evaluation set with one row per defined fault opportunity, including positive and negative cases. Define event windows and matching rules before scoring. Include stuck, jump, drift, silent, range and clock cases. Keep observers' labels independent of application review decisions. Do not derive ground truth from the same algorithm being evaluated.

CSV fields are case_id, actual and detected. Labels are 0 or 1. Include missed faults as actual=1, detected=0, and false positives as actual=0, detected=1.

```powershell
python evaluate.py faults labelled-cases.csv --source physical
```

Precision equals TP/(TP+FP), recall equals TP/(TP+FN). A zero denominator returns null. Report confusion counts and per-type metrics alongside the overall recall target of ≥90%. Preserve case timestamps, fault types, independent labels, matched database fault IDs and reviewer records. The source argument labels a report and does not itself establish evidence provenance.
