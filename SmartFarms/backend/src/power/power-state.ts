export interface PowerConfig {
  mainOnThresholdAmps: number;
  mainOffThresholdAmps: number;
  mainDebounceSamples: number;
  generatorOnThresholdAmps: number;
  generatorOffThresholdAmps: number;
  generatorDebounceSamples: number;
  staleTimeoutSeconds: number;
  dieselRateLph: number;
  defaultDieselPricePkr: number;
}

export const DEFAULT_POWER_CONFIG: Readonly<PowerConfig> = {
  mainOnThresholdAmps: 1.0,
  mainOffThresholdAmps: 0.3,
  mainDebounceSamples: 2,
  generatorOnThresholdAmps: 1.5,
  generatorOffThresholdAmps: 0.5,
  generatorDebounceSamples: 2,
  staleTimeoutSeconds: 300,
  dieselRateLph: 3.5,
  defaultDieselPricePkr: 280.0,
};

export interface CurrentSample {
  measuredAt: Date;
  value: number;
}

export interface DetectedInterval {
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number | null;
}

export type MainSupplyStatus = 'available' | 'outage' | 'stale' | 'unknown';
export type GeneratorStatus = 'running' | 'stopped' | 'stale' | 'unknown';

export interface MainPowerAnalysis {
  status: MainSupplyStatus;
  outages: DetectedInterval[];
  latestValue: number | null;
  latestMeasuredAt: Date | null;
}

export interface GeneratorAnalysis {
  status: GeneratorStatus;
  sessions: (DetectedInterval & {
    estimatedDieselLiters: number | null;
    estimatedCostPkr: number | null;
  })[];
  latestValue: number | null;
  latestMeasuredAt: Date | null;
}

/**
 * Derive confirmed electricity outage intervals from main supply current samples.
 * Uses hysteresis (on/off thresholds) + debounce sample count.
 * Critical rule: Missing telemetry (gaps > staleTimeoutSeconds) NEVER creates a
 * confirmed outage; it resets pending debounce candidates and marks stale state.
 */
export function analyzeMainSupply(
  samples: CurrentSample[],
  config: PowerConfig,
  now: Date = new Date(),
): MainPowerAnalysis {
  if (!samples.length) {
    return {
      status: 'unknown',
      outages: [],
      latestValue: null,
      latestMeasuredAt: null,
    };
  }

  const ordered = [...samples].sort(
    (a, b) => a.measuredAt.getTime() - b.measuredAt.getTime(),
  );

  let confirmed: 'unknown' | 'available' | 'outage' = 'unknown';
  let pending: 'available' | 'outage' | null = null;
  let pendingCount = 0;
  let pendingStart: Date | null = null;
  let prevTime: Date | null = null;
  const outages: DetectedInterval[] = [];

  for (const s of ordered) {
    const gapSeconds = prevTime
      ? (s.measuredAt.getTime() - prevTime.getTime()) / 1000
      : 0;
    if (prevTime && gapSeconds > config.staleTimeoutSeconds) {
      // Missing telemetry breaks debounce continuity; never infer an outage from missing data.
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    }

    let candidate: 'available' | 'outage' | null = null;
    if (s.value >= config.mainOnThresholdAmps) {
      candidate = 'available';
    } else if (s.value <= config.mainOffThresholdAmps) {
      candidate = 'outage';
    }

    if (candidate === null) {
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    } else if (candidate === confirmed) {
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    } else {
      if (pending === candidate) {
        pendingCount += 1;
      } else {
        pending = candidate;
        pendingCount = 1;
        pendingStart = s.measuredAt;
      }

      if (pendingCount >= config.mainDebounceSamples && pendingStart) {
        if (candidate === 'outage') {
          outages.push({
            startedAt: pendingStart,
            endedAt: null,
            durationSeconds: null,
          });
        } else if (candidate === 'available') {
          const open = outages.at(-1);
          if (open && open.endedAt === null) {
            open.endedAt = pendingStart;
            open.durationSeconds = Math.max(
              0,
              (pendingStart.getTime() - open.startedAt.getTime()) / 1000,
            );
          }
        }
        confirmed = candidate;
        pending = null;
        pendingCount = 0;
        pendingStart = null;
      }
    }

    prevTime = s.measuredAt;
  }

  const latest = ordered[ordered.length - 1];
  const ageSeconds = (now.getTime() - latest.measuredAt.getTime()) / 1000;
  const status: MainSupplyStatus =
    ageSeconds > config.staleTimeoutSeconds
      ? 'stale'
      : confirmed === 'unknown'
        ? 'unknown'
        : confirmed;

  return {
    status,
    outages,
    latestValue: latest.value,
    latestMeasuredAt: latest.measuredAt,
  };
}

