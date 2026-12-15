"use client";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from "recharts";
import type { Detail, Point } from "./types";
import { display } from "./types";

function TrendChart({
  name,
  unit,
  data,
  series,
}: {
  name: string;
  unit: string;
  data: object[];
  series: { key: string; label: string; color?: string }[];
}) {
  return (
    <section className="sf-panel min-w-0">
      <h2>{name}</h2>
      <p className="mb-2 text-xs">Age in days · {unit}</p>
      <div style={{ height: 220 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data}
            margin={{ left: 0, right: 14, top: 10, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="age"
              type="number"
              domain={["dataMin", "dataMax"]}
            />
            <YAxis width={48} />
            <Tooltip />
            <Legend />
            {series.map((s) => (
              <Line
                key={s.key}
                dataKey={s.key}
                name={s.label}
                stroke={s.color ?? "#24684D"}
                strokeWidth={2}
                dot={{ r: 3 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
export function Analytics({
  detail,
  growth,
}: {
  detail: Detail;
  growth: boolean;
}) {
  const { trend, standards } = detail,
    last = trend.at(-1);
  if (growth) {
    const actual = new Map(trend.map((p) => [p.age, p.weight]));
    const points = new Map<
      number,
      { age: number; target: number | null; weight: number | null }
    >();
    for (const s of standards)
      points.set(s.age, {
        age: s.age,
        target: s.grams,
        weight: actual.get(s.age) ?? null,
      });
    for (const p of trend)
      if (!points.has(p.age))
        points.set(p.age, { age: p.age, target: null, weight: p.weight });
    return (
      <>
        <p className="mb-3">
          {standards.length
            ? "Cobb500 · 2022 as hatched · metric weight objectives"
            : "Reference data pending for this strain."}
        </p>
        <TrendChart
          name="Actual and target weight"
          unit="grams per bird"
          data={[...points.values()].sort((a, b) => a.age - b.age)}
          series={[
            { key: "target", label: "Target", color: "#917237" },
            { key: "weight", label: "Sample average" },
          ]}
        />
        <section className="sf-panel">
          <h2>Latest sample</h2>
          {[...trend].reverse().find((x) => x.weight !== null)?.weight ?? "—"} g
          · Latest recorded weight
        </section>
      </>
    );
  }
  if (!last)
    return (
      <section className="sf-panel">
        Add a daily flock record to see production trends.
      </section>
    );
  const metrics: [keyof Point, string, string][] = [
    ["mortalityPercent", "Cumulative mortality", "%"],
    ["dailyFeed", "Daily feed", "kg"],
    ["dailyWater", "Daily water", "L"],
    ["fcr", "Estimated live biomass FCR", "kg/kg"],
    ["epef", "Estimated EPEF", "index"],
    ["waterRatio", "Water-to-feed ratio", "L/kg"],
  ];
  return (
    <>
      <section className="sf-panel">
        <h2>Production through {last.day}</h2>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {(
            [
              ["Recorded live birds", last.live],
              ["Livability (%)", last.livability],
              ["Cumulative feed (kg)", last.cumulativeFeed],
              ["Cumulative water (L)", last.cumulativeWater],
              ["Average daily gain (g)", last.gain],
              ["Weight versus target (g)", last.weightDifference],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className="text-xl font-bold">{display(v)}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm">
          A dash indicates insufficient measurements. Final measured FCR
          requires harvest weights.
        </p>
      </section>
      <div className="grid gap-3 lg:grid-cols-2">
        {metrics.map(([key, title, unit]) => (
          <TrendChart
            key={key}
            name={title}
            unit={unit}
            data={trend}
            series={[{ key, label: title }]}
          />
        ))}
      </div>
      <section className="sf-panel">
        <h2>Water checks</h2>
        {detail.batch.waterMin == null
          ? "No water-to-feed limits configured."
          : trend
              .filter((p) => p.waterFlag)
              .map((p) => p.day)
              .join(", ") ||
            "No recorded ratios outside the configured limits."}
      </section>
    </>
  );
}
