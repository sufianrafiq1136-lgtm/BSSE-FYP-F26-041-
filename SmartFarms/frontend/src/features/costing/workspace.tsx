"use client";
import { Suspense, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/providers/auth-provider";
import { api, ApiError } from "@/lib/api";
import { useRecords, Records } from "../management/controls";
import { AmountCards, CostCharts } from "./summary";
import { EntryForm } from "./form";
import {
  financeStatus,
  money,
  titles,
  url,
  type View,
  type SummaryRow,
  type Details,
  type Snapshot,
} from "./types";

function Directory({
  headers,
  rows,
  empty,
}: {
  headers: string[];
  rows: { id: string; cells: ReactNode[]; terms: string }[];
  empty: string;
}) {
  const [search, setSearch] = useState(""),
    [requested, setPage] = useState(1);
  const filtered = rows.filter((r) =>
      r.terms.toLowerCase().includes(search.toLowerCase()),
    ),
    pages = Math.max(1, Math.ceil(filtered.length / 10)),
    page = Math.min(requested, pages);
  const visible = filtered.slice((page - 1) * 10, page * 10);
  return (
    <section className="sf-panel">
      <label>
        Search records
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <div className={visible.length ? "hidden md:block" : ""}>
        <Records
          headers={headers}
          rows={visible}
          empty={search ? "No matching records." : empty}
        />
      </div>
      <div className="divide-y divide-[#e2ebe3] md:hidden">
        {visible.map((row) => (
          <dl key={row.id} className="space-y-2 py-4 text-sm">
            {headers.map((heading, i) => (
              <div key={heading} className="flex justify-between gap-4">
                <dt className="shrink-0 text-[#52695e]">{heading}</dt>
                <dd className="min-w-0 text-right font-medium [overflow-wrap:anywhere]">
                  {row.cells[i]}
                </dd>
              </div>
            ))}
          </dl>
        ))}
      </div>
      {pages > 1 && (
        <div className="flex items-center gap-3">
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            {page} of {pages}
          </span>
          <button disabled={page === pages} onClick={() => setPage(page + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  );
}
function SnapshotView({
  label,
  data,
}: {
  label: string;
  data: Snapshot | null;
}) {
  if (!data?.day) return null;
  return (
    <p className="text-sm [overflow-wrap:anywhere]">
      {label} · {data.day} · {data.category ?? "Sale"} ·{" "}
      {money(data.amount ?? null)}
      {data.birds != null && " · " + data.birds + " birds"}
      {data.weightKg && " · " + data.weightKg + " kg"}
      {data.quantity && " · Quantity " + data.quantity}
      {data.unitCost && " · Unit price " + money(data.unitCost)} · {data.notes}
    </p>
  );
}
function Result({
  row,
  detail,
  farm,
}: {
  row: SummaryRow;
  detail: Details;
  farm: string;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const client = useQueryClient();
  async function changeStatus() {
    const finalizing = !row.finalizedAt;
    if (
      !window.confirm(
        finalizing
          ? "Have you reconciled all four expense categories and sales against your batch records? Finalize this result?"
          : "Reopen these figures for corrections?",
      )
    )
      return;
    setBusy(true);
    try {
      await api.patch(
        "/api/v1/farms/" + farm + "/costing/" + row.id + "/status",
        { requestKey: crypto.randomUUID(), finalized: finalizing },
      );
      await client.invalidateQueries();
    } catch (e) {
      setMessage(
        e instanceof ApiError ? e.message : "Could not update the batch.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <AmountCards rows={[row]} />
      <section className="sf-panel">
        <h2>
          {financeStatus(row)} result · {row.code}
        </h2>
        <p>
          {row.finalizedAt
            ? "Owner finalized on " +
              new Date(row.finalizedAt).toLocaleDateString()
            : "Figures reflect the expenses and sales entered so far."}
        </p>
        <dl className="my-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
          {[
            ["Profit margin", row.margin === null ? "—" : row.margin + "%"],
            ["Cost per kg sold", money(row.costPerKg)],
            ["Cost per bird sold", money(row.costPerBird)],
            [
              "Measured sold weight",
              row.weightKg === null ? "—" : row.weightKg + " kg",
            ],
            ["Birds sold", row.birdsSold ?? "0"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm">{k}</dt>
              <dd className="font-bold">{v}</dd>
            </div>
          ))}
        </dl>
        {row.status === "Completed" && row.entries > 0 && (
          <button
            disabled={busy}
            className="sf-btn-primary"
            onClick={() => void changeStatus()}
          >
            {row.finalizedAt ? "Reopen finances" : "Finalize finances"}
          </button>
        )}
        <p role="status">{message}</p>
      </section>
      <CostCharts rows={[row]} />
      <section className="sf-panel">
        <h2>Financial history</h2>
        {detail.history.length === 0 ? (
          <p>No changes recorded.</p>
        ) : (
          detail.history.map((h) => (
            <details key={h.id}>
              <summary>
                {h.event} · {h.actor} · {new Date(h.at).toLocaleString()}
              </summary>
              <SnapshotView label="Previous" data={h.before} />
              <SnapshotView label="Saved" data={h.after} />
            </details>
          ))
        )}
      </section>
    </>
  );
}

function Content({
  view,
  farm,
  user,
  batch,
  record,
}: {
  view: View;
  farm: string;
  user: string;
  batch: string;
  record: string;
}) {
  const router = useRouter(),
    base = "farms/" + farm + "/costing",
    summary = useRecords<SummaryRow>(base);
  const selected =
    summary.data?.find((b) => b.id === batch) ??
    (!batch && view !== "overview" ? summary.data?.[0] : undefined);
  const id = selected?.id;
  const detail = useQuery({
    queryKey: ["finance", user, farm, id],
    enabled: !!id && view !== "overview",
    queryFn: async ({ signal }) =>
      (await api.get<Details>("/api/v1/" + base + "/" + id, { signal })).data,
  });
  if (summary.isError || detail.isError)
    return (
      <p role="alert">
        Could not load the batch finances.{" "}
        <button
          onClick={() => {
            void summary.refetch();
            if (id && view !== "overview") void detail.refetch();
          }}
        >
          Try again
        </button>
      </p>
    );
  if (!summary.data) return <p>Loading batch finances…</p>;
  const rows = summary.data;
  if (!rows.length)
    return (
      <section className="sf-panel">
        <h2>No batches yet</h2>
        <Link className="underline" href={"/production/create?farm=" + farm}>
          Create the first batch
        </Link>
      </section>
    );
  const activeTab =
    view === "sale" ? "sales" : view === "expense" ? "expenses" : view;
  const activeRows = selected ? [selected] : batch ? [] : rows;
  const filter = (
    <label className="mb-4 inline-grid max-w-full gap-1 text-sm font-semibold">
      Batch{" "}
      <select
        className="min-w-0 max-w-full rounded-lg border border-[#b8ccbf] bg-white px-3 py-2 font-normal"
        value={id ?? ""}
        onChange={(e) => router.push(url(view, farm, e.target.value))}
      >
        {view === "overview" && <option value="">All batches</option>}
        {rows.map((b) => (
          <option value={b.id} key={b.id}>
            {b.code}
          </option>
        ))}
      </select>
    </label>
  );
  const nav = (
    <nav aria-label="Batch finances" className="mb-4 flex flex-wrap gap-2">
      {(["overview", "expenses", "sales", "profitability"] as const).map(
        (v) => (
          <Link
            aria-current={activeTab === v ? "page" : undefined}
            className={
              "inline-block px-3 py-2 rounded-lg text-sm font-semibold " +
              (activeTab === v
                ? "bg-[#24684d] text-white"
                : "sf-card hover:bg-[#e5f2e8]")
            }
            key={v}
            href={url(v, farm, id)}
          >
            {titles[v]}
          </Link>
        ),
      )}
    </nav>
  );
  if (batch && !selected)
    return (
      <p>
        Batch unavailable.{" "}
        <Link href={url("overview", farm)}>Return to overview</Link>
      </p>
    );
  if (view === "overview")
    return (
      <>
        {filter}
        {nav}
        <AmountCards rows={activeRows} />
        <CostCharts rows={activeRows} />
        <Directory
          headers={[
            "Batch",
            "Financial status",
            "Expenses",
            "Revenue",
            "Recorded net result",
          ]}
          rows={activeRows.map((b) => ({
            id: b.id,
            terms: b.code + " " + financeStatus(b),
            cells: [
              <Link
                className="underline"
                key={b.id}
                href={url("profitability", farm, b.id)}
              >
                {b.code}
              </Link>,
              financeStatus(b),
              money(b.expenses),
              money(b.revenue),
              money(b.net),
            ],
          }))}
          empty="No batches found."
        />
      </>
    );
  if (!selected || !detail.data) return <p>Loading batch entries…</p>;
  const expense = view === "expenses" || view === "expense",
    kind = expense ? "expense" : "sale";
  const entries = detail.data.entries.filter((e) => e.kind === kind),
    entry = entries.find((e) => e.id === record);
  return (
    <>
      {filter}
      {nav}
      {view === "profitability" ? (
        <Result row={selected} detail={detail.data} farm={farm} />
      ) : view === "expense" || view === "sale" ? (
        selected.finalizedAt ? (
          <p>
            Reopen this batch in profitability details to enter a correction.
          </p>
        ) : record && !entry ? (
          <p>Record unavailable.</p>
        ) : (
          <EntryForm
            key={[farm, id, record, view].join("/")}
            farm={farm}
            batch={selected.id}
            kind={kind}
            entry={entry}
          />
        )
      ) : (
        <>
          <section className="sf-panel">
            <h2>
              {expense ? "Recorded expenses" : "Recorded sales"} ·{" "}
              {selected.code}
            </h2>
            <p className="mb-3 text-2xl font-bold">
              {money(expense ? selected.expenses : selected.revenue)}
            </p>
            {!expense && (
              <p className="mb-3">
                {selected.birdsSold ?? 0} birds sold
                {selected.weightKg &&
                  " · " + selected.weightKg + " kg measured"}
              </p>
            )}
            {!selected.finalizedAt &&
              (expense ||
                ["Active", "Completed"].includes(selected.status)) && (
                <Link
                  className="sf-btn-primary inline-block rounded-lg px-4 py-2"
                  href={url(kind, farm, id)}
                >
                  Add {kind}
                </Link>
              )}
          </section>
          <Directory
            headers={[
              "Date",
              ...(expense
                ? ["Category", "Description"]
                : ["Birds sold", "Measured kg", "Price per kg"]),
              "Amount",
              "Recorded by",
              "Action",
            ]}
            rows={entries.map((e) => ({
              id: e.id,
              terms: [e.day, e.category, e.amount, e.notes, e.recorder].join(
                " ",
              ),
              cells: [
                e.day,
                ...(expense
                  ? [e.category, e.notes]
                  : [e.birds, e.weightKg, money(e.unitCost)]),
                money(e.amount),
                e.recorder,
                selected.finalizedAt ? (
                  "Finalized"
                ) : (
                  <Link
                    className="underline"
                    key={e.id}
                    href={url(kind, farm, id, e.id)}
                  >
                    Edit {kind}
                  </Link>
                ),
              ],
            }))}
            empty={
              expense ? "No expenses recorded yet." : "No sales recorded yet."
            }
          />
        </>
      )}
    </>
  );
}
function Workspace({ view }: { view: View }) {
  const { user } = useAuth(),
    params = useSearchParams(),
    router = useRouter();
  const owners = user?.memberships.filter((m) => m.role === "FARM_OWNER") ?? [],
    farm =
      owners.find((m) => m.farmId === params.get("farm")) ??
      (!params.has("farm") ? owners[0] : undefined);
  return (
    <AppShell
      pageTitle={titles[view]}
      eyebrow="FARM FINANCES"
      selectedFarmId={farm?.farmId}
      subtitle={farm?.farmName}
    >
      <label className="mb-4 mr-4 inline-grid max-w-full gap-1 text-sm font-semibold">
        Farm{" "}
        <select
          className="min-w-0 max-w-full rounded-lg border border-[#b8ccbf] bg-white px-3 py-2 font-normal"
          value={farm?.farmId ?? ""}
          onChange={(e) => router.push(url("overview", e.target.value))}
        >
          {!farm && <option value="">Choose an owned farm</option>}
          {owners.map((m) => (
            <option key={m.farmId} value={m.farmId}>
              {m.farmName ?? "Assigned farm"}
            </option>
          ))}
        </select>
      </label>
      {user && farm ? (
        <Content
          key={[
            user.id,
            view,
            farm.farmId,
            params.get("batch"),
            params.get("record"),
          ].join("/")}
          view={view}
          user={user.id}
          farm={farm.farmId}
          batch={params.get("batch") ?? ""}
          record={params.get("record") ?? ""}
        />
      ) : (
        <p>Choose a farm you own to view its finances.</p>
      )}
    </AppShell>
  );
}
export function CostingPage({ view }: { view: View }) {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER"]}>
      <Suspense fallback={<p>Loading farm finances…</p>}>
        <Workspace view={view} />
      </Suspense>
    </RequireAuth>
  );
}