/**
 * Derive confirmed generator operating sessions from generator current samples.
 * Uses hysteresis + debounce. Missing telemetry (> staleTimeoutSeconds) closes any
 * open session at the last measured running timestamp so unmeasured gaps never
 * inflate calculated runtime.
 */
export function analyzeGenerator(
  samples: CurrentSample[],
  config: PowerConfig,
  now: Date = new Date(),
): GeneratorAnalysis {
  if (!samples.length) {
    return {
      status: 'unknown',
      sessions: [],
      latestValue: null,
      latestMeasuredAt: null,
    };
  }

  const ordered = [...samples].sort(
    (a, b) => a.measuredAt.getTime() - b.measuredAt.getTime(),
  );

  let confirmed: 'unknown' | 'running' | 'stopped' = 'unknown';
  let pending: 'running' | 'stopped' | null = null;
  let pendingCount = 0;
  let pendingStart: Date | null = null;
  let prevTime: Date | null = null;
  const sessions: GeneratorAnalysis['sessions'] = [];

  const finalizeSession = (
    session: GeneratorAnalysis['sessions'][number],
    endedAt: Date,
  ) => {
    const durationSeconds = Math.max(
      0,
      (endedAt.getTime() - session.startedAt.getTime()) / 1000,
    );
    const hours = durationSeconds / 3600;
    const liters = Number((hours * config.dieselRateLph).toFixed(3));
    const cost = Number((liters * config.defaultDieselPricePkr).toFixed(2));
    session.endedAt = endedAt;
    session.durationSeconds = durationSeconds;
    session.estimatedDieselLiters = liters;
    session.estimatedCostPkr = cost;
  };

  for (const s of ordered) {
    const gapSeconds = prevTime
      ? (s.measuredAt.getTime() - prevTime.getTime()) / 1000
      : 0;
    if (prevTime && gapSeconds > config.staleTimeoutSeconds) {
      const open = sessions.at(-1);
      if (open && open.endedAt === null) {
        finalizeSession(open, prevTime);
      }
      confirmed = 'unknown';
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    }

    let candidate: 'running' | 'stopped' | null = null;
    if (s.value >= config.generatorOnThresholdAmps) {
      candidate = 'running';
    } else if (s.value <= config.generatorOffThresholdAmps) {
      candidate = 'stopped';
    }

    if (candidate === null) {
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    } else if (candidate === confirmed) {
      pending = null;
      pendingCount = 0;
      pendingStart = null;
    } else {
      if (pending === candidate) {
        pendingCount += 1;
      } else {
        pending = candidate;
        pendingCount = 1;
        pendingStart = s.measuredAt;
      }

      if (pendingCount >= config.generatorDebounceSamples && pendingStart) {
        if (candidate === 'running') {
          sessions.push({
            startedAt: pendingStart,
            endedAt: null,
            durationSeconds: null,
            estimatedDieselLiters: null,
            estimatedCostPkr: null,
          });
        } else if (candidate === 'stopped') {
          const open = sessions.at(-1);
          if (open && open.endedAt === null) {
            finalizeSession(open, pendingStart);
          }
        }
        confirmed = candidate;
        pending = null;
        pendingCount = 0;
        pendingStart = null;
      }
    }

    prevTime = s.measuredAt;
  }

  const latest = ordered[ordered.length - 1];
  const ageSeconds = (now.getTime() - latest.measuredAt.getTime()) / 1000;
  const open = sessions.at(-1);
  if (open && open.endedAt === null && ageSeconds > config.staleTimeoutSeconds) {
    finalizeSession(open, latest.measuredAt);
  }

  const status: GeneratorStatus =
    ageSeconds > config.staleTimeoutSeconds
      ? 'stale'
      : confirmed === 'unknown'
        ? 'unknown'
        : confirmed;

  return {
    status,
    sessions,
    latestValue: latest.value,
    latestMeasuredAt: latest.measuredAt,
  };
}

