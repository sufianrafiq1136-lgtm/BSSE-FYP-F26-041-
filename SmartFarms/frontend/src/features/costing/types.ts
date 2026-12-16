export const categories = ["Chicks", "Feed", "Medicine", "Diesel"] as const;
export interface SummaryRow {
  id: string;
  code: string;
  status: string;
  finalizedAt: string | null;
  entries: number;
  chicks: string;
  feed: string;
  medicine: string;
  diesel: string;
  expenses: string;
  revenue: string;
  net: string | null;
  margin: string | null;
  costPerKg: string | null;
  costPerBird: string | null;
  weightKg: string | null;
  birdsSold: string | null;
}
export interface FinanceEntry {
  id: string;
  kind: "expense" | "sale";
  category: string | null;
  day: string;
  amount: string;
  unitCost: string | null;
  quantity: string | null;
  birds: number | null;
  weightKg: string | null;
  notes: string;
  dieselRef: string | null;
  version: number;
  recorder: string;
  createdAt: string;
  updatedAt: string;
}
export interface Snapshot {
  id?: string;
  amount?: string;
  category?: string;
  birds?: number;
  weightKg?: string;
  notes?: string;
  day?: string;
  quantity?: string;
  unitCost?: string;
}
export interface History {
  id: string;
  actor: string;
  event: string;
  at: string;
  before: Snapshot | null;
  after: Snapshot;
}
export interface Details {
  entries: FinanceEntry[];
  history: History[];
}
export const titles = {
  overview: "Batch costing overview",
  expenses: "Expense records",
  expense: "Expense entry",
  sales: "Batch sales summary",
  sale: "Sale entry",
  profitability: "Batch profitability",
};
export type View = keyof typeof titles;
export function url(view: View, farm: string, batch?: string, record?: string) {
  const p = new URLSearchParams({ farm });
  if (batch) p.set("batch", batch);
  if (record) p.set("record", record);
  return "/costing/" + view + "?" + p;
}
export function money(value: string | null) {
  if (value === null) return "—";
  const [whole, fraction = ""] = value.split(".");
  return (
    "PKR " +
    whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    "." +
    fraction.padEnd(2, "0")
  );
}
export function total(
  rows: SummaryRow[],
  key:
    "expenses" | "revenue" | "net" | "chicks" | "feed" | "medicine" | "diesel",
) {
  let cents = BigInt(0);
  for (const row of rows) {
    const value = row[key] ?? "0";
    const [w, f = ""] = value.replace("-", "").split(".");
    cents +=
      BigInt(w + f.padEnd(2, "0")) * BigInt(value.startsWith("-") ? -1 : 1);
  }
  const negative = cents < BigInt(0),
    digits = (negative ? -cents : cents).toString().padStart(3, "0");
  return (negative ? "-" : "") + digits.slice(0, -2) + "." + digits.slice(-2);
}
export function financeStatus(row: SummaryRow) {
  return row.finalizedAt
    ? "Finalized"
    : row.status === "Completed"
      ? "Awaiting owner review"
      : "Provisional";
}
