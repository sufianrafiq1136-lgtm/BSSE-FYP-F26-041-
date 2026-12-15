export type BatchStatus = "Planned" | "Active" | "Completed" | "Cancelled";
export interface Batch {
  id: string;
  code: string;
  shedId: string;
  breed: string;
  placement: string;
  expected: string;
  chicks: number;
  initialWeight: number;
  status: BatchStatus;
  ended: string | null;
  live: number | null;
  age: number;
  waterMin: number | null;
  waterMax: number | null;
}
export interface Entry {
  day: string;
  mortality: number;
  culls: number;
  feed: number;
  water: number;
  sample: number;
  weight: number | null;
  notes: string;
}
export interface Daily extends Entry {
  id: string;
  version: number;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface Point {
  day: string;
  age: number;
  live: number;
  mortality: number;
  mortalityPercent: number;
  livability: number;
  dailyFeed: number;
  dailyWater: number;
  cumulativeFeed: number | null;
  cumulativeWater: number | null;
  fcr: number | null;
  epef: number | null;
  waterRatio: number | null;
  waterFlag: boolean | null;
  gain: number | null;
  weight: number | null;
  target: number | null;
  weightDifference: number | null;
  complete: boolean;
}
export interface Detail {
  people: Record<string, string>;
  batch: Batch;
  records: Daily[];
  trend: Point[];
  standards: { age: number; grams: number }[];
  history: {
    id: string;
    actor: string;
    occurredAt: string;
    event: string;
    beforeValue: unknown;
    afterValue: unknown;
  }[];
}
export type View =
  | "batches"
  | "create"
  | "details"
  | "history"
  | "records"
  | "entry"
  | "analytics"
  | "growth";
export interface Shed {
  id: string;
  name: string;
  capacity: number | null;
  isActive: boolean;
}
export const titles: Record<View, string> = {
  batches: "Active batches",
  create: "Create batch",
  details: "Batch details",
  history: "Batch history",
  records: "Daily flock records",
  entry: "Daily record entry",
  analytics: "Production analytics",
  growth: "Growth performance",
};
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function href(
  view: View,
  farm: string,
  batch?: string,
  record?: string,
) {
  const p = new URLSearchParams({ farm });
  if (batch) p.set("batch", batch);
  if (record) p.set("record", record);
  return "/production/" + view + "?" + p;
}
export const display = (n: number | null | undefined) =>
  n == null ? "—" : Number(n.toFixed(2)).toLocaleString();
