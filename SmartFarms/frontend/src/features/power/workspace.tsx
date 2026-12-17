"use client";
import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Field, SaveForm } from "../management/controls";
import { usePower } from "./summary";
import {
  formatDuration,
  formatNumber,
  formatPkr,
  formatStamp,
  powerTitles,
  statusBadgeClass,
  statusLabel,
  type DieselLogRow,
  type DieselResponse,
  type GeneratorResponse,
  type GeneratorSessionRow,
  type OutagesResponse,
  type PowerAnalyticsResponse,
  type PowerOverviewResponse,
  type PowerView,
} from "./types";

function ResponsiveList({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  empty: string;
}) {
  if (!rows.length) {
    return <p className="text-sm text-[#657a70]">{empty}</p>;
  }
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <dl
          key={r.id}
          className="grid gap-3 rounded-xl border border-[#e2ebe3] p-4 md:grid-cols-3 lg:grid-cols-4"
        >
          {headers.map((h, i) => (
            <div
              key={h}
              className="flex min-w-0 justify-between gap-3 md:block"
            >
              <dt className="text-xs text-[#657a70]">{h}</dt>
              <dd className="min-w-0 text-right text-sm font-medium text-[#173d30] [overflow-wrap:anywhere] md:text-left">
                {r.cells[i]}
              </dd>
            </div>
          ))}
        </dl>
      ))}
    </div>
  );
}

