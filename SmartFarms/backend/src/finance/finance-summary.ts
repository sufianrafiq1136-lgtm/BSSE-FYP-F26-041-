// Keep aggregates, division and rounding in PostgreSQL numeric arithmetic.
export const financeSummary = `WITH totals AS (
 SELECT b.id,b.code,b.status,c.closed_at AS "finalizedAt",
  count(e.id)::int AS entries,
  coalesce(sum(e.amount) FILTER(WHERE e.category='Chicks'),0) AS chicks,
  coalesce(sum(e.amount) FILTER(WHERE e.category='Feed'),0) AS feed,
  coalesce(sum(e.amount) FILTER(WHERE e.category='Medicine'),0) AS medicine,
  coalesce(sum(e.amount) FILTER(WHERE e.category='Diesel'),0) AS diesel,
  coalesce(sum(e.amount) FILTER(WHERE e.kind='expense'),0) AS expenses,
  coalesce(sum(e.amount) FILTER(WHERE e.kind='sale'),0) AS revenue,
  sum(e.weight_kg) AS "weightKg", sum(e.birds) AS "birdsSold"
 FROM flock_batches b LEFT JOIN batch_finance_entries e ON e.batch_id=b.id
 LEFT JOIN batch_finance_closures c ON c.batch_id=b.id WHERE b.farm_id=$1
 GROUP BY b.id,c.closed_at)
 SELECT *, CASE WHEN entries>0 THEN revenue-expenses END AS net,
 round((revenue-expenses)*100/nullif(revenue,0),2) AS margin,
 round(expenses/nullif("weightKg",0),2) AS "costPerKg",
 round(expenses/nullif("birdsSold",0),2) AS "costPerBird"
 FROM totals ORDER BY code`;
