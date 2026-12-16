# Batch costing and profitability

Open **Batch costing** from the Farm Owner dashboard. Select the owned farm and batch, then use **Expense records** or **Batch sales summary** to add entries. The overview can also aggregate all batches in the selected farm. Search and pagination affect the displayed directory only. The charts use the farm and batch filters.

## Recording and reconciliation

Record each chick purchase, feed, medicine or diesel expense once using the actual PKR total from the receipt. Enter optional quantity and unit cost for context. Expenses can predate placement or arrive after closure. Dates follow the Asia/Karachi calendar and cannot be in the future. A sale requires the dispatch date, bird count, measured total weight in kilograms and recorded PKR revenue. A sale date must fall within the production period. Zero revenue is allowed for a recorded dispatch with no proceeds.

The entered totals are authoritative. Optional rates and quantities are descriptive, since the final price can include rounding or an agreed discount. All monetary inputs use up to two decimal places. Measured weight and optional quantities use up to three. PostgreSQL uses exact numeric arithmetic. The frontend adds totals in integer paisa before formatting PKR.

## Formulas

| Measure | Calculation |
|---|---|
| Chicks, feed, medicine, diesel | Sum current expense amounts separately for each category. |
| Total recorded expenses | Sum those four category totals. |
| Revenue | Sum current sale amounts for the selected batch. |
| Recorded net result | Revenue minus recorded expenses. A negative value is a recorded loss. |
| Profit margin (%) | 100 × recorded net result / revenue. |
| Cost per measured kg sold | Total recorded expenses / sum of measured sale weights in kg. |
| Cost per bird sold | Total recorded expenses / sum of birds sold. |

Corrections replace a value in these calculations. Historical versions remain available in **Batch profitability**. Missing or zero denominators return null and display as a dash. With no entries the net result is unknown. Empty categories contribute zero recorded expense. All unit costs use the full recorded expense total, even for partial sales. Derived figures are rounded to two decimal places.

Active batch figures are provisional. When production is completed, the owner reviews the four expense categories and sales against receipts and dispatch records. **Finalize finances** locks financial entries for a completed batch with at least one recorded transaction. The owner can reopen, correct and finalize again. History records both status changes. Completion alone does not certify that all receipts were entered.

## Flock population

Remaining birds equal initial chicks minus cumulative mortality, culls and birds sold. On each date losses and sampling precede dispatch. A corrected sale replaces its previous count. Both daily record writes and financial sale writes lock the same batch and validate the resulting timeline, including subsequent samples and sales. A sale leaves the original daily flock records intact. Livability counts birds sold alive as survivors.

## Generator integration

The optional diesel event reference identifies one source event within a farm. A future generator importer must supply a stable event ID as `dieselRef`, reuse its submission key on retries and reconcile any existing manual expense before importing. If an owner recorded the same event manually, attach its reference to that expense. Once linked, the reference stays with that expense through corrections. A second expense using the same farm and reference is rejected across batches. Manual entries without a reference require reconciliation. Generator hardware and consumption telemetry remain planned under P4.

## Pilot evidence

For P3, compare owner-entered category totals and revenue against partner-farm receipts and sale weights for the same batch. Keep the source worksheet, receipt references, dated corrections and discrepancies with the private pilot evidence. The browser screenshots use test fixtures. Partner-farm reconciliation remains unmeasured.
