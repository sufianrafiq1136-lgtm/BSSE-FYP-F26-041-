# Broiler production records

Owners and managers can open **Flock production** in their workspace. The owner sets the maximum birds for each shed under **Create batch**. Existing sheds have an unknown capacity until the owner enters a value. A batch has a permanent ID and a farm-unique display code. Production pages use the selected farm and batch. The batch directory supports code, breed and shed search, lifecycle filters and ten rows per page.

## Placement and record history

A placement can start as Planned or Active. Planned batches can activate or cancel. Active batches can complete or cancel. Activation checks the placement date, capacity and previous occupancy while holding a shed lock. The active-batch index protects concurrent placements. Completion and cancellation record the current farm date. Closed batches remain in history. A completed batch permits corrections to its existing records. Each correction records the actor, timestamp, previous values, new values and record version. Dates use the Asia/Karachi farm calendar and placement is day zero.

## Entry during outages

Open the daily record form while signed in, then choose English or Urdu. The Urdu form uses right-to-left layout. The form can continue accepting entries while the connection is unavailable. IndexedDB stores daily record contents and submission state under the account, farm and batch. The authenticated application retries pending entries on reconnect, on reopening and every 30 seconds. An expired session requires online sign-in to resume. Cold-start sign-in requires connectivity. Browser storage clearing removes unsent entries.

The server independently checks the session, farm, role, queued account ID and current population. An identical submission key and payload returns its original result. A duplicate date or stale correction is retained for review. Compare the current server record with the local draft, edit the draft, then confirm a new version or remove the local copy. Corrections retain the original recorder, with the correcting user recorded in history.

## KPI definitions

Each trend point uses the record date. A recorded zero is a measurement. A missing record or weight is unknown. All ratios use unrounded measurements and are rounded for display.

| Metric | Formula and interpretation |
|---|---|
| Age | Calendar days since placement. Closed batches stop ageing at closure. |
| Recorded live birds | Initial chicks minus recorded deaths, culls and birds sold through the date. Each day records sampling before dispatch. Gaps can conceal unrecorded losses. |
| Cumulative mortality | 100 × recorded deaths / initial chicks. Culls are tracked separately. |
| Livability | 100 × (remaining live birds + birds sold alive) / initial chicks. Deaths and culls reduce livability. |
| Feed and water | Daily quantities in kg and L. Cumulative totals sum entries through the observation date and require a record for each day starting at placement. |
| Estimated live biomass FCR | Cumulative feed (kg) / [recorded live birds × same-day average sample weight (g) / 1000]. Requires positive feed and biomass and complete daily coverage. Starting on the first sale date the live-only estimate and its derived EPEF are unavailable because some of the feed supported birds already sold. Final measured production FCR requires measured marketed biomass and reconciled feed. The application reports the live estimate only. |
| Estimated EPEF | 100 × livability (percentage points) × mean live weight (kg) / [age (days) × estimated FCR]. Requires age above zero and a valid FCR. |
| Water-to-feed ratio | Daily water (L) / daily feed (kg), provided feed is positive. A ratio outside the inclusive lower and upper limits chosen at placement is flagged for review. Unconfigured limits or an undefined ratio produce no assessment. |
| Average daily gain | (Current sample average − initial average), in grams, / age in days. Requires a sample and positive age. |
| Growth difference | Actual sample average (g) − target weight (g) at the same age, strain and reference edition. Unmatched ages and strains have no target. |

## Growth source

The migration includes the daily metric, as-hatched Cobb500 body-weight objectives for days 0–56 from the 2022 *Cobb500 Broiler Performance & Nutrition Supplement*. Select the matching strain in the placement form. The chart labels this reference separately from samples. Other strains are shown as awaiting reference data. [Cobb reference table](https://www.cobbgenetics.com/assets/Cobb-Files/2022-Cobb500-Broiler-Performance-Nutrition-Supplement.pdf#page=4)

## Partner-farm evidence collection

Use the blank [daily comparison log](./evaluation/daily-flock-agreement.csv) for every matched paper and app date, including discrepancies and unpaired dates. Record an anonymous participant ID and the paper-page reference. Record the server record ID and version from the batch details API. Use the latest agreed correction cutoff. Count exact mortality and feed matches at the register's recorded precision and report each denominator and missing date. Target 100% agreement.

Time entry from opening the daily task until local save confirmation. Record seconds, interface language, device and connectivity. Record sync confirmation separately so an outage is visible. Report times and the proportion below 180 seconds. After the pilot task, administer the standard ten-item SUS questionnaire. Enter the original 1–5 responses in the [SUS log](./evaluation/daily-flock-sus.csv). Sum odd-item response minus one and five minus each even-item response, then multiply by 2.5. Report sample size and mean SUS against the target of at least 70. Keep identifiable field evidence outside Git.

All three targets remain unmeasured. Screenshots and automated tests use the test database.
