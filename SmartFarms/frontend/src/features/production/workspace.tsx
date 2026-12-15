"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import { AppShell } from "@/components/layout/app-shell";
import { RequireAuth } from "@/components/auth/require-auth";
import { useAuth } from "@/providers/auth-provider";
import { Records, useRecords } from "../management/controls";
import { CreateBatch } from "./create";
import { Analytics } from "./analytics";
import { EntryForm } from "./entry";
import {
  display,
  href,
  titles,
  type Batch,
  type Detail,
  type Shed,
  type View,
} from "./types";

function Toolbar({
  links,
  farm,
  batch,
}: {
  links: View[];
  farm: string;
  batch?: string;
}) {
  return (
    <nav aria-label="Flock management" className="mb-4 flex flex-wrap gap-2">
      {links.map((v) => (
        <Link
          key={v}
          className="sf-card rounded-lg px-3 py-2 text-sm font-semibold"
          href={href(v, farm, batch)}
        >
          {titles[v]}
        </Link>
      ))}
    </nav>
  );
}
function Pagination({
  page,
  total,
  change,
}: {
  page: number;
  total: number;
  change: (p: number) => void;
}) {
  if (total <= 10) return null;
  return (
    <div className="flex gap-3 items-center mt-3">
      <button disabled={page <= 1} onClick={() => change(page - 1)}>
        Previous
      </button>
      <span>
        Page {page} of {Math.ceil(total / 10)}
      </span>
      <button disabled={page * 10 >= total} onClick={() => change(page + 1)}>
        Next
      </button>
    </div>
  );
}
function FarmContent({
  view,
  farm,
  owner,
  user,
  batchId,
  recordId,
}: {
  view: View;
  farm: string;
  owner: boolean;
  user: string;
  batchId: string;
  recordId: string;
}) {
  const router = useRouter(),
    path = "farms/" + farm;
  const batches = useRecords<Batch>(path + "/batches"),
    sheds = useRecords<Shed>(path + "/sheds");
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState(view === "batches" ? "Active" : "All"),
    [page, setPage] = useState(1),
    [message, setMessage] = useState("");
  const detail = useQuery({
    queryKey: ["production", user, farm, batchId],
    enabled: !!batchId,
    queryFn: async ({ signal }) =>
      (
        await api.get<Detail>("/api/v1/" + path + "/batches/" + batchId, {
          signal,
        })
      ).data,
  });
  if (
    (batches.isError && !batches.data) ||
    (sheds.isError && !sheds.data) ||
    (detail.isError && !detail.data)
  )
    return (
      <p role="alert">
        Unable to open these farm records.{" "}
        <button
          onClick={() => {
            void batches.refetch();
            void sheds.refetch();
            if (batchId) void detail.refetch();
          }}
        >
          Try again
        </button>
      </p>
    );
  if (!batches.data || !sheds.data) return <p>Loading production records…</p>;
  const names = new Map(sheds.data.map((s) => [s.id, s.name]));
  if (view === "create")
    return (
      <CreateBatch
        farm={farm}
        owner={owner}
        sheds={sheds.data}
        reload={sheds.refetch}
      />
    );
  if (view === "batches" || view === "history") {
    const filtered = batches.data.filter(
      (b) =>
        (status === "All" || b.status === status) &&
        [b.code, b.breed, names.get(b.shedId)]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
    return (
      <>
        <Toolbar links={["batches", "create", "history"]} farm={farm} />
        <section className="sf-panel">
          <div className="sf-toolbar">
            <label>
              Search batch or shed
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </label>
            <label>
              Status
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                {["All", "Planned", "Active", "Completed", "Cancelled"].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
          </div>
          <Records
            headers={[
              "Batch",
              "Shed",
              "Placement",
              "Age (days)",
              "Recorded live birds",
              "Status",
            ]}
            rows={filtered.slice((page - 1) * 10, page * 10).map((b) => ({
              id: b.id,
              cells: [
                <Link
                  key={b.id}
                  className="underline"
                  href={href("details", farm, b.id)}
                >
                  {b.code}
                </Link>,
                names.get(b.shedId),
                b.placement,
                b.age,
                display(b.live),
                b.status,
              ],
            }))}
            empty="No matching batches."
          />
          <Pagination page={page} total={filtered.length} change={setPage} />
        </section>
      </>
    );
  }
  if (!batchId)
    return (
      <section className="sf-panel">
        <h2>Select a batch</h2>
        {batches.data.map((b) => (
          <p key={b.id}>
            <Link href={href(view, farm, b.id)}>{b.code}</Link>
          </p>
        ))}
        {!batches.data.length && (
          <Link href={href("create", farm)}>Create a batch</Link>
        )}
      </section>
    );
  if (!detail.data) return <p>Loading batch details…</p>;
  const data = detail.data,
    b = data.batch,
    summary = batches.data.find((x) => x.id === b.id),
    active = b.status === "Active",
    record = data.records.find((r) => r.id === recordId);
  const filtered = data.records
    .slice()
    .reverse()
    .filter((r) =>
      (r.day + " " + r.notes).toLowerCase().includes(search.toLowerCase()),
    );
  async function transition(status: string) {
    if (!window.confirm("Change this batch to " + status.toLowerCase() + "?"))
      return;
    try {
      await api.patch("/api/v1/" + path + "/batches/" + batchId + "/status", {
        status,
      });
      await Promise.all([batches.refetch(), detail.refetch()]);
      setMessage("Batch updated.");
    } catch (e) {
      setMessage(
        e instanceof ApiError ? e.message : "Could not update this batch.",
      );
    }
  }
  return (
    <>
      <Toolbar
        farm={farm}
        batch={b.id}
        links={[
          "details",
          "records",
          ...(active ? ["entry" as View] : []),
          "analytics",
          "growth",
        ]}
      />
      {view === "details" && (
        <>
          <section className="sf-panel">
            <h2>
              {b.code} · {b.status}
            </h2>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {[
                ["Shed", names.get(b.shedId)],
                ["Strain", b.breed],
                ["Placement", b.placement],
                ["Expected finish", b.expected],
                ["Placed birds", b.chicks],
                ["Initial average (g)", b.initialWeight],
                ["Age (days)", summary?.age],
                ["Recorded live birds", display(summary?.live)],
                ["Closed", b.ended ?? "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd className="font-bold">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 flex gap-3">
              {(active
                ? ["Completed", "Cancelled"]
                : b.status === "Planned"
                  ? ["Active", "Cancelled"]
                  : []
              ).map((s) => (
                <button
                  className="sf-btn-primary"
                  key={s}
                  onClick={() => void transition(s)}
                >
                  Mark {s.toLowerCase()}
                </button>
              ))}
            </div>
            <p role="status">{message}</p>
          </section>
          <section className="sf-panel">
            <h2>Batch activity</h2>
            {data.history.map((h) => (
              <details key={h.id}>
                <summary>
                  {h.event} · {new Date(h.occurredAt).toLocaleString()}
                </summary>
                <p>Recorded by {data.people[h.actor] ?? h.actor}</p>
                {["Before", "After"].map((label, i) => {
                  const value = (i ? h.afterValue : h.beforeValue) as Partial<
                    Detail["records"][number]
                  > | null;
                  return value?.day ? (
                    <p key={label}>
                      {label} · {value.day} · Mortality {value.mortality} ·
                      Culls {value.culls} · Feed {value.feed} kg · Water{" "}
                      {value.water} L · Sample {value.sample} · Weight{" "}
                      {display(value.weight)} g · {value.notes}
                    </p>
                  ) : null;
                })}
              </details>
            ))}
          </section>
        </>
      )}
      {view === "records" && (
        <section className="sf-panel">
          <h2>{b.code}</h2>
          <label>
            Search date or notes
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <Records
            headers={[
              "Date",
              "Mortality",
              "Culls",
              "Feed (kg)",
              "Water (L)",
              "Sample (g)",
              "Recorded by",
              "Action",
            ]}
            rows={filtered.slice((page - 1) * 10, page * 10).map((r) => ({
              id: r.id,
              cells: [
                r.day,
                r.mortality,
                r.culls,
                r.feed,
                r.water,
                display(r.weight),
                data.people[r.recordedBy] ?? r.recordedBy,
                b.status !== "Cancelled" ? (
                  <Link key={r.id} href={href("entry", farm, b.id, r.id)}>
                    Edit record
                  </Link>
                ) : (
                  "Closed"
                ),
              ],
            }))}
            empty="No daily records found."
          />
          <Pagination page={page} total={filtered.length} change={setPage} />
        </section>
      )}
      {view === "entry" &&
        (recordId && !record ? (
          <p>Record unavailable.</p>
        ) : active || (record && b.status === "Completed") ? (
          <EntryForm
            farm={farm}
            user={user}
            batch={b}
            record={record}
            refresh={() => {
              void detail.refetch();
              void batches.refetch();
            }}
          />
        ) : (
          <p>This batch is closed for entry.</p>
        ))}
      {(view === "analytics" || view === "growth") && (
        <Analytics detail={data} growth={view === "growth"} />
      )}
      <button
        className="text-sm underline"
        onClick={() => router.push(href("batches", farm))}
      >
        Back to batches
      </button>
    </>
  );
}
function Workspace({ view }: { view: View }) {
  const { user } = useAuth(),
    params = useSearchParams(),
    router = useRouter();
  const memberships =
    user?.memberships.filter((m) => m.role !== "FARM_WORKER") ?? [];
  const m =
    memberships.find((m) => m.farmId === params.get("farm")) ??
    (params.has("farm") ? undefined : memberships[0]);
  return (
    <AppShell
      pageTitle={titles[view]}
      eyebrow="FLOCK PRODUCTION"
      subtitle={m?.farmName}
      selectedFarmId={m?.farmId}
      onSelectFarmId={(id) => router.push(href("batches", id))}
    >
      {m && user ? (
        <FarmContent
          key={[view, m.farmId, params.get("batch"), params.get("record")].join(
            "-",
          )}
          view={view}
          user={user.id}
          owner={m.role === "FARM_OWNER"}
          farm={m.farmId}
          batchId={params.get("batch") ?? ""}
          recordId={params.get("record") ?? ""}
        />
      ) : (
        <p>Select an assigned farm.</p>
      )}
    </AppShell>
  );
}
export function ProductionPage({ view }: { view: View }) {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER", "FARM_MANAGER"]}>
      <Suspense fallback={<p>Loading workspace…</p>}>
        <Workspace view={view} />
      </Suspense>
    </RequireAuth>
  );
}
