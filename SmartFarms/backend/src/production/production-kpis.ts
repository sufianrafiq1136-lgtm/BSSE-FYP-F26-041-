export interface Placement {
  placement: string;
  chicks: number;
  initialWeight: number;
  waterMin: number | null;
  waterMax: number | null;
}
export interface Observation {
  day: string;
  mortality: number;
  culls: number;
  feed: number;
  water: number;
  sample: number;
  weight: number | null;
}
export function days(start: string, end: string) {
  return Math.round((Date.parse(end) - Date.parse(start)) / 86400000);
}
export function farmToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
export function productionTrend(
  batch: Placement,
  rows: Observation[],
  targets: Map<number, number>,
  sales: { day: string; birds: number }[] = [],
) {
  let deaths = 0,
    removed = 0,
    feed = 0,
    water = 0;
  const dispatches = [...sales].sort((a, b) => a.day.localeCompare(b.day));
  let sold = 0,
    next = 0;
  return rows.map((r, index) => {
    deaths += r.mortality;
    removed += r.culls;
    feed += r.feed;
    water += r.water;
    while (next < dispatches.length && dispatches[next].day <= r.day)
      sold += dispatches[next++].birds;
    const age = days(batch.placement, r.day),
      live = batch.chicks - deaths - removed - sold;
    const livability = (100 * (live + sold)) / batch.chicks,
      ratio = r.feed > 0 ? r.water / r.feed : null;
    const complete = index === age;
    const biomass = r.weight === null ? null : (live * r.weight) / 1000;
    const fcr =
      complete && sold === 0 && biomass !== null && biomass > 0 && feed > 0
        ? feed / biomass
        : null;
    const target = targets.get(age) ?? null;
    return {
      day: r.day,
      age,
      live,
      mortality: r.mortality,
      mortalityPercent: (100 * deaths) / batch.chicks,
      livability,
      dailyFeed: r.feed,
      dailyWater: r.water,
      cumulativeFeed: complete ? feed : null,
      cumulativeWater: complete ? water : null,
      fcr,
      epef:
        fcr !== null && age > 0 && r.weight !== null
          ? (livability * (r.weight / 1000) * 100) / (age * fcr)
          : null,
      waterRatio: ratio,
      waterFlag:
        ratio !== null && batch.waterMin !== null && batch.waterMax !== null
          ? ratio < batch.waterMin || ratio > batch.waterMax
          : null,
      gain:
        age > 0 && r.weight !== null
          ? (r.weight - batch.initialWeight) / age
          : null,
      weight: r.weight,
      target,
      weightDifference:
        target !== null && r.weight !== null ? r.weight - target : null,
      complete,
    };
  });
}
