"use client";
import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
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
import { useHeatStress } from "./summary";
import {
  fmtNum,
  fmtTime,
  heatStressTitles,
  riskBadgeClass,
  type HeatStressForecastsResponse,
  type HeatStressHistoryResponse,
  type HeatStressOverviewResponse,
  type HeatStressView,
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
  if (!rows.length) return <p className="text-sm text-[#657a70]">{empty}</p>;
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <dl
          key={r.id}
          className="grid gap-3 rounded-xl border border-[#e2ebe3] p-4 md:grid-cols-3 lg:grid-cols-4"
        >
          {headers.map((h, i) => (
            <div key={h} className="flex min-w-0 justify-between gap-3 md:block">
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

function HeatStressWorkspace({ view }: { view: HeatStressView }) {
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

  const [selectedShed, setSelectedShed] = useState(params.get("shed") ?? "");
  const [riskFilter, setRiskFilter] = useState("");
  const [page, setPage] = useState(1);
  const [evalBusy, setEvalBusy] = useState<string | null>(null);
  const [evalMsg, setEvalMsg] = useState("");

  const overview = useHeatStress<HeatStressOverviewResponse>(
    farmId,
    "overview",
    true,
  );

  const activeShedId =
    selectedShed || overview.data?.sheds[0]?.shedId || "";
  const activeShed = overview.data?.sheds.find(
    (s) => s.shedId === activeShedId,
  );

  const qs = new URLSearchParams({ page: String(page), limit: "20" });
  if (selectedShed) qs.set("shedId", selectedShed);
  if (riskFilter) qs.set("riskLevel", riskFilter);

  const forecasts = useHeatStress<HeatStressForecastsResponse>(
    farmId,
    "forecasts?" + qs.toString(),
    view === "forecasts",
  );
  const history = useHeatStress<HeatStressHistoryResponse>(
    farmId,
    "history?" + qs.toString(),
    view === "history",
  );

  const refresh = () =>
    client.invalidateQueries({ queryKey: ["heat-stress"] });

  const runEvaluate = async (shedId: string) => {
    if (!farmId || evalBusy) return;
    setEvalBusy(shedId);
    setEvalMsg("");
    try {
      await api.post(
        `/api/v1/farms/${farmId}/heat-stress/sheds/${shedId}/evaluate`,
        {},
      );
      await refresh();
      setEvalMsg("Assessment and 1–3 hour forecasts updated.");
    } catch (err) {
      setEvalMsg(
        err instanceof ApiError
          ? err.message
          : "Could not run environmental assessment.",
      );
    } finally {
      setEvalBusy(null);
    }
  };

  const activeQuery =
    view === "forecasts"
      ? forecasts
      : view === "history"
        ? history
        : overview;

  const total =
    view === "forecasts"
      ? forecasts.data?.total
      : view === "history"
        ? history.data?.total
        : 0;

  const chartData = activeShed?.forecasts.length
    ? [
        {
          label: "Now",
          predicted: activeShed.forecasts[0].current_temp_c,
          baseline: activeShed.forecasts[0].current_temp_c,
        },
        ...activeShed.forecasts.map((f) => ({
          label: `+${f.horizon_hours}h`,
          predicted: f.predicted_temp_c,
          baseline: f.baseline_temp_c,
        })),
      ]
    : [];

  return (
    <AppShell
      eyebrow="HEAT-STRESS & FORECASTING"
      pageTitle={heatStressTitles[view]}
      subtitle={farm?.farmName}
    >
      <div className="sf-panel sf-management-form mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Farm
            <select
              value={farmId}
              onChange={(e) => {
                setSelectedFarm(e.target.value);
                setSelectedShed("");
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
            Shed
            <select
              value={selectedShed}
              onChange={(e) => {
                setSelectedShed(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All sheds</option>
              {overview.data?.sheds.map((s) => (
                <option key={s.shedId} value={s.shedId}>
                  {s.shedName}
                </option>
              ))}
            </select>
          </label>
          {view === "history" && (
            <label>
              Risk level
              <select
                value={riskFilter}
                onChange={(e) => {
                  setRiskFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All levels</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
                <option value="Unknown">Unknown</option>
              </select>
            </label>
          )}
        </div>
        {overview.data && (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-[#657a70]">
            <span>
              <strong>Model:</strong>{" "}
              {overview.data.modelStatus.available
                ? `${overview.data.modelStatus.modelVersion} (Historical S1_Dataset.csv; partner-farm validation pending)`
                : "Persistence baseline fallback (AI service offline)"}
            </span>
            <span>·</span>
            <span>
              <strong>Outside weather:</strong>{" "}
              {overview.data.weather.available
                ? `${fmtNum(overview.data.weather.outsideTempC)} °C (${overview.data.weather.source}${overview.data.weather.stale ? ", stale" : ""})`
                : "Unavailable"}
            </span>
          </div>
        )}
      </div>

      <nav aria-label="Heat-stress views" className="mb-5 flex flex-wrap gap-2">
        {(Object.entries(heatStressTitles) as [HeatStressView, string][]).map(
          ([key, title]) => (
            <Link
              key={key}
              aria-current={view === key ? "page" : undefined}
              href={`/heat-stress/${key}?farm=${farmId}${selectedShed ? "&shed=" + selectedShed : ""}`}
              className={
                "inline-block rounded-lg px-3.5 py-2 text-sm font-semibold " +
                (view === key
                  ? "bg-[#24684d] text-white"
                  : "sf-card text-[#34483e] hover:bg-[#e5f2e8]")
              }
            >
              {title}
            </Link>
          ),
        )}
      </nav>

      {evalMsg && (
        <p role="status" className="sf-panel text-sm font-medium text-[#173d30]">
          {evalMsg}
        </p>
      )}

      {!farm ? (
        <p className="sf-panel">No assigned farms.</p>
      ) : activeQuery.isError ? (
        <p role="alert" className="sf-panel">
          Could not load heat-stress records.{" "}
          <button onClick={() => void activeQuery.refetch()}>Try again</button>
        </p>
      ) : activeQuery.isPending ? (
        <p className="sf-panel">Loading heat-stress records…</p>
      ) : (
        <>
          {view === "overview" && overview.data && (
            <>
              <div className="sf-summary-banner mb-5 grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs text-[#34483e]">High risk sheds</p>
                  <p className="mt-1 text-2xl font-bold text-[#991b1b]">
                    {overview.data.counts.High}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Medium risk sheds</p>
                  <p className="mt-1 text-2xl font-bold text-[#92400e]">
                    {overview.data.counts.Medium}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Low risk sheds</p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {overview.data.counts.Low}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#34483e]">Unknown / stale sheds</p>
                  <p className="mt-1 text-2xl font-bold text-[#475569]">
                    {overview.data.counts.Unknown}
                  </p>
                </div>
              </div>

              <section className="sf-panel">
                <h2>Shed heat-stress status</h2>
                {!overview.data.sheds.length ? (
                  <p className="text-sm text-[#657a70]">
                    No active sheds found in this farm.
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {overview.data.sheds.map((s) => (
                      <article
                        key={s.shedId}
                        className="rounded-xl border border-[#e2ebe3] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-bold text-[#173d30]">
                            {s.shedName}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClass(s.riskLevel)}`}
                          >
                            {s.riskLevel} risk
                          </span>
                        </div>
                        <p className="mt-2 text-2xl font-bold text-[#173d30]">
                          {s.temperatureC == null
                            ? "—"
                            : `${fmtNum(s.temperatureC)} °C`}
                          <span className="ml-2 text-sm font-normal text-[#657a70]">
                            RH {fmtNum(s.humidityRh)}% · THI {fmtNum(s.thi)}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-[#657a70]">
                          {s.breed}
                          {s.broilerAgeDays != null
                            ? ` · Day ${s.broilerAgeDays}`
                            : " · Age unknown"}
                          {s.targetTempMinC != null
                            ? ` · Target ${s.targetTempMinC}–${s.targetTempMaxC}°C`
                            : ""}
                        </p>
                        <p className="mt-2 text-xs text-[#34483e]">
                          {s.explanation}
                        </p>
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            disabled={evalBusy === s.shedId}
                            onClick={() => void runEvaluate(s.shedId)}
                            className="sf-btn-primary rounded-lg px-3 py-1.5 text-xs"
                          >
                            {evalBusy === s.shedId
                              ? "Evaluating…"
                              : "Run assessment & forecast"}
                          </button>
                          <Link
                            className="text-xs font-medium text-[#24684d] underline"
                            href={`/heat-stress/shed?farm=${farmId}&shed=${s.shedId}`}
                          >
                            View details
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {view === "shed" && overview.data && (
            <section className="sf-panel">
              {!activeShed ? (
                <p className="text-sm text-[#657a70]">
                  Select a shed to view its detailed risk assessment.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="!mb-1">{activeShed.shedName}</h2>
                      <p className="text-xs text-[#657a70]">
                        Last assessed: {fmtTime(activeShed.assessedAt)} ·{" "}
                        {activeShed.breed}
                        {activeShed.broilerAgeDays != null
                          ? ` · Day ${activeShed.broilerAgeDays}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${riskBadgeClass(activeShed.riskLevel)}`}
                      >
                        {activeShed.riskLevel} risk
                      </span>
                      <button
                        type="button"
                        disabled={evalBusy === activeShed.shedId}
                        onClick={() => void runEvaluate(activeShed.shedId)}
                        className="sf-btn-primary rounded-lg px-3 py-1.5 text-xs"
                      >
                        {evalBusy === activeShed.shedId
                          ? "Evaluating…"
                          : "Refresh assessment"}
                      </button>
                    </div>
                  </div>

                  <dl className="my-4 grid gap-4 rounded-xl bg-[#f3f6f3] p-4 sm:grid-cols-3 lg:grid-cols-6">
                    <div>
                      <dt className="text-xs text-[#657a70]">Temperature</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {fmtNum(activeShed.temperatureC)} °C
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Humidity</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {fmtNum(activeShed.humidityRh)} %
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Broiler THI</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {fmtNum(activeShed.thi)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Target range</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {activeShed.targetTempMinC ?? "—"}–
                        {activeShed.targetTempMaxC ?? "—"} °C
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">Ammonia</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {fmtNum(activeShed.ammoniaPpm)} ppm
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-[#657a70]">CO₂</dt>
                      <dd className="text-lg font-bold text-[#173d30]">
                        {fmtNum(activeShed.co2Ppm, 0)} ppm
                      </dd>
                    </div>
                  </dl>

                  <p className="text-sm text-[#34483e]">
                    <strong>Explanation:</strong> {activeShed.explanation}
                    {activeShed.hysteresisApplied
                      ? " (Hysteresis band active to prevent rapid oscillation.)"
                      : ""}
                  </p>
                </>
              )}
            </section>
          )}

          {view === "forecasts" && forecasts.data && (
            <>
              <section className="sf-panel">
                <h2>
                  1–3 hour temperature forecast
                  {activeShed ? ` · ${activeShed.shedName}` : ""}
                </h2>
                <p className="mb-3 text-xs text-[#657a70]">
                  {forecasts.data.modelStatus.message} Persistence baseline is
                  always shown separately for transparent comparison.
                </p>
                {!chartData.length ? (
                  <p className="text-sm text-[#657a70]">
                    No forecasts stored for the selected shed yet. Run an
                    assessment from Heat-stress overview.
                  </p>
                ) : (
                  <div className="h-72 min-w-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="label" />
                        <YAxis unit="°C" />
                        <Tooltip />
                        <Legend />
                        {activeShed?.targetTempMaxC != null && (
                          <ReferenceLine
                            y={activeShed.targetTempMaxC}
                            stroke="#b45309"
                            strokeDasharray="4 4"
                            label="Target max"
                          />
                        )}
                        <Line
                          type="monotone"
                          dataKey="predicted"
                          name="Forecast (°C)"
                          stroke="#24684d"
                          strokeWidth={2.5}
                          dot={{ r: 4 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="baseline"
                          name="Persistence baseline (°C)"
                          stroke="#64748b"
                          strokeDasharray="5 5"
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              <section className="sf-panel">
                <h2>Forecast history</h2>
                <ResponsiveList
                  headers={[
                    "Shed",
                    "Horizon",
                    "Predicted / Baseline",
                    "Breach warning",
                    "Model & version",
                    "Weather source",
                    "Predicted at",
                  ]}
                  rows={forecasts.data.rows.map((f, idx) => ({
                    id: f.id ?? String(idx),
                    cells: [
                      f.shed_name ?? f.shed_id,
                      `+${f.horizon_hours}h`,
                      `${fmtNum(f.predicted_temp_c)} °C / ${fmtNum(f.baseline_temp_c)} °C`,
                      f.predicted_breach ? "Predicted breach" : "Within limit",
                      `${f.model_type === "trained_ai" ? "Trained AI" : "Persistence baseline"} (${f.model_version})`,
                      f.weather_source,
                      fmtTime(f.predicted_at),
                    ],
                  }))}
                  empty="No forecast records yet."
                />
              </section>
            </>
          )}

          {view === "ventilation" && overview.data && (
            <section className="sf-panel">
              <h2>Advisory ventilation recommendations</h2>
              <p className="mb-4 text-xs text-[#657a70]">
                All recommendations are advisory inspection actions only.
                Automatic fan, heater, and cooling-pad actuation is disabled on
                production farms.
              </p>
              <div className="space-y-4">
                {overview.data.sheds.map((s) => (
                  <article
                    key={s.shedId}
                    className="rounded-xl border border-[#e2ebe3] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-[#173d30]">{s.shedName}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${riskBadgeClass(s.riskLevel)}`}
                      >
                        {s.riskLevel} risk
                      </span>
                    </div>
                    <ul className="mt-3 space-y-2">
                      {(s.recommendations.length
                        ? s.recommendations
                        : [
                            {
                              category: "sensor_inspection",
                              severity: "info" as const,
                              title: "No assessment recorded",
                              action:
                                "Run a shed risk assessment to generate ventilation recommendations.",
                              advisoryOnly: true,
                            },
                          ]
                      ).map((rec, i) => (
                        <li
                          key={i}
                          className="rounded-lg bg-[#f3f6f3] p-3 text-sm"
                        >
                          <p className="font-semibold text-[#173d30]">
                            {rec.title} ({rec.severity})
                          </p>
                          <p className="mt-1 text-xs text-[#34483e]">
                            {rec.action}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            </section>
          )}

          {view === "history" && history.data && (
            <>
              <section className="sf-panel">
                <h2>Deduplicated risk events (ready for C3 alerts)</h2>
                <ResponsiveList
                  headers={["Shed", "Type", "Severity", "Status", "Message", "Triggered"]}
                  rows={history.data.events.map((e) => ({
                    id: e.id,
                    cells: [
                      e.shed_name,
                      e.event_type,
                      e.severity,
                      e.status,
                      e.message,
                      fmtTime(e.triggered_at),
                    ],
                  }))}
                  empty="No risk events triggered yet."
                />
              </section>

              <section className="sf-panel">
                <h2>Assessment history</h2>
                <ResponsiveList
                  headers={[
                    "Shed",
                    "Risk",
                    "Temp / RH / THI",
                    "Breed & age",
                    "Explanation",
                    "Assessed at",
                  ]}
                  rows={history.data.rows.map((r) => ({
                    id: r.id,
                    cells: [
                      r.shed_name,
                      r.risk_level + (r.hysteresis_applied ? " (hysteresis)" : ""),
                      `${fmtNum(r.temperature_c)}°C / ${fmtNum(r.humidity_rh)}% / ${fmtNum(r.thi)}`,
                      `${r.breed}${r.broiler_age_days != null ? ` · d${r.broiler_age_days}` : ""}`,
                      r.explanation,
                      fmtTime(r.assessed_at),
                    ],
                  }))}
                  empty="No historical assessments match this filter."
                />
              </section>
            </>
          )}

          {view === "settings" && overview.data && (
            <>
              <section className="sf-panel">
                <h2>Environmental thresholds, hysteresis &amp; weather location</h2>
                <SaveForm
                  key={JSON.stringify(overview.data.config)}
                  submit="Save threshold settings"
                  refresh={refresh}
                  action={(d) =>
                    api.patch(`/api/v1/farms/${farmId}/heat-stress/config`, {
                      defaultBreed: String(d.get("defaultBreed")),
                      mediumTempExcessC: Number(d.get("mediumTempExcessC")),
                      highTempExcessC: Number(d.get("highTempExcessC")),
                      mediumThi: Number(d.get("mediumThi")),
                      highThi: Number(d.get("highThi")),
                      hysteresisTempC: Number(d.get("hysteresisTempC")),
                      hysteresisThi: Number(d.get("hysteresisThi")),
                      ammoniaMediumPpm: Number(d.get("ammoniaMediumPpm")),
                      ammoniaHighPpm: Number(d.get("ammoniaHighPpm")),
                      co2MediumPpm: Number(d.get("co2MediumPpm")),
                      co2HighPpm: Number(d.get("co2HighPpm")),
                      humidityHighRh: Number(d.get("humidityHighRh")),
                      staleTimeoutSeconds: Number(d.get("staleTimeoutSeconds")),
                      locationName: String(d.get("locationName") ?? ""),
                      latitude: d.get("latitude")
                        ? Number(d.get("latitude"))
                        : null,
                      longitude: d.get("longitude")
                        ? Number(d.get("longitude"))
                        : null,
                      weatherEnabled: d.get("weatherEnabled") === "true",
                    })
                  }
                >
                  <label>
                    Default breed
                    <select
                      name="defaultBreed"
                      defaultValue={overview.data.config.defaultBreed}
                    >
                      <option value="Cobb500">Cobb500</option>
                      <option value="Ross308">Ross308</option>
                      <option value="Other">Other</option>
                    </select>
                  </label>
                  <label>
                    Medium temp excess (°C)
                    <input
                      type="number"
                      step="0.1"
                      name="mediumTempExcessC"
                      defaultValue={overview.data.config.mediumTempExcessC}
                      required
                    />
                  </label>
                  <label>
                    High temp excess (°C)
                    <input
                      type="number"
                      step="0.1"
                      name="highTempExcessC"
                      defaultValue={overview.data.config.highTempExcessC}
                      required
                    />
                  </label>
                  <label>
                    Medium broiler THI
                    <input
                      type="number"
                      step="0.1"
                      name="mediumThi"
                      defaultValue={overview.data.config.mediumThi}
                      required
                    />
                  </label>
                  <label>
                    High broiler THI
                    <input
                      type="number"
                      step="0.1"
                      name="highThi"
                      defaultValue={overview.data.config.highThi}
                      required
                    />
                  </label>
                  <label>
                    Temp hysteresis (°C)
                    <input
                      type="number"
                      step="0.1"
                      name="hysteresisTempC"
                      defaultValue={overview.data.config.hysteresisTempC}
                      required
                    />
                  </label>
                  <label>
                    THI hysteresis
                    <input
                      type="number"
                      step="0.1"
                      name="hysteresisThi"
                      defaultValue={overview.data.config.hysteresisThi}
                      required
                    />
                  </label>
                  <label>
                    Ammonia medium (ppm)
                    <input
                      type="number"
                      step="1"
                      name="ammoniaMediumPpm"
                      defaultValue={overview.data.config.ammoniaMediumPpm}
                      required
                    />
                  </label>
                  <label>
                    Ammonia high (ppm)
                    <input
                      type="number"
                      step="1"
                      name="ammoniaHighPpm"
                      defaultValue={overview.data.config.ammoniaHighPpm}
                      required
                    />
                  </label>
                  <label>
                    CO₂ medium (ppm)
                    <input
                      type="number"
                      step="50"
                      name="co2MediumPpm"
                      defaultValue={overview.data.config.co2MediumPpm}
                      required
                    />
                  </label>
                  <label>
                    CO₂ high (ppm)
                    <input
                      type="number"
                      step="50"
                      name="co2HighPpm"
                      defaultValue={overview.data.config.co2HighPpm}
                      required
                    />
                  </label>
                  <label>
                    High humidity (% RH)
                    <input
                      type="number"
                      step="1"
                      name="humidityHighRh"
                      defaultValue={overview.data.config.humidityHighRh}
                      required
                    />
                  </label>
                  <label>
                    Sensor stale timeout (s)
                    <input
                      type="number"
                      name="staleTimeoutSeconds"
                      defaultValue={overview.data.config.staleTimeoutSeconds}
                      required
                    />
                  </label>
                  <Field
                    label="Farm location name"
                    name="locationName"
                    value={overview.data.config.locationName}
                    min={0}
                    max={150}
                  />
                  <label>
                    Latitude
                    <input
                      type="number"
                      step="any"
                      name="latitude"
                      defaultValue={overview.data.config.latitude ?? ""}
                    />
                  </label>
                  <label>
                    Longitude
                    <input
                      type="number"
                      step="any"
                      name="longitude"
                      defaultValue={overview.data.config.longitude ?? ""}
                    />
                  </label>
                  <label>
                    Live weather fetch
                    <select
                      name="weatherEnabled"
                      defaultValue={String(overview.data.config.weatherEnabled)}
                    >
                      <option value="false">Disabled</option>
                      <option value="true">Enabled</option>
                    </select>
                  </label>
                </SaveForm>
              </section>

              <section className="sf-panel">
                <h2>Record simulated outside weather (for testing)</h2>
                <SaveForm
                  submit="Save simulated weather"
                  refresh={refresh}
                  action={(d) =>
                    api.post(
                      `/api/v1/farms/${farmId}/heat-stress/weather/simulated`,
                      {
                        outsideTempC: Number(d.get("outsideTempC")),
                        outsideHumidity: d.get("outsideHumidity")
                          ? Number(d.get("outsideHumidity"))
                          : undefined,
                      },
                    )
                  }
                >
                  <label>
                    Simulated outside temperature (°C)
                    <input
                      type="number"
                      step="0.1"
                      name="outsideTempC"
                      defaultValue="38.0"
                      required
                    />
                  </label>
                  <label>
                    Simulated outside humidity (% RH)
                    <input
                      type="number"
                      step="1"
                      name="outsideHumidity"
                      defaultValue="50"
                    />
                  </label>
                </SaveForm>
              </section>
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

export function HeatStressPage({ view }: { view: HeatStressView }) {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER", "FARM_MANAGER"]}>
      <Suspense fallback={<p>Loading heat-stress monitoring…</p>}>
        <HeatStressWorkspace view={view} />
      </Suspense>
    </RequireAuth>
  );
}