function AllocateForm({
  farmId,
  log,
  batches,
  onAllocated,
}: {
  farmId: string;
  log: DieselLogRow;
  batches: DieselResponse["batches"];
  onAllocated: () => Promise<unknown>;
}) {
  const [method, setMethod] = useState<
    "single_batch" | "equal_split" | "bird_count_weighted" | "custom_percentage"
  >("single_batch");
  const eligible = batches.filter((b) => !b.finalized);
  const [selectedIds, setSelectedIds] = useState<string[]>(
    eligible[0] ? [eligible[0].id] : [],
  );
  const [customPct, setCustomPct] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  if (log.allocatedAt) {
    return (
      <div className="mt-3 rounded-lg bg-[#f3f6f3] p-3 text-xs text-[#34483e]">
        <p className="font-semibold text-[#173d30]">
          Allocated to batch costing ({log.allocationMethod.replace(/_/g, " ")})
        </p>
        <ul className="mt-1.5 space-y-1">
          {log.allocations.map((a) => (
            <li key={a.batchId}>
              <strong>{a.batchCode}</strong>: {a.sharePercent}% ·{" "}
              {formatNumber(a.allocatedLiters, 3)} L ·{" "}
              {formatPkr(a.allocatedCostPkr)} ({a.dieselRef})
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (!eligible.length) {
    return (
      <p className="mt-2 text-xs text-[#657a70]">
        No open batches available for diesel cost allocation.
      </p>
    );
  }

  const toggleBatch = (id: string) => {
    if (method === "single_batch") {
      setSelectedIds([id]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleAllocate = async () => {
    if (!selectedIds.length || busy) return;
    setBusy(true);
    setStatusMsg("");
    try {
      await api.post(`/api/v1/farms/${farmId}/power/diesel/${log.id}/allocate`, {
        requestId: crypto.randomUUID(),
        method,
        batches: selectedIds.map((batchId) => ({
          batchId,
          ...(method === "custom_percentage"
            ? { percent: Number(customPct[batchId] ?? "0") }
            : {}),
        })),
      });
      await onAllocated();
      setStatusMsg("Allocated to batch costing.");
    } catch (err) {
      setStatusMsg(
        err instanceof ApiError
          ? err.message
          : "Could not allocate diesel cost.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="mt-3 rounded-lg border border-[#e2ebe3] p-3">
      <summary className="cursor-pointer text-xs font-semibold text-[#24684d]">
        Allocate to batch costing
      </summary>
      <div className="mt-3 space-y-3 text-xs">
        <label className="block">
          Allocation method
          <select
            value={method}
            onChange={(e) => {
              const next = e.target.value as typeof method;
              setMethod(next);
              if (next === "single_batch" && selectedIds.length > 1) {
                setSelectedIds([selectedIds[0]]);
              }
            }}
          >
            <option value="single_batch">Single batch (100%)</option>
            <option value="equal_split">Equal split across selected batches</option>
            <option value="bird_count_weighted">
              Live bird-count weighted split
            </option>
            <option value="custom_percentage">Custom percentage split</option>
          </select>
        </label>

        <div className="space-y-1.5">
          <p className="font-semibold text-[#173d30]">Select batches</p>
          {eligible.map((b) => {
            const checked = selectedIds.includes(b.id);
            return (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f3f6f3] px-3 py-2"
              >
                <label className="flex items-center gap-2 font-normal">
                  <input
                    type={method === "single_batch" ? "radio" : "checkbox"}
                    name={`alloc-${log.id}`}
                    checked={checked}
                    onChange={() => toggleBatch(b.id)}
                  />
                  <span>
                    {b.code} ({b.status} · {b.live_birds} live birds)
                  </span>
                </label>
                {method === "custom_percentage" && checked && (
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="100"
                    placeholder="%"
                    aria-label={`Percentage for ${b.code}`}
                    value={customPct[b.id] ?? ""}
                    onChange={(e) =>
                      setCustomPct((prev) => ({
                        ...prev,
                        [b.id]: e.target.value,
                      }))
                    }
                    className="w-24"
                  />
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={busy || !selectedIds.length}
          onClick={() => void handleAllocate()}
          className="sf-btn-primary rounded-lg px-4 py-2 text-xs"
        >
          {busy ? "Allocating…" : "Confirm allocation"}
        </button>
        {statusMsg && (
          <p role="status" className="text-xs font-medium text-[#173d30]">
            {statusMsg}
          </p>
        )}
      </div>
    </details>
  );
}

function PowerWorkspace({ view }: { view: PowerView }) {
  const params = useSearchParams();
  const { user } = useAuth();
  const client = useQueryClient();

  const farms =
    user?.memberships.filter(
      (m) => m.role === "FARM_OWNER" || m.role === "FARM_MANAGER",
    ) ?? [];
  const [selectedFarm, setSelectedFarm] = useState(params.get("farm") ?? "");
  const farm = farms.find((m) => m.farmId === selectedFarm) ?? farms[0];
  const farmId = farm?.farmId ?? "";
  const isOwner = farm?.role === "FARM_OWNER";

  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [meterReqId, setMeterReqId] = useState(() => crypto.randomUUID());
  const [dieselReqId, setDieselReqId] = useState(() => crypto.randomUUID());

  const queryParams = new URLSearchParams({
    page: String(page),
    limit: "20",
  });
  if (source) queryParams.set("source", source);
  if (from) queryParams.set("from", new Date(from).toISOString());
  if (to) queryParams.set("to", new Date(to).toISOString());
  const qs = "?" + queryParams.toString();

  const overview = usePower<PowerOverviewResponse>(
    farmId,
    "overview" + qs,
    view === "overview",
  );
  const outages = usePower<OutagesResponse>(
    farmId,
    "outages" + qs,
    view === "outages",
  );
  const generator = usePower<GeneratorResponse>(
    farmId,
    "generator" + qs,
    view === "generator",
  );
  const sessions = usePower<{
    rows: GeneratorSessionRow[];
    total: number;
    page: number;
    limit: number;
  }>(farmId, "sessions" + qs, view === "runtime");
  const diesel = usePower<DieselResponse>(
    farmId,
    "diesel" + qs,
    view === "diesel" && isOwner,
  );
  const analytics = usePower<PowerAnalyticsResponse>(
    farmId,
    "analytics" + qs,
    view === "analytics",
  );

  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["power"] }),
      client.invalidateQueries({ queryKey: ["finance"] }),
    ]);

  const visibleTabs = (Object.entries(powerTitles) as [PowerView, string][]).filter(
    ([k]) => k !== "diesel" || isOwner,
  );

  const activeQuery =
    view === "overview"
      ? overview
      : view === "outages"
        ? outages
        : view === "generator"
          ? generator
          : view === "runtime"
            ? sessions
            : view === "diesel"
              ? diesel
              : analytics;

  const total =
    view === "outages"
      ? outages.data?.total
      : view === "runtime"
        ? sessions.data?.total
        : view === "diesel"
          ? diesel.data?.total
          : 0;

  return (
    <AppShell
      eyebrow="POWER & GENERATOR"
      pageTitle={powerTitles[view]}
      subtitle={farm?.farmName}
    >
      <div className="sf-panel sf-management-form mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label>
            Farm
            <select
              value={farmId}
              onChange={(e) => {
                setSelectedFarm(e.target.value);
                setPage(1);
              }}
            >
              {farms.map((f) => (
                <option key={f.farmId} value={f.farmId}>
                  {f.farmName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Data source
            <select
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All sources</option>
              <option value="physical">Physical sensors</option>
              <option value="simulator">Simulator data</option>
            </select>
          </label>
          <label>
            From
            <input
              type="datetime-local"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            Until
            <input
              type="datetime-local"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <p className="mt-2 text-xs text-[#657a70]">
          Missing telemetry is shown as stale or unknown and is never treated as
          a confirmed electricity outage.
        </p>
      </div>

      <nav aria-label="Power monitoring views" className="mb-5 flex flex-wrap gap-2">
        {visibleTabs.map(([key, title]) => (
          <Link
            key={key}
            aria-current={view === key ? "page" : undefined}
            href={`/power/${key}?farm=${farmId}`}
            className={
              "inline-block rounded-lg px-3.5 py-2 text-sm font-semibold " +
              (view === key
                ? "bg-[#24684d] text-white"
                : "sf-card text-[#34483e] hover:bg-[#e5f2e8]")
            }
          >
            {title}
          </Link>
        ))}
      </nav>

      {!farm ? (
        <p className="sf-panel">No assigned farms.</p>
      ) : activeQuery.isError ? (
        <p role="alert" className="sf-panel">
          Could not load power monitoring records.{" "}
          <button onClick={() => void activeQuery.refetch()}>Try again</button>
        </p>
      ) : activeQuery.isPending ? (
        <p className="sf-panel">Loading power monitoring records…</p>
      ) : (
        <>
          {view === "overview" && overview.data && (
            <>
              <div className="sf-summary-banner mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#34483e]">Main electricity</p>
                  <p className="mt-1">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(overview.data.mainSupply.status)}`}
                    >
                      {statusLabel(overview.data.mainSupply.status)}
                    </span>
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {overview.data.mainSupply.latestAmps == null
                      ? "—"
                      : `${formatNumber(overview.data.mainSupply.latestAmps)} A`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Standby generator</p>
                  <p className="mt-1">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(overview.data.generator.status)}`}
                    >
                      {statusLabel(overview.data.generator.status)}
                    </span>
                  </p>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {overview.data.generator.latestAmps == null
                      ? "—"
                      : `${formatNumber(overview.data.generator.latestAmps)} A`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Outages (24h / 7d / 30d)</p>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {overview.data.mainSupply.outages24hCount} today
                  </p>
                  <p className="mt-1 text-xs text-[#34483e]">
                    {formatNumber(overview.data.mainSupply.outage24hMinutes, 1)}m /{" "}
                    {formatNumber(overview.data.mainSupply.outage7dMinutes, 1)}m /{" "}
                    {formatNumber(overview.data.mainSupply.outage30dMinutes, 1)}m
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Generator runtime &amp; est. diesel</p>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {formatNumber(overview.data.generator.cumulativeRuntimeHours)} h
                  </p>
                  <p className="mt-1 text-xs text-[#34483e]">
                    Est. {formatNumber(overview.data.generator.estimatedDieselLiters)} L
                    {isOwner && overview.data.financials
                      ? ` · Actual ${formatPkr(overview.data.financials.actualDieselCostPkr)}`
                      : ""}
                  </p>
                </div>
              </div>

              <section className="sf-panel">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="!mb-0">Power current sensors</h2>
                  {isOwner && (
                    <Link
                      className="text-sm font-medium text-[#24684d] underline"
                      href={`/environment/nodes?farm=${farmId}`}
                    >
                      Register main or generator sensor
                    </Link>
                  )}
                </div>
                {!overview.data.nodes.length ? (
                  <p className="text-sm text-[#657a70]">
                    No main electricity or generator current sensors are
                    registered for this farm yet.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {overview.data.nodes.map((n) => (
                      <article
                        key={n.id}
                        className="rounded-xl border border-[#e2ebe3] p-4"
                      >
                        <p className="text-xs uppercase tracking-wide text-[#657a70]">
                          {n.shedName} ·{" "}
                          {n.source === "simulator"
                            ? "Simulator data"
                            : "Physical sensor"}
                        </p>
                        <h3 className="mt-1 font-bold text-[#173d30]">{n.name}</h3>
                        <p className="mt-2 text-2xl font-bold text-[#173d30]">
                          {n.latestAmps == null ? "—" : `${formatNumber(n.latestAmps)} A`}
                        </p>
                        <p className="mt-2">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(n.status)}`}
                          >
                            {statusLabel(n.status)}
                          </span>
                        </p>
                        <p className="mt-2 text-xs text-[#657a70]">
                          Measured: {formatStamp(n.latestMeasuredAt)}
                        </p>
                        <p className="text-xs text-[#657a70]">
                          Received: {formatStamp(n.latestReceivedAt)}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              <section className="sf-panel">
                <h2>Thresholds, debounce &amp; diesel rate</h2>
                <SaveForm
                  key={JSON.stringify(overview.data.config)}
                  submit="Save power settings"
                  refresh={refresh}
                  action={(d) =>
                    api.patch(`/api/v1/farms/${farmId}/power/config`, {
                      mainOnThresholdAmps: Number(d.get("mainOn")),
                      mainOffThresholdAmps: Number(d.get("mainOff")),
                      mainDebounceSamples: Number(d.get("mainDebounce")),
                      generatorOnThresholdAmps: Number(d.get("genOn")),
                      generatorOffThresholdAmps: Number(d.get("genOff")),
                      generatorDebounceSamples: Number(d.get("genDebounce")),
                      staleTimeoutSeconds: Number(d.get("staleSeconds")),
                      dieselRateLph: Number(d.get("dieselRate")),
                      defaultDieselPricePkr: Number(d.get("dieselPrice")),
                    })
                  }
                >
                  <label>
                    Main on threshold (A)
                    <input
                      type="number"
                      step="0.1"
                      name="mainOn"
                      defaultValue={overview.data.config.mainOnThresholdAmps}
                      required
                    />
                  </label>
                  <label>
                    Main off threshold (A)
                    <input
                      type="number"
                      step="0.1"
                      name="mainOff"
                      defaultValue={overview.data.config.mainOffThresholdAmps}
                      required
                    />
                  </label>
                  <label>
                    Main debounce samples
                    <input
                      type="number"
                      min="1"
                      max="20"
                      name="mainDebounce"
                      defaultValue={overview.data.config.mainDebounceSamples}
                      required
                    />
                  </label>
                  <label>
                    Generator on threshold (A)
                    <input
                      type="number"
                      step="0.1"
                      name="genOn"
                      defaultValue={overview.data.config.generatorOnThresholdAmps}
                      required
                    />
                  </label>
                  <label>
                    Generator off threshold (A)
                    <input
                      type="number"
                      step="0.1"
                      name="genOff"
                      defaultValue={overview.data.config.generatorOffThresholdAmps}
                      required
                    />
                  </label>
                  <label>
                    Generator debounce samples
                    <input
                      type="number"
                      min="1"
                      max="20"
                      name="genDebounce"
                      defaultValue={overview.data.config.generatorDebounceSamples}
                      required
                    />
                  </label>
                  <label>
                    Stale timeout (seconds)
                    <input
                      type="number"
                      min="30"
                      max="86400"
                      name="staleSeconds"
                      defaultValue={overview.data.config.staleTimeoutSeconds}
                      required
                    />
                  </label>
                  <label>
                    Estimated diesel rate (L/h)
                    <input
                      type="number"
                      step="0.1"
                      min="0.01"
                      name="dieselRate"
                      defaultValue={overview.data.config.dieselRateLph}
                      required
                    />
                  </label>
                  <label>
                    Default diesel price (PKR/L)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      name="dieselPrice"
                      defaultValue={overview.data.config.defaultDieselPricePkr}
                      required
                    />
                  </label>
                </SaveForm>
              </section>
            </>
          )}

          {view === "outages" && outages.data && (
            <>
              <div className="sf-summary-banner mb-5 grid gap-4 p-5 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#34483e]">Confirmed outages</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {outages.data.total}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Total outage duration</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(outages.data.totalOutageMinutes, 1)} min
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Measured availability</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(outages.data.availabilityPercent)}%
                  </p>
                </div>
              </div>
              <section className="sf-panel">
                <h2>Electricity outage log</h2>
                <ResponsiveList
                  headers={[
                    "Sensor",
                    "Source",
                    "Outage started",
                    "Power restored",
                    "Duration",
                  ]}
                  rows={outages.data.rows.map((o) => ({
                    id: o.id,
                    cells: [
                      o.node_name,
                      o.source === "simulator" ? "Simulator data" : "Physical sensor",
                      formatStamp(o.started_at),
                      o.ended_at ? formatStamp(o.ended_at) : "Ongoing outage",
                      formatDuration(o.duration_seconds),
                    ],
                  }))}
                  empty="No confirmed electricity outages in this time range."
                />
              </section>
            </>
          )}

          {view === "generator" && generator.data && (
            <>
              <div className="sf-summary-banner mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#34483e]">Generator state</p>
                  <p className="mt-1">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass(generator.data.generator.status)}`}
                    >
                      {statusLabel(generator.data.generator.status)}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Daily / Weekly / Monthly</p>
                  <p className="mt-1 text-lg font-bold text-[#173d30]">
                    {formatNumber(generator.data.generator.runtimeDailyHours)}h /{" "}
                    {formatNumber(generator.data.generator.runtimeWeeklyHours)}h /{" "}
                    {formatNumber(generator.data.generator.runtimeMonthlyHours)}h
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Cumulative calculated runtime</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(generator.data.generator.cumulativeRuntimeHours)} h
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Estimated diesel (calculated)</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(generator.data.generator.estimatedDieselLiters)} L
                  </p>
                  <p className="text-xs text-[#34483e]">
                    Rate: {generator.data.config.dieselRateLph} L/h
                  </p>
                </div>
              </div>

              <section className="sf-panel">
                <h2>Measured hour-meter vs. calculated runtime</h2>
                <ResponsiveList
                  headers={[
                    "Generator sensor",
                    "Readings",
                    "Measured delta (h)",
                    "Calculated runtime (h)",
                    "Difference (h)",
                    "Error (%)",
                  ]}
                  rows={generator.data.comparisons.map((c) => ({
                    id: c.nodeId,
                    cells: [
                      c.nodeName,
                      c.readingCount,
                      formatNumber(c.measuredDeltaHours),
                      formatNumber(c.calculatedRuntimeHours),
                      formatNumber(c.differenceHours),
                      c.percentError == null
                        ? "—"
                        : `${formatNumber(c.percentError)}%`,
                    ],
                  }))}
                  empty="Register a generator sensor and record at least two manual hour-meter readings to compare."
                />
              </section>

              <section className="sf-panel">
                <h2>Record manual hour-meter reading</h2>
                {!generator.data.nodes.length ? (
                  <p className="text-sm text-[#657a70]">
                    Register a generator current sensor first before entering
                    hour-meter readings.
                  </p>
                ) : (
                  <SaveForm
                    submit="Save hour-meter reading"
                    refresh={refresh}
                    action={async (d) => {
                      await api.post(`/api/v1/farms/${farmId}/power/hour-meters`, {
                        requestId: meterReqId,
                        nodeId: d.get("nodeId"),
                        recordedAt: new Date(
                          String(d.get("recordedAt")),
                        ).toISOString(),
                        meterHours: Number(d.get("meterHours")),
                        notes: String(d.get("notes") ?? ""),
                      });
                      setMeterReqId(crypto.randomUUID());
                    }}
                  >
                    <label>
                      Generator sensor
                      <select name="nodeId" required>
                        {generator.data.nodes.map((n) => (
                          <option key={n.id} value={n.id}>
                            {n.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Reading timestamp
                      <input type="datetime-local" name="recordedAt" required />
                    </label>
                    <label>
                      Hour-meter value (hours)
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        name="meterHours"
                        required
                      />
                    </label>
                    <Field label="Notes" name="notes" min={0} max={1000} />
                  </SaveForm>
                )}
              </section>

              <section className="sf-panel">
                <h2>Manual hour-meter history</h2>
                <ResponsiveList
                  headers={["Sensor", "Recorded at", "Meter hours", "Recorded by", "Notes"]}
                  rows={generator.data.hourMeters.map((m) => ({
                    id: m.id,
                    cells: [
                      m.node_name,
                      formatStamp(m.recorded_at),
                      `${formatNumber(m.meter_hours)} h`,
                      m.actor_name,
                      m.notes || "—",
                    ],
                  }))}
                  empty="No manual hour-meter readings recorded yet."
                />
              </section>
            </>
          )}

          {view === "runtime" && sessions.data && (
            <section className="sf-panel">
              <h2>Generator operating sessions</h2>
              <ResponsiveList
                headers={[
                  "Sensor",
                  "Source",
                  "Started",
                  "Stopped",
                  "Duration",
                  "Est. diesel (L)",
                  ...(isOwner ? ["Est. cost (PKR)"] : []),
                ]}
                rows={sessions.data.rows.map((s) => ({
                  id: s.id,
                  cells: [
                    s.nodeName,
                    s.source === "simulator" ? "Simulator data" : "Physical sensor",
                    formatStamp(s.startedAt),
                    s.endedAt ? formatStamp(s.endedAt) : "Running",
                    formatDuration(s.durationSeconds),
                    formatNumber(s.estimatedDieselLiters, 3),
                    ...(isOwner ? [formatPkr(s.estimatedCostPkr)] : []),
                  ],
                }))}
                empty="No generator operating sessions recorded in this range."
              />
            </section>
          )}

          {view === "diesel" && isOwner && diesel.data && (
            <>
              <div className="sf-summary-banner mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#34483e]">Estimated diesel (from runtime)</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(diesel.data.summary.estimatedLiters, 2)} L
                  </p>
                  <p className="text-xs text-[#34483e]">
                    Est. {formatPkr(diesel.data.summary.estimatedCostPkr)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Actual measured diesel</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {formatNumber(diesel.data.summary.actualLiters, 2)} L
                  </p>
                  <p className="text-xs text-[#34483e]">
                    Actual {formatPkr(diesel.data.summary.actualCostPkr)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Estimation difference</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {diesel.data.summary.estimationErrorLiters == null
                      ? "—"
                      : `${formatNumber(diesel.data.summary.estimationErrorLiters, 2)} L`}
                  </p>
                  <p className="text-xs text-[#34483e]">
                    {diesel.data.summary.estimationErrorPercent == null
                      ? "Awaiting actual logs"
                      : `${formatNumber(diesel.data.summary.estimationErrorPercent)}% abs error`}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Configured rate</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {diesel.data.summary.dieselRateLph} L/h
                  </p>
                  <p className="text-xs text-[#34483e]">
                    Default {formatPkr(diesel.data.summary.defaultDieselPricePkr)}/L
                  </p>
                </div>
              </div>

              <section className="sf-panel">
                <h2>Record actual diesel consumption</h2>
                <SaveForm
                  submit="Save diesel record"
                  refresh={refresh}
                  action={async (d) => {
                    await api.post(`/api/v1/farms/${farmId}/power/diesel`, {
                      requestId: dieselReqId,
                      day: String(d.get("day")),
                      actualLiters: Number(d.get("actualLiters")),
                      unitPricePkr: Number(d.get("unitPricePkr")),
                      totalCostPkr: Number(d.get("totalCostPkr")),
                      notes: String(d.get("notes")),
                    });
                    setDieselReqId(crypto.randomUUID());
                  }}
                >
                  <label>
                    Date
                    <input
                      type="date"
                      name="day"
                      defaultValue={new Date().toISOString().slice(0, 10)}
                      required
                    />
                  </label>
                  <label>
                    Actual liters
                    <input
                      type="number"
                      step="0.001"
                      min="0.001"
                      name="actualLiters"
                      required
                    />
                  </label>
                  <label>
                    Price per liter (PKR)
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      name="unitPricePkr"
                      defaultValue={diesel.data.summary.defaultDieselPricePkr}
                      required
                    />
                  </label>
                  <label>
                    Total receipt cost (PKR)
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      name="totalCostPkr"
                      required
                    />
                  </label>
                  <Field label="Receipt / supplier notes" name="notes" max={1000} />
                </SaveForm>
              </section>

              <section className="sf-panel">
                <h2>Actual diesel records &amp; batch costing allocation</h2>
                {!diesel.data.rows.length ? (
                  <p className="text-sm text-[#657a70]">
                    No actual diesel consumption records entered yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {diesel.data.rows.map((log) => (
                      <article
                        key={log.id}
                        className="rounded-xl border border-[#e2ebe3] p-4"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-bold text-[#173d30]">
                            {log.day} · {formatNumber(log.actualLiters, 3)} L ·{" "}
                            {formatPkr(log.totalCostPkr)}
                          </h3>
                          <span className="text-xs text-[#657a70]">
                            {formatPkr(log.unitPricePkr)}/L · Recorded by{" "}
                            {log.actorName}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-[#34483e]">{log.notes}</p>
                        <AllocateForm
                          farmId={farmId}
                          log={log}
                          batches={diesel.data.batches}
                          onAllocated={refresh}
                        />
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {view === "analytics" && analytics.data && (
            <>
              <section className="sf-panel">
                <h2>Daily outages &amp; generator runtime</h2>
                <p className="mb-3 text-xs text-[#657a70]">
                  Software/simulator records are clearly labeled. Physical
                  partner-farm research targets remain unmeasured until field
                  trials are conducted.
                </p>
                {!analytics.data.dailySeries.length ? (
                  <p className="text-sm text-[#657a70]">
                    No daily outage or generator runtime data in this period.
                  </p>
                ) : (
                  <div className="h-72 min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analytics.data.dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="day" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="outageMinutes"
                          name="Outage minutes"
                          fill="#b45309"
                        />
                        <Bar
                          dataKey="runtimeHours"
                          name="Generator runtime (h)"
                          fill="#24684d"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="sf-panel">
                <h2>Power telemetry completeness &amp; duplicates</h2>
                <ResponsiveList
                  headers={[
                    "Sensor",
                    "Type & source",
                    "Expected",
                    "Received",
                    "Missing",
                    "Completeness",
                    "Duplicates",
                    "Clock flags",
                  ]}
                  rows={analytics.data.telemetryReliability.map((r) => ({
                    id: r.id,
                    cells: [
                      r.name,
                      `${r.type} · ${r.source}`,
                      formatNumber(r.expected, 0),
                      formatNumber(r.received_slots, 0),
                      formatNumber(r.missing, 0),
                      r.completeness == null
                        ? "—"
                        : `${formatNumber(r.completeness)}%`,
                      r.duplicate_count,
                      r.clock_discrepancies,
                    ],
                  }))}
                  empty="No power current sensors registered for this farm."
                />
              </section>

              {isOwner && analytics.data.dieselAccuracy && (
                <section className="sf-panel">
                  <h2>Diesel estimation vs. actual accuracy (Owner only)</h2>
                  <dl className="grid gap-4 sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-[#657a70]">Estimated liters</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {formatNumber(analytics.data.dieselAccuracy.estimatedLiters, 2)} L
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Actual liters</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {formatNumber(analytics.data.dieselAccuracy.actualLiters, 2)} L
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Error (L / %)</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {analytics.data.dieselAccuracy.errorLiters == null
                          ? "—"
                          : `${formatNumber(analytics.data.dieselAccuracy.errorLiters, 2)} L (${formatNumber(analytics.data.dieselAccuracy.errorPercent)}%)`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Recorded diesel cost</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {formatPkr(analytics.data.dieselAccuracy.actualCostPkr)}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}
            </>
          )}

          {(total ?? 0) > 20 && (
            <div className="my-4 flex items-center gap-4 text-sm">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>Page {page}</span>
              <button
                type="button"
                disabled={page * 20 >= (total ?? 0)}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}

export function PowerPage({
  view,
  ownerOnly = false,
}: {
  view: PowerView;
  ownerOnly?: boolean;
}) {
  return (
    <RequireAuth
      allowedRoles={ownerOnly ? ["FARM_OWNER"] : ["FARM_OWNER", "FARM_MANAGER"]}
    >
      <Suspense fallback={<p>Loading power monitoring…</p>}>
        <PowerWorkspace view={view} />
      </Suspense>
    </RequireAuth>
  );
}
