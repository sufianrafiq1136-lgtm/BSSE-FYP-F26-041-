import { validatePopulation } from './population';
import { productionTrend } from './production-kpis';
const records = [
  {
    day: '2026-01-01',
    mortality: 1,
    culls: 0,
    sample: 9,
    weight: 100,
    water: 2,
    feed: 1,
  },
  {
    day: '2026-01-02',
    mortality: 1,
    culls: 1,
    sample: 3,
    weight: 110,
    water: 2,
    feed: 1,
  },
];
it('counts dispatches after same-day sampling and validates later entries on correction', () => {
  const sales = [{ id: 'a', day: '2026-01-01', birds: 4 }];
  expect(validatePopulation(10, records, sales)).toBe(3);
  expect(() =>
    validatePopulation(10, records, [{ ...sales[0], birds: 5 }]),
  ).toThrow();
});
it('retains pre-sale trend points and excludes sold birds from closing inventory', () => {
  const result = productionTrend(
    {
      placement: records[0].day,
      chicks: 10,
      initialWeight: 40,
      waterMin: null,
      waterMax: null,
    },
    records,
    new Map(),
    [{ day: records[1].day, birds: 2 }],
  );
  expect(result[0].live).toBe(9);
  expect(result[0].fcr).not.toBeNull();
  expect(result[1]).toMatchObject({ live: 5, livability: 70, fcr: null });
});
