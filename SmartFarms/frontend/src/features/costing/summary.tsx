"use client";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import { useRecords } from "../management/controls";
import Link from "next/link";
import { money, total, url, type SummaryRow } from "./types";
export function AmountCards({ rows }: { rows: SummaryRow[] }) {
  const any = rows.some((r) => r.entries > 0);
  return (
    <dl className="sf-summary-banner mb-4 grid gap-5 p-5 sm:grid-cols-3">
      {(
        [
          ["Recorded expenses", "expenses"],
          ["Sales revenue", "revenue"],
          ["Recorded net result", "net"],
        ] as const
      ).map(([label, k]) => (
        <div key={k}>
          <dt className="text-sm">{label}</dt>
          <dd className="mt-1 break-words text-xl font-bold text-[#173D30]">
            {money(any ? total(rows, k) : null)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export function OwnerCostSummary({ farm }: { farm: string }) {
  const q = useRecords<SummaryRow>("farms/" + farm + "/costing");
  return (
    <section className="sf-panel">
      <h2>Batch finances</h2>
      <p className="mb-3 text-sm">All batches, including provisional results</p>
      {q.isError ? (
        <p>
          Financial records could not be loaded.{" "}
          <button onClick={() => void q.refetch()}>Try again</button>
        </p>
      ) : q.data ? (
        <AmountCards rows={q.data} />
      ) : (
        <p>Loading financial records…</p>
      )}
      <Link className="underline" href={url("overview", farm)}>
        Open batch costing
      </Link>
    </section>
  );
}
export function CostCharts({ rows }: { rows: SummaryRow[] }) {
  if (!rows.some((r) => r.entries)) return null;
  const breakdown = (["chicks", "feed", "medicine", "diesel"] as const).map(
    (k) => ({
      label: k[0].toUpperCase() + k.slice(1),
      value: Number(total(rows, k)),
    }),
  );
  const comparison = [
    { label: "Revenue", value: Number(total(rows, "revenue")) },
    { label: "Expenses", value: Number(total(rows, "expenses")) },
  ];
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {(
        [
          ["Expense breakdown", breakdown],
          ["Revenue and expenses", comparison],
        ] as const
      ).map(([title, items]) => (
        <section key={title} className="sf-panel min-w-0">
          <h2>{title}</h2>
          <p className="text-xs">Pakistani rupees</p>
          <div style={{ height: 210 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items} margin={{ left: 8, right: 6, top: 8 }}>
                <CartesianGrid vertical={false} stroke="#e2ebe3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis
                  width={54}
                  tick={{ fontSize: 11 }}
                  tickFormatter={(n) =>
                    Intl.NumberFormat("en", { notation: "compact" }).format(n)
                  }
                />
                <Tooltip />
                <Bar
                  name="PKR"
                  dataKey="value"
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={false}
                >
                  {items.map((i, n) => (
                    <Cell
                      key={i.label}
                      fill={["#24684D", "#89AC92", "#AF8947", "#657F87"][n]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          {items === breakdown && (
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              {(["chicks", "feed", "medicine", "diesel"] as const).map((k) => (
                <div key={k}>
                  <dt className="capitalize">{k}</dt>
                  <dd className="font-semibold break-words">
                    {money(total(rows, k))}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      ))}
    </div>
  );
}
