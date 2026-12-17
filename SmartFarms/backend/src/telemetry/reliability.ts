export type Policy = {
  min: number;
  max: number;
  jumpPerMinute: number;
  stuckSamples: number;
  stuckTolerance: number;
  drift: number;
  silentIntervals: number;
  clockSeconds: number;
};
export const units: Record<string, string> = {
  temperature: '°C',
  humidity: '% RH',
  ammonia: 'ppm',
  co2: 'ppm',
  main_current: 'A',
  generator_current: 'A',
};
export function defaultPolicy(type: string): Policy {
  const ranges: Record<string, number[]> = {
    temperature: [-40, 85, 10, 3],
    humidity: [0, 100, 30, 10],
    ammonia: [0, 1000, 100, 20],
    co2: [0, 50000, 5000, 500],
    main_current: [0, 500, 300, 50],
    generator_current: [0, 500, 300, 50],
  };
  const [min, max, jumpPerMinute, drift] = ranges[type];
  return {
    min,
    max,
    jumpPerMinute,
    drift,
    stuckSamples: 10,
    stuckTolerance: 0.001,
    silentIntervals: 3,
    clockSeconds: 120,
  };
}
export type Sample = {
  id: string;
  value: number;
  measured_at: Date | string;
  clock_offset_seconds: number;
};
export function anomalies(
  current: Sample,
  previous: Sample[],
  neighbors: number[],
  policy: Policy,
): string[] {
  const flags: string[] = [];
  if (current.value < policy.min || current.value > policy.max)
    flags.push('range');
  if (Math.abs(current.clock_offset_seconds) > policy.clockSeconds)
    flags.push('clock');
  const before = previous.at(-1);
  const minutes = before
    ? (+new Date(current.measured_at) - +new Date(before.measured_at)) / 60000
    : 0;
  if (
    before &&
    minutes > 0 &&
    Math.abs(current.value - before.value) / minutes > policy.jumpPerMinute
  )
    flags.push('jump');
  const window = [...previous, current]
    .slice(-policy.stuckSamples)
    .map((r) => r.value);
  if (
    window.length === policy.stuckSamples &&
    Math.max(...window) - Math.min(...window) <= policy.stuckTolerance
  )
    flags.push('stuck');
  if (neighbors.length >= 2) {
    const sorted = [...neighbors].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2
        ? sorted[middle]
        : (sorted[middle - 1] + sorted[middle]) / 2;
    if (Math.abs(current.value - median) > policy.drift) flags.push('drift');
  }
  return flags;
}
export function confusion(tp: number, fp: number, fn: number) {
  return {
    tp,
    fp,
    fn,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null,
  };
}
