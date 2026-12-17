export const powerTitles = {
  overview: "Power monitoring",
  outages: "Electricity outage history",
  generator: "Generator monitoring",
  runtime: "Generator runtime history",
  diesel: "Diesel consumption & costs",
  analytics: "Power reliability analytics",
} as const;

export type PowerView = keyof typeof powerTitles;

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

export interface PowerNodeStatus {
  id: string;
  identifier: string;
  name: string;
  shedName: string;
  type: "main_current" | "generator_current";
  source: "physical" | "simulator";
  enabled: boolean;
  status: string;
  latestAmps: number | null;
  latestMeasuredAt: string | null;
  latestReceivedAt: string | null;
  lastCommunicationAt: string | null;
}

export interface PowerOverviewResponse {
  mainSupply: {
    status: string;
    latestAmps: number | null;
    latestMeasuredAt: string | null;
    activeOutageStartedAt: string | null;
    outages24hCount: number;
    outage24hMinutes: number;
    outage7dMinutes: number;
    outage30dMinutes: number;
  };
  generator: {
    status: string;
    latestAmps: number | null;
    latestMeasuredAt: string | null;
    activeSessionStartedAt: string | null;
    runtimeDailyHours: number;
    runtimeWeeklyHours: number;
    runtimeMonthlyHours: number;
    cumulativeRuntimeHours: number;
    estimatedDieselLiters: number;
  };
  config: PowerConfig;
  nodes: PowerNodeStatus[];
  financials: {
    estimatedDieselCostPkr: number;
    actualDieselLiters: number;
    actualDieselCostPkr: number;
    unallocatedLogs: number;
  } | null;
}

export interface OutageRow {
  id: string;
  node_id: string;
  node_name: string;
  source: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
}

export interface OutagesResponse {
  rows: OutageRow[];
  total: number;
  page: number;
  limit: number;
  totalOutageMinutes: number;
  availabilityPercent: number;
}

export interface GeneratorSessionRow {
  id: string;
  nodeId: string;
  nodeName: string;
  source: string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number | null;
  estimatedDieselLiters: number | null;
  estimatedCostPkr: number | null;
}

export interface HourMeterRow {
  id: string;
  node_id: string;
  node_name: string;
  recorded_at: string;
  meter_hours: number;
  notes: string;
  actor_name: string;
}

export interface HourMeterComparison {
  nodeId: string;
  nodeName: string;
  readingCount: number;
  baselineAt: string | null;
  latestAt: string | null;
  measuredDeltaHours: number | null;
  calculatedRuntimeHours: number | null;
  differenceHours: number | null;
  percentError: number | null;
}

export interface GeneratorResponse {
  generator: PowerOverviewResponse["generator"];
  config: PowerConfig;
  nodes: PowerNodeStatus[];
  hourMeters: HourMeterRow[];
  comparisons: HourMeterComparison[];
  financials: PowerOverviewResponse["financials"];
}

export interface DieselAllocationRow {
  batchId: string;
  batchCode: string;
  dieselRef: string;
  sharePercent: number;
  allocatedLiters: number;
  allocatedCostPkr: number;
}

export interface DieselLogRow {
  id: string;
  nodeId: string | null;
  nodeName: string | null;
  day: string;
  actualLiters: number;
  unitPricePkr: number;
  totalCostPkr: number;
  notes: string;
  allocationMethod: string;
  allocatedAt: string | null;
  actorName: string;
  allocations: DieselAllocationRow[];
}

export interface DieselResponse {
  summary: {
    dieselRateLph: number;
    defaultDieselPricePkr: number;
    estimatedLiters: number;
    estimatedCostPkr: number;
    actualLiters: number;
    actualCostPkr: number;
    estimationErrorLiters: number | null;
    estimationErrorPercent: number | null;
  };
  rows: DieselLogRow[];
  batches: {
    id: string;
    code: string;
    status: string;
    live_birds: number;
    finalized: boolean;
  }[];
  total: number;
  page: number;
  limit: number;
}

export interface PowerAnalyticsResponse {
  telemetryReliability: {
    id: string;
    name: string;
    type: string;
    source: string;
    duplicate_count: string;
    expected: number | null;
    received_slots: number;
    missing: number;
    completeness: number | null;
    readings: number;
    clock_discrepancies: number;
  }[];
  dailySeries: {
    day: string;
    outageCount: number;
    outageMinutes: number;
    sessionCount: number;
    runtimeHours: number;
    estimatedLiters: number;
  }[];
  hourMeterComparisons: HourMeterComparison[];
  dieselAccuracy: {
    estimatedLiters: number;
    actualLiters: number;
    errorLiters: number | null;
    errorPercent: number | null;
    actualCostPkr: number;
  } | null;
}

export function formatStamp(v: string | null | undefined): string {
  return v ? new Date(v).toLocaleString() : "No reading yet";
}

export function formatNumber(
  v: number | null | undefined,
  decimals = 2,
): string {
  return v == null
    ? "—"
    : v.toLocaleString(undefined, { maximumFractionDigits: decimals });
}

export function formatPkr(v: number | null | undefined): string {
  return v == null
    ? "—"
    : "PKR " +
        v.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null) return "Ongoing";
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export function statusLabel(status: string): string {
  switch (status) {
    case "available":
      return "Electricity available";
    case "outage":
      return "Electricity outage";
    case "running":
      return "Generator running";
    case "stopped":
      return "Generator stopped";
    case "stale":
      return "Stale telemetry (unconfirmed)";
    default:
      return "Unknown (no readings)";
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case "available":
      return "bg-[#e5f2e8] text-[#24684d]";
    case "outage":
      return "bg-[#fef2f2] text-[#991b1b]";
    case "running":
      return "bg-[#fef3c7] text-[#92400e]";
    case "stopped":
      return "bg-[#f3f6f3] text-[#34483e]";
    default:
      return "bg-[#f1f5f9] text-[#475569]";
  }
}
