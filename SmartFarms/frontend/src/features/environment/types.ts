export const titles = {
  overview: "Environmental monitoring",
  conditions: "Live shed conditions",
  nodes: "Sensor nodes",
  details: "Sensor details",
  trends: "Environmental trends",
  reliability: "Sensor reliability",
  faults: "Sensor fault history",
  calibrations: "Calibration records",
};
export type View = keyof typeof titles;
export type Sensor = {
  id: string;
  shed_id: string;
  name: string;
  identifier: string;
  shed_name: string;
  type: string;
  source: string;
  unit: string;
  interval_seconds: number;
  enabled: boolean;
  installed_at: string;
  last_communication_at: string | null;
  value: number | null;
  measured_at: string | null;
  received_at: string | null;
  stale: boolean;
  status: string;
  open_faults: number;
  policy: Record<string, number>;
};
export type Page<T> = { rows: T[]; total: number; page: number; limit: number };
export type Trend = {
  node_id: string;
  name: string;
  source: string;
  type: string;
  time: string;
  value: number;
  samples: number;
};
export type Reliability = {
  id: string;
  name: string;
  source: string;
  expected: number | null;
  received_slots: number;
  missing: number;
  completeness: number | null;
  duplicate_count: string;
  p95_sync_seconds: number | null;
  clock_discrepancies: number;
};
export type Fault = {
  id: string;
  node_id: string;
  name: string;
  source: string;
  kind: string;
  observed_at: string;
  assessment: string;
  resolved_at: string | null;
  detail: string;
  reviews: { notes: string; assessment: string; created_at: string }[];
};
export type Calibration = {
  id: string;
  name: string;
  source: string;
  measured_at: string;
  sensor_value: number;
  reference_value: number;
  reference_instrument: string;
  notes: string;
};
export type Outage = {
  id: string;
  name: string;
  source: string;
  started_at: string;
  ended_at: string | null;
};
export const stamp = (v: string | null) =>
  v ? new Date(v).toLocaleString() : "No communication yet";
export const number = (v: number | null | undefined) =>
  v == null ? "—" : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