export function overlapSeconds(
  intervalStart: Date,
  intervalEnd: Date,
  windowStart: Date,
  windowEnd: Date,
): number {
  const start = Math.max(intervalStart.getTime(), windowStart.getTime());
  const end = Math.min(intervalEnd.getTime(), windowEnd.getTime());
  return Math.max(0, (end - start) / 1000);
}

export interface AllocationTarget {
  batchId: string;
  weight?: number;
  percent?: number;
}

export interface ComputedAllocation {
  batchId: string;
  sharePercent: number;
  allocatedLiters: number;
  allocatedCostPkr: number;
}

export type AllocationMethod =
  | 'single_batch'
  | 'equal_split'
  | 'bird_count_weighted'
  | 'custom_percentage';

/**
 * Deterministic integer-paisa / integer-milliliter diesel cost allocation across batches.
 * Guarantees exact sum preservation across batches.
 */
export function allocateDieselCost(
  method: AllocationMethod,
  totalLiters: number,
  totalCostPkr: number,
  targets: AllocationTarget[],
): ComputedAllocation[] {
  if (!targets.length) {
    throw new Error('Select at least one batch for diesel cost allocation.');
  }
  if (method === 'single_batch' && targets.length !== 1) {
    throw new Error('Single-batch allocation requires exactly one batch.');
  }

  const uniqueIds = new Set(targets.map((t) => t.batchId));
  if (uniqueIds.size !== targets.length) {
    throw new Error('Duplicate batch selected for diesel allocation.');
  }

  let weights: number[];
  if (method === 'single_batch' || method === 'equal_split') {
    weights = targets.map(() => 1);
  } else if (method === 'bird_count_weighted') {
    weights = targets.map((t) => Number(t.weight ?? 0));
    if (weights.some((w) => !Number.isFinite(w) || w <= 0)) {
      throw new Error(
        'All selected batches must have positive live bird counts for bird-count-weighted allocation.',
      );
    }
  } else {
    weights = targets.map((t) => Number(t.percent ?? 0));
    if (weights.some((w) => !Number.isFinite(w) || w <= 0)) {
      throw new Error('Custom percentages must all be positive.');
    }
    const pctSum = weights.reduce((a, b) => a + b, 0);
    if (Math.abs(pctSum - 100) > 0.01) {
      throw new Error('Custom allocation percentages must total 100%.');
    }
  }

  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const totalPaisa = Math.round(totalCostPkr * 100);
  const totalMl = Math.round(totalLiters * 1000);
  const totalBps = 10000;

  let remainingPaisa = totalPaisa;
  let remainingMl = totalMl;
  let remainingBps = totalBps;

  const results: ComputedAllocation[] = targets.map((target, index) => {
    const isLast = index === targets.length - 1;
    const ratio = weights[index] / totalWeight;
    const paisa = isLast ? remainingPaisa : Math.round(totalPaisa * ratio);
    const ml = isLast ? remainingMl : Math.round(totalMl * ratio);
    const bps = isLast ? remainingBps : Math.round(totalBps * ratio);

    remainingPaisa -= paisa;
    remainingMl -= ml;
    remainingBps -= bps;

    if (paisa <= 0 || ml <= 0 || bps <= 0) {
      throw new Error(
        'Each allocated batch must receive a positive diesel quantity and cost.',
      );
    }

    return {
      batchId: target.batchId,
      sharePercent: Number((bps / 100).toFixed(2)),
      allocatedLiters: Number((ml / 1000).toFixed(3)),
      allocatedCostPkr: Number((paisa / 100).toFixed(2)),
    };
  });

  return results;
}
