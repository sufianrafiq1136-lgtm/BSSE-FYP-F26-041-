"use client";
import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { AppShell } from "@/components/layout/app-shell";
import { RequireAuth } from "@/components/auth/require-auth";
import { useAuth } from "@/providers/auth-provider";
import { api } from "@/lib/api";
import { Field, SaveForm, useRecords } from "../management/controls";
import { Conditions, useEnvironment } from "./summary";
import {
  titles,
  View,
  Sensor,
  Page,
  Trend,
  Reliability,
  Fault,
  Calibration,
  Outage,
  stamp,
  number,
} from "./types";

function Directory({
  headers,
  rows,
}: {
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
}) {
  return (
    <div className="space-y-3">
      {rows.length ? (
        rows.map((r) => (
          <dl
            key={r.id}
            className="grid gap-3 rounded-xl border border-[#E2EBE3] p-4 md:grid-cols-3"
          >
            {headers.map((h, i) => (
              <div
                key={h}
                className="flex min-w-0 justify-between gap-3 md:block"
              >
                <dt className="text-xs text-[#657A70]">{h}</dt>
                <dd className="min-w-0 text-right text-sm [overflow-wrap:anywhere] md:text-left">
                  {r.cells[i]}
                </dd>
              </div>
            ))}
          </dl>
        ))
      ) : (
        <p>No records match this selection.</p>
      )}
    </div>
  );
}
const labels: Record<string, string> = {
  min: "Lowest plausible value",
  max: "Highest plausible value",
  jumpPerMinute: "Maximum change per minute",
  stuckSamples: "Repeated samples before inspection",
  stuckTolerance: "Repeated value tolerance",
  drift: "Difference from neighboring sensors",
  silentIntervals: "Missed reports before offline",
  clockSeconds: "Clock discrepancy limit in seconds",
};
function Workspace({ view }: { view: View }) {
  const params = useSearchParams(),
    { user } = useAuth(),
    client = useQueryClient();
  const farms =
    user?.memberships.filter(
      (m) => m.role === "FARM_OWNER" || m.role === "FARM_MANAGER",
    ) ?? [];
  const [selected, setFarm] = useState(params.get("farm") ?? "");
  const farm = farms.find((m) => m.farmId === selected) ?? farms[0],
    farmId = farm?.farmId ?? "";
  const [shed, setShed] = useState(""),
    [sensor, setSensor] = useState(params.get("sensor") ?? ""),
    [source, setSource] = useState("");
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [bucket, setBucket] = useState("hour"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const filter = new URLSearchParams({
    page: String(page),
    limit: "20",
    bucket,
  });
  if (shed) filter.set("shedId", shed);
  if (sensor) filter.set("nodeId", sensor);
  if (source) filter.set("source", source);
  if (from) filter.set("from", new Date(from).toISOString());
  if (to) filter.set("to", new Date(to).toISOString());
  const suffix = "?" + filter.toString(),
    base = "/api/v1/farms/" + farmId + "/environment/";
  const allNodes = useEnvironment<Sensor[]>(farmId, "nodes");
  const sheds = useRecords<{ id: string; name: string; isActive: boolean }>(
    "farms/" + farmId + "/sheds",
    !!farmId,
  );
  const nodes = (allNodes.data ?? []).filter(
    (n) =>
      (!shed || n.shed_id === shed) &&
      (!sensor || n.id === sensor) &&
      (!source || n.source === source) &&
      n.name.toLowerCase().includes(search.toLowerCase()),
  );
  const controllers = useRecords<{
    id: string;
    name: string;
    isActive: boolean;
  }>(
    "farms/" + farmId + "/devices",
    !!farmId && farm?.role === "FARM_OWNER" && view === "nodes",
  );
  const trends = useEnvironment<Trend[]>(
    farmId,
    "trends" + suffix,
    view === "trends",
  );
  const readings = useEnvironment<
    Page<{
      id: string;
      name: string;
      source: string;
      value: number;
      measured_at: string;
      received_at: string;
      sequence: string;
    }>
  >(farmId, "readings" + suffix, view === "details");
  const reliability = useEnvironment<Reliability[]>(
    farmId,
    "reliability" + suffix,
    view === "reliability",
  );
  const outages = useEnvironment<Page<Outage>>(
    farmId,
    "outages" + suffix,
    view === "reliability",
  );
  const faults = useEnvironment<Page<Fault>>(
    farmId,
    "faults" + suffix,
    view === "faults",
  );
  const calibration = useEnvironment<Page<Calibration>>(
    farmId,
    "calibrations" + suffix,
    view === "calibrations",
  );
  const refresh = () => client.invalidateQueries({ queryKey: ["environment"] });
  const current = (allNodes.data ?? []).find((n) => n.id === sensor);
  const activeQuery =
    view === "trends"
      ? trends
      : view === "reliability"
        ? reliability
        : view === "faults"
          ? faults
          : view === "calibrations"
            ? calibration
            : view === "details"
              ? readings
              : allNodes;
  const total =
    view === "faults"
      ? faults.data?.total
      : view === "calibrations"
        ? calibration.data?.total
        : view === "details"
          ? readings.data?.total
          : view === "reliability"
            ? outages.data?.total
            : nodes.length;
  const dateField = (label: string, name: string) => (
    <label>
      {label}
      <input type="datetime-local" name={name} required />
    </label>
  );
  const visible = nodes.slice((page - 1) * 20, page * 20);
  return (
    <AppShell
      eyebrow="FARM ENVIRONMENT"
      pageTitle={titles[view]}
      subtitle={farm?.farmName}
    >
      <div className="sf-panel sf-management-form mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Farm
            <select
              value={farmId}
              onChange={(e) => {
                setFarm(e.target.value);
                setSensor("");
                setShed("");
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
              value={shed}
              onChange={(e) => {
                setShed(e.target.value);
                setSensor("");
                setPage(1);
              }}
            >
              <option value="">All sheds</option>
              {sheds.data?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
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
            Sensor
            <select
              value={sensor}
              onChange={(e) => {
                setSensor(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All sensors</option>
              {allNodes.data?.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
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
        <p className="mt-2 text-xs">
          History defaults to the past 24 hours. Select up to 32 days. Times use
          your device timezone.
        </p>
      </div>
      <nav aria-label="Environmental views" className="mb-5 flex flex-wrap gap-2">
        {Object.entries(titles).map(([key, title]) => (
          <Link
            key={key}
            aria-current={view === key ? "page" : undefined}
            href={
              "/environment/" +
              key +
              "?farm=" +
              farmId +
              (sensor ? "&sensor=" + sensor : "")
            }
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
        <p>No assigned farms.</p>
      ) : activeQuery.isError ? (
        <p role="alert" className="sf-panel">
          Could not load monitoring records. Check the time range and try again.{" "}
          <button onClick={() => void activeQuery.refetch()}>Try again</button>
        </p>
      ) : activeQuery.isPending ? (
        <p>Loading monitoring records…</p>
      ) : (
        <>
          {(view === "overview" || view === "conditions") && (
            <>
              <div className="sf-summary-banner mb-4 flex flex-wrap gap-6 p-5">
                <span>{nodes.length} sensors</span>
                <span>
                  {nodes.filter((n) => n.status === "offline").length} offline
                </span>
                <span>
                  {nodes.reduce((s, n) => s + n.open_faults, 0)} inspections
                  pending
                </span>
              </div>
              <Conditions nodes={visible} />
            </>
          )}
          {view === "nodes" && (
            <>
              <section className="sf-panel mb-4">
                <label>
                  Search sensors
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </label>
                <Directory
                  headers={[
                    "Sensor",
                    "Shed",
                    "Type and source",
                    "Reporting interval",
                    "Status",
                    "Action",
                  ]}
                  rows={visible.map((n) => ({
                    id: n.id,
                    cells: [
                      n.name,
                      n.shed_name,
                      n.type + " · " + n.source,
                      n.interval_seconds + " seconds",
                      n.status,
                      <Link
                        key={n.id}
                        className="underline"
                        href={
                          "/environment/details?farm=" +
                          farmId +
                          "&sensor=" +
                          n.id
                        }
                      >
                        View sensor
                      </Link>,
                    ],
                  }))}
                />
              </section>
              {farm.role === "FARM_OWNER" && (
                <section className="sf-panel">
                  <h2>Register sensor</h2>
                  {controllers.isError ? (
                    <p role="alert">Controllers could not be loaded.</p>
                  ) : (
                    <SaveForm
                      submit="Register sensor"
                      refresh={refresh}
                      action={async (d) =>
                        api.post(base + "nodes", {
                          identifier: d.get("identifier"),
                          name: d.get("name"),
                          shedId: d.get("shedId"),
                          controllerId: d.get("controllerId"),
                          type: d.get("type"),
                          source: d.get("source"),
                          installedAt: new Date(
                            String(d.get("installedAt")),
                          ).toISOString(),
                          intervalSeconds: Number(d.get("intervalSeconds")),
                        })
                      }
                    >
                      <Field label="Sensor name" name="name" />
                      <Field
                        label="Unique sensor identifier"
                        name="identifier"
                        min={3}
                        max={100}
                        pattern="[a-zA-Z0-9_-]+"
                      />
                      <label>
                        Assigned shed
                        <select name="shedId" required>
                          {sheds.data
                            ?.filter((s) => s.isActive)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Controller
                        <select name="controllerId" required>
                          {controllers.data
                            ?.filter((c) => c.isActive)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <label>
                        Sensor type
                        <select name="type">
                          <option value="temperature">Temperature · °C</option>
                          <option value="humidity">
                            Relative humidity · % RH
                          </option>
                          <option value="ammonia">Ammonia · ppm</option>
                          <option value="co2">CO₂ · ppm</option>
                          <option value="main_current">
                            Main electricity current · A
                          </option>
                          <option value="generator_current">
                            Generator current · A
                          </option>
                        </select>
                      </label>
                      <label>
                        Measurement source
                        <select name="source">
                          <option value="physical">Physical sensor</option>
                          <option value="simulator">Simulator data</option>
                        </select>
                      </label>
                      {dateField("Installation time", "installedAt")}
                      <label>
                        Reporting interval in seconds
                        <input
                          name="intervalSeconds"
                          type="number"
                          min="1"
                          max="86400"
                          defaultValue="60"
                          required
                        />
                      </label>
                    </SaveForm>
                  )}
                </section>
              )}
            </>
          )}
          {view === "details" && (
            <>
              {current ? (
                <section className="sf-panel mb-4">
                  <h2>{current.name}</h2>
                  <p className="text-sm">
                    {current.identifier} · {current.type} · {current.unit} ·{" "}
                    {current.source}
                  </p>
                  <p className="my-2 text-sm">
                    Installed {stamp(current.installed_at)} · Last communication{" "}
                    {stamp(current.last_communication_at)}
                  </p>
                  <SaveForm
                    key={current.id}
                    submit="Save sensor settings"
                    refresh={refresh}
                    action={async (d) =>
                      api.patch(base + "nodes/" + current.id, {
                        intervalSeconds: Number(d.get("interval")),
                        enabled: d.get("enabled") === "true",
                        policy: Object.fromEntries(
                          Object.keys(labels).map((k) => [k, Number(d.get(k))]),
                        ),
                      })
                    }
                  >
                    <label>
                      Reporting interval in seconds
                      <input
                        type="number"
                        name="interval"
                        defaultValue={current.interval_seconds}
                        min="1"
                        max="86400"
                        required
                      />
                    </label>
                    <label>
                      Monitoring
                      <select
                        name="enabled"
                        defaultValue={String(current.enabled)}
                      >
                        <option value="true">Enabled</option>
                        <option value="false">Paused</option>
                      </select>
                    </label>
                    {Object.entries(labels).map(([k, l]) => (
                      <label key={k}>
                        {l}
                        <input
                          type="number"
                          step="any"
                          name={k}
                          defaultValue={current.policy[k]}
                          required
                        />
                      </label>
                    ))}
                  </SaveForm>
                </section>
              ) : (
                <p className="mb-4">
                  Select one sensor to review its settings.
                </p>
              )}
              <section className="sf-panel">
                <h2 className="mb-3">Reading history</h2>
                <Directory
                  headers={[
                    "Sensor",
                    "Source",
                    "Value",
                    "Measured",
                    "Received",
                    "Sequence",
                  ]}
                  rows={(readings.data?.rows ?? []).map((r) => ({
                    id: r.id,
                    cells: [
                      r.name,
                      r.source,
                      number(r.value),
                      stamp(r.measured_at),
                      stamp(r.received_at),
                      r.sequence,
                    ],
                  }))}
                />
              </section>
            </>
          )}
          {view === "trends" && (
            <section className="sf-panel">
              <label>
                Aggregation
                <select
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value)}
                >
                  <option value="minute">Minute</option>
                  <option value="hour">Hour</option>
                  <option value="day">Day</option>
                </select>
              </label>
              {!trends.data?.length && <p>No readings in this period.</p>}
              {nodes
                .filter((n) => trends.data?.some((r) => r.node_id === n.id))
                .map((n) => (
                  <div key={n.id} className="mt-6">
                    <h2>
                      {n.name} · {n.unit} · {n.source}
                    </h2>
                    <div className="h-64 min-w-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                          data={trends.data?.filter((r) => r.node_id === n.id)}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="time"
                            tickFormatter={(v) =>
                              new Date(v).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })
                            }
                          />
                          <YAxis width={45} />
                          <Tooltip labelFormatter={(v) => stamp(String(v))} />
                          <Line
                            type="linear"
                            dataKey="value"
                            name={"Average " + n.unit}
                            stroke="#24684D"
                            dot={{ r: 3, fill: "#24684D" }}
                            activeDot={{ r: 5 }}
                            connectNulls={false}
                          />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                ))}
            </section>
          )}
          {view === "reliability" && (
            <>
              <section className="sf-panel mb-4">
                <h2>Reading completeness</h2>
                <p className="my-3 text-sm">
                  Unique occupied reporting slots. Clock discrepancies are
                  excluded. Duplicate counts cover the sensor lifetime. Research
                  targets require physical farm evidence.
                </p>
                <Directory
                  headers={[
                    "Sensor",
                    "Source",
                    "Expected",
                    "Received slots",
                    "Missing",
                    "Completeness",
                    "Duplicate uploads",
                    "P95 synchronization delay",
                    "Clock discrepancies",
                  ]}
                  rows={(reliability.data ?? []).map((r) => ({
                    id: r.id,
                    cells: [
                      r.name,
                      r.source,
                      number(r.expected),
                      number(r.received_slots),
                      number(r.missing),
                      number(r.completeness) +
                        (r.completeness == null ? "" : "%"),
                      r.duplicate_count,
                      r.p95_sync_seconds == null
                        ? "—"
                        : number(r.p95_sync_seconds) + " seconds",
                      r.clock_discrepancies,
                    ],
                  }))}
                />
              </section>
              <section className="sf-panel">
                <h2 className="mb-3">Communication outages</h2>
                {outages.isError ? (
                  <p role="alert">Outages could not be loaded.</p>
                ) : (
                  <Directory
                    headers={["Sensor", "Source", "Started", "Recovered"]}
                    rows={(outages.data?.rows ?? []).map((r) => ({
                      id: r.id,
                      cells: [
                        r.name,
                        r.source,
                        stamp(r.started_at),
                        r.ended_at ? stamp(r.ended_at) : "Still offline",
                      ],
                    }))}
                  />
                )}
              </section>
            </>
          )}
          {view === "faults" && (
            <section className="sf-panel">
              <h2 className="mb-3">Sensor inspections</h2>
              {!faults.data?.rows.length && <p>No faults in this period.</p>}
              {faults.data?.rows.map((f) => (
                <article
                  className="mb-5 border-b border-[#E2EBE3] pb-5"
                  key={f.id}
                >
                  <h3 className="font-bold">
                    {f.name} · {f.kind} · {f.source}
                  </h3>
                  <p className="text-sm">
                    {stamp(f.observed_at)} · {f.assessment} ·{" "}
                    {f.resolved_at ? "Resolved" : "Open"}
                  </p>
                  <p className="my-2 text-sm">{f.detail}</p>
                  {f.reviews.map((r, i) => (
                    <p key={i} className="text-xs">
                      {stamp(r.created_at)} · {r.assessment} · {r.notes}
                    </p>
                  ))}
                  <SaveForm
                    submit="Save inspection"
                    refresh={refresh}
                    action={async (d) =>
                      api.patch(base + "faults/" + f.id, {
                        assessment: d.get("assessment"),
                        resolved: d.get("resolved") === "true",
                        notes: d.get("notes"),
                      })
                    }
                  >
                    <label>
                      Assessment
                      <select name="assessment" defaultValue={f.assessment}>
                        <option value="suspected">Suspected anomaly</option>
                        <option value="confirmed">Confirmed fault</option>
                        <option value="dismissed">
                          Dismissed after inspection
                        </option>
                      </select>
                    </label>
                    <label>
                      Resolution
                      <select
                        name="resolved"
                        defaultValue={String(!!f.resolved_at)}
                      >
                        <option value="false">Open</option>
                        <option value="true">Resolved</option>
                      </select>
                    </label>
                    <Field label="Inspection notes" name="notes" max={2000} />
                  </SaveForm>
                </article>
              ))}
            </section>
          )}
          {view === "calibrations" && (
            <>
              <section className="sf-panel mb-4">
                <h2 className="mb-3">Reference measurements</h2>
                <Directory
                  headers={[
                    "Sensor",
                    "Source",
                    "Measured",
                    "Reference instrument",
                    "Sensor value",
                    "Reference value",
                    "Error",
                    "Notes",
                  ]}
                  rows={(calibration.data?.rows ?? []).map((r) => ({
                    id: r.id,
                    cells: [
                      r.name,
                      r.source,
                      stamp(r.measured_at),
                      r.reference_instrument,
                      number(r.sensor_value),
                      number(r.reference_value),
                      number(r.sensor_value - r.reference_value),
                      r.notes,
                    ],
                  }))}
                />
              </section>
              {current ? (
                <section className="sf-panel">
                  <h2>Record calibration for {current.name}</h2>
                  <SaveForm
                    submit="Save calibration"
                    refresh={refresh}
                    action={async (d) => {
                      await api.post(
                        base + "nodes/" + current.id + "/calibrations",
                        {
                          requestId,
                          measuredAt: new Date(
                            String(d.get("measuredAt")),
                          ).toISOString(),
                          referenceInstrument: d.get("instrument"),
                          sensorValue: Number(d.get("sensorValue")),
                          referenceValue: Number(d.get("referenceValue")),
                          notes: d.get("notes"),
                        },
                      );
                      setRequestId(crypto.randomUUID());
                    }}
                  >
                    {dateField("Measurement time", "measuredAt")}
                    <Field
                      label="Reference instrument and certificate"
                      name="instrument"
                      max={200}
                    />
                    <label>
                      Sensor value ({current.unit})
                      <input
                        name="sensorValue"
                        type="number"
                        step="any"
                        required
                      />
                    </label>
                    <label>
                      Reference value ({current.unit})
                      <input
                        name="referenceValue"
                        type="number"
                        step="any"
                        required
                      />
                    </label>
                    <Field label="Calibration notes" name="notes" max={2000} />
                  </SaveForm>
                </section>
              ) : (
                <p>Select a sensor to add a calibration record.</p>
              )}
            </>
          )}
          {(total ?? 0) > 20 && (
            <div className="my-4 flex gap-4">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <span>Page {page}</span>
              <button
                disabled={page * 20 >= (total ?? 0)}
                onClick={() => setPage(page + 1)}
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
export function EnvironmentPage({ view }: { view: View }) {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER", "FARM_MANAGER"]}>
      <Suspense fallback={<p>Loading monitoring…</p>}>
        <Workspace view={view} />
      </Suspense>
    </RequireAuth>
  );
}
