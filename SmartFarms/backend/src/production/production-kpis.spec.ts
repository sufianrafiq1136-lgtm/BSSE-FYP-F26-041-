import { productionTrend } from './production-kpis';
const batch = {
  placement: '2026-01-01',
  chicks: 100,
  initialWeight: 40,
  waterMin: 1,
  waterMax: 2,
};
const first = {
  day: batch.placement,
  mortality: 0,
  culls: 0,
  feed: 1,
  water: 2,
  sample: 0,
  weight: null,
};
it('distinguishes missing samples and gaps from measured zero', () => {
  const [a, b] = productionTrend(
    batch,
    [first, { ...first, day: '2026-01-03', feed: 0, weight: 80, sample: 4 }],
    new Map(),
  );
  expect(a.fcr).toBeNull();
  expect(a.gain).toBeNull();
  expect(a.dailyFeed).toBe(1);
  expect(a.target).toBeNull();
  expect(b.cumulativeFeed).toBeNull();
  expect(b.fcr).toBeNull();
  expect(b.waterRatio).toBeNull();
});
it('uses age, recorded losses, same-day biomass and strain targets', () => {
  const [, r] = productionTrend(
    batch,
    [
      first,
      {
        ...first,
        day: '2026-01-02',
        mortality: 1,
        culls: 1,
        feed: 3,
        water: 9,
        sample: 5,
        weight: 50,
      },
    ],
    new Map([[1, 55]]),
  );
  expect(r.live).toBe(98);
  expect(r.livability).toBe(98);
  expect(r.mortalityPercent).toBe(1);
  expect(r.fcr).toBeCloseTo(4 / 4.9);
  expect(r.epef).toBeCloseTo((98 * 0.05 * 100) / (4 / 4.9));
  expect(r.cumulativeWater).toBe(11);
  expect(r.gain).toBe(10);
  expect(r.waterFlag).toBe(true);
  expect(r.weightDifference).toBe(-5);
});
