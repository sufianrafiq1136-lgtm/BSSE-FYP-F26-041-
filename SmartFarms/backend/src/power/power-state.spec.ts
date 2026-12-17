import {
  allocateDieselCost,
  analyzeGenerator,
  analyzeMainSupply,
  DEFAULT_POWER_CONFIG,
  overlapSeconds,
} from './power-state';

const atMin = (base: number, min: number) => new Date(base + min * 60_000);

describe('power and generator state analysis', () => {
  const base = Date.UTC(2026, 11, 17, 8, 0, 0);

  it('returns unknown with no readings and stale when latest reading exceeds timeout', () => {
    expect(analyzeMainSupply([], DEFAULT_POWER_CONFIG, atMin(base, 5))).toEqual({
      status: 'unknown',
      outages: [],
      latestValue: null,
      latestMeasuredAt: null,
    });

    const stale = analyzeMainSupply(
      [
        { measuredAt: atMin(base, 0), value: 18 },
        { measuredAt: atMin(base, 1), value: 18 },
      ],
      DEFAULT_POWER_CONFIG,
      atMin(base, 15),
    );
    expect(stale.status).toBe('stale');
    expect(stale.outages).toHaveLength(0);
  });

  it('debounces brief dips and confirms load-shedding outages and restorations', () => {
    const samples = [
      { measuredAt: atMin(base, 0), value: 16 },
      { measuredAt: atMin(base, 1), value: 16 },
      // Single dip below 0.3A should NOT trigger an outage (debounce = 2)
      { measuredAt: atMin(base, 2), value: 0.1 },
      { measuredAt: atMin(base, 3), value: 15 },
      // Two consecutive readings <= 0.3A confirm outage starting at min 4
      { measuredAt: atMin(base, 4), value: 0.0 },
      { measuredAt: atMin(base, 5), value: 0.0 },
      { measuredAt: atMin(base, 6), value: 0.1 },
      // Two consecutive readings >= 1.0A confirm restoration at min 7
      { measuredAt: atMin(base, 7), value: 14 },
      { measuredAt: atMin(base, 8), value: 15 },
    ];

    const result = analyzeMainSupply(samples, DEFAULT_POWER_CONFIG, atMin(base, 9));
    expect(result.status).toBe('available');
    expect(result.outages).toHaveLength(1);
    expect(result.outages[0].startedAt).toEqual(atMin(base, 4));
    expect(result.outages[0].endedAt).toEqual(atMin(base, 7));
    expect(result.outages[0].durationSeconds).toBe(180);
  });

  it('never creates a confirmed electricity outage from missing telemetry gaps', () => {
    const samples = [
      { measuredAt: atMin(base, 0), value: 18 },
      { measuredAt: atMin(base, 1), value: 18 },
      // 20-minute telemetry gap (> 5-minute stale timeout)
      { measuredAt: atMin(base, 21), value: 0.0 },
      // Only 1 low reading after gap, then back online — no outage
      { measuredAt: atMin(base, 22), value: 18 },
    ];
    const result = analyzeMainSupply(samples, DEFAULT_POWER_CONFIG, atMin(base, 23));
    expect(result.status).toBe('available');
    expect(result.outages).toHaveLength(0);
  });

  it('detects generator sessions, calculates estimated diesel, and caps unmeasured telemetry gaps', () => {
    const samples = [
      { measuredAt: atMin(base, 0), value: 0.0 },
      { measuredAt: atMin(base, 1), value: 0.0 },
      // Generator starts at min 2 (2 samples >= 1.5A)
      { measuredAt: atMin(base, 2), value: 12.0 },
      { measuredAt: atMin(base, 3), value: 13.0 },
      { measuredAt: atMin(base, 62), value: 12.5 }, // 59-min gap (> 5m) closes session at min 3!
    ];
    const gapResult = analyzeGenerator(
      samples,
      DEFAULT_POWER_CONFIG,
      atMin(base, 63),
    );
    expect(gapResult.sessions).toHaveLength(1);
    expect(gapResult.sessions[0].startedAt).toEqual(atMin(base, 2));
    expect(gapResult.sessions[0].endedAt).toEqual(atMin(base, 3));
    expect(gapResult.sessions[0].durationSeconds).toBe(60);

    // Continuous 30-minute session (2-minute intervals, within 5-minute stale timeout)
    const continuous = [
      { measuredAt: atMin(base, 0), value: 0 },
      { measuredAt: atMin(base, 2), value: 14 },
      { measuredAt: atMin(base, 4), value: 14 },
      { measuredAt: atMin(base, 8), value: 14 },
      { measuredAt: atMin(base, 12), value: 14 },
      { measuredAt: atMin(base, 16), value: 14 },
      { measuredAt: atMin(base, 20), value: 14 },
      { measuredAt: atMin(base, 24), value: 14 },
      { measuredAt: atMin(base, 28), value: 14 },
      { measuredAt: atMin(base, 32), value: 0.1 },
      { measuredAt: atMin(base, 34), value: 0.0 },
    ];
    const full = analyzeGenerator(continuous, DEFAULT_POWER_CONFIG, atMin(base, 35));
    expect(full.status).toBe('stopped');
    expect(full.sessions).toHaveLength(1);
    expect(full.sessions[0].durationSeconds).toBe(1800);
    // 0.5 hours * 3.5 L/h = 1.75 L; 1.75 * 280 PKR = 490 PKR
    expect(full.sessions[0].estimatedDieselLiters).toBe(1.75);
    expect(full.sessions[0].estimatedCostPkr).toBe(490);
  });

  it('allocates diesel costs across batches with exact paisa and liter totals', () => {
    const equal = allocateDieselCost('equal_split', 10, 100, [
      { batchId: 'b1' },
      { batchId: 'b2' },
      { batchId: 'b3' },
    ]);
    expect(
      Number(
        equal.reduce((acc, a) => acc + a.allocatedCostPkr, 0).toFixed(2),
      ),
    ).toBe(100);
    expect(
      Number(
        equal.reduce((acc, a) => acc + a.allocatedLiters, 0).toFixed(3),
      ),
    ).toBe(10);

    const weighted = allocateDieselCost('bird_count_weighted', 20, 5600, [
      { batchId: 'b1', weight: 3000 },
      { batchId: 'b2', weight: 1000 },
    ]);
    expect(weighted[0]).toMatchObject({
      batchId: 'b1',
      sharePercent: 75,
      allocatedLiters: 15,
      allocatedCostPkr: 4200,
    });
    expect(weighted[1]).toMatchObject({
      batchId: 'b2',
      sharePercent: 25,
      allocatedLiters: 5,
      allocatedCostPkr: 1400,
    });

    expect(() =>
      allocateDieselCost('custom_percentage', 10, 2800, [
        { batchId: 'b1', percent: 60 },
        { batchId: 'b2', percent: 30 },
      ]),
    ).toThrow('100%');
  });

  it('clips session overlaps to requested windows accurately', () => {
    expect(
      overlapSeconds(
        atMin(base, 0),
        atMin(base, 60),
        atMin(base, 15),
        atMin(base, 45),
      ),
    ).toBe(1800);
  });
});
