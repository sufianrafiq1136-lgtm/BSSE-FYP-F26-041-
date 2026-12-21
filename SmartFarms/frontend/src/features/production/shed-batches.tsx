"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { SmartIcon } from "@/components/shared/smart-icon";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  fetchShedDetails,
  fetchShedFirstBatchesSummary,
  type ShedBatchCardItem,
} from "@/lib/overview-api";
import { useAuth } from "@/providers/auth-provider";

function formatPkr(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return "—";
  return `Rs. ${Math.round(amount).toLocaleString()}`;
}

function BatchCard({
  batch,
  canViewFinancials,
}: {
  batch: ShedBatchCardItem;
  canViewFinancials: boolean;
}) {
  const isActive = batch.status === "Active";
  return (
    <article className="sf-card group flex flex-col justify-between p-5 transition hover:border-[#24684d]/50">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span
              className={`grid h-11 w-11 shrink-0 place-items-center rounded-[10px] ${
                isActive ? TILE_TONE_CLASSES.mint : TILE_TONE_CLASSES.sage
              }`}
            >
              <SmartIcon
                name={isActive ? "active-batch" : "reports"}
                size={30}
                animate="hover"
              />
            </span>
            <div>
              <Link
                href={`/production/details?farm=${batch.farmId}&shed=${batch.shedId}&batch=${batch.id}`}
                className="inline-flex items-center gap-1 text-base font-bold text-[#173d30] hover:text-[#24684d]"
              >
                <span>{batch.code}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
              <p className="text-xs text-[#657a70]">
                {batch.breed} · Placed {batch.placement}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              isActive
                ? "bg-[#e5f2e8] text-[#173d30]"
                : "bg-[#f3f6f3] text-[#657a70]"
            }`}
          >
            {batch.status}
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#f3f6f3] p-3.5 text-xs">
          <div>
            <span className="text-[11px] text-[#657a70]">
              {isActive ? "Current Chicks" : "Placed Chicks"}
            </span>
            <p className="mt-0.5 text-base font-bold text-[#173d30]">
              {(isActive ? batch.currentBirds : batch.chicks).toLocaleString()}
            </p>
          </div>
          {canViewFinancials && (
            <>
              <div>
                <span className="text-[11px] text-[#657a70]">
                  Chick Purchase Cost
                </span>
                <p className="mt-0.5 font-bold text-[#173d30]">
                  {formatPkr(batch.chickPurchaseCostPkr)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[#657a70]">
                  Additional Expenses
                </span>
                <p className="mt-0.5 font-bold text-[#173d30]">
                  {formatPkr(batch.additionalExpensesPkr)}
                </p>
              </div>
              <div>
                <span className="text-[11px] text-[#657a70]">
                  Total Investment
                </span>
                <p className="mt-0.5 text-sm font-bold text-[#24684d]">
                  {formatPkr(batch.totalInvestmentPkr)}
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#e2ebe3] pt-3">
        <Link
          href={`/production/details?farm=${batch.farmId}&shed=${batch.shedId}&batch=${batch.id}`}
          className="sf-btn-primary inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-xs"
        >
          Batch Details
          <ArrowUpRight size={13} aria-hidden="true" />
        </Link>
        {canViewFinancials && (
          <Link
            href={`/costing/overview?farm=${batch.farmId}&batch=${batch.id}`}
            className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
          >
            Financial Breakdown
          </Link>
        )}
      </div>
    </article>
  );
}

function ShedSpecificBatchesView({
  shedId,
  farmParam,
  rolePrefix,
}: {
  shedId: string;
  farmParam: string;
  rolePrefix: string;
}) {
  const query = useQuery({
    queryKey: ["shed-details", shedId],
    queryFn: () => fetchShedDetails(shedId),
    staleTime: 15_000,
  });

  const data = query.data;

  return (
    <AppShell
      eyebrow="BATCH MANAGEMENT / SHED BATCHES"
      pageTitle={data ? `${data.shed.name} — Batches` : "Shed Batches"}
      subtitle={
        data
          ? `${data.shed.farmName} · Current active batches and historical batch records`
          : "Loading shed batch records…"
      }
      hideHeaderFarmSelector
      selectedFarmId={data?.shed.farmId || farmParam || undefined}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/production/batches${farmParam ? `?farm=${farmParam}` : ""}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24684d] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to All Sheds
          </Link>

          {data && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`${rolePrefix}/sheds/details?shed=${data.shed.id}`}
                className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
              >
                Shed Environment &amp; Controller
              </Link>
              <Link
                href={`/production/create?farm=${data.shed.farmId}`}
                className="sf-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs"
              >
                <Plus size={14} aria-hidden="true" />
                New Batch
              </Link>
            </div>
          )}
        </div>

        {query.isError ? (
          <section role="alert" className="sf-card border-[#fecaca] bg-[#fef2f2] p-5 text-sm text-[#991b1b]">
            Could not load batches for this shed.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </section>
        ) : !data ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {Array.from({ length: 2 }).map((_, i) => (
              <div key={i} className="sf-card h-44 animate-pulse p-5" />
            ))}
          </div>
        ) : (
          <>
            {/* Section 1: Current Batches */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#173d30]">
                  Current Batches ({data.currentBatches.length})
                </h2>
                <span className="rounded-full bg-[#e5f2e8] px-3 py-1 text-xs font-semibold text-[#173d30]">
                  Active Lifecycle Only
                </span>
              </div>

              {data.currentBatches.length === 0 ? (
                <section className="sf-card p-6 text-center text-sm text-[#657a70]">
                  No active batches in {data.shed.name} right now.
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.currentBatches.map((b) => (
                    <BatchCard
                      key={b.id}
                      batch={b}
                      canViewFinancials={data.canViewFinancials}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Section 2: Recent Batches */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#173d30]">
                  Recent Batches ({data.recentBatches.length})
                </h2>
                <Link
                  href={`/production/history?farm=${data.shed.farmId}`}
                  className="text-xs font-semibold text-[#24684d] hover:underline"
                >
                  Open Full Batch History →
                </Link>
              </div>

              {data.recentBatches.length === 0 ? (
                <section className="sf-card p-6 text-center text-sm text-[#657a70]">
                  No completed batches recorded for {data.shed.name} yet.
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {data.recentBatches.map((b) => (
                    <BatchCard
                      key={b.id}
                      batch={b}
                      canViewFinancials={data.canViewFinancials}
                    />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

function ShedFirstBatchesInner() {
  const { primaryRole } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const farmParam = searchParams.get("farm") ?? "";
  const shedParam = searchParams.get("shed") ?? "";
  const rolePrefix =
    primaryRole === "FARM_OWNER" ? "/dashboard/owner" : "/dashboard/manager";

  const query = useQuery({
    queryKey: ["batches-shed-summary", farmParam || "all"],
    enabled: !shedParam,
    queryFn: () => fetchShedFirstBatchesSummary(farmParam || undefined),
    staleTime: 15_000,
  });

  if (shedParam) {
    return (
      <ShedSpecificBatchesView
        shedId={shedParam}
        farmParam={farmParam}
        rolePrefix={rolePrefix}
      />
    );
  }

  const data = query.data;
  const firstFarmId = data?.farms[0]?.id ?? farmParam;

  const handleFarmChange = (nextFarmId: string) => {
    if (nextFarmId) {
      router.replace(`/production/batches?farm=${nextFarmId}`);
    } else {
      router.replace("/production/batches");
    }
  };

  return (
    <AppShell
      eyebrow="FARM OPERATIONS / BATCH MANAGEMENT"
      pageTitle="Batch Management"
      subtitle="Select a farm and open any shed to manage its current and recent broiler batches."
      hideHeaderFarmSelector
      selectedFarmId={farmParam || firstFarmId || undefined}
    >
      <div className="space-y-6">
        {/* Section 1: Farm Selection & Actions */}
        <section className="sf-card p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
                Farm
                <select
                  id="batches-farm-filter"
                  value={farmParam}
                  onChange={(e) => handleFarmChange(e.target.value)}
                  className="h-10 min-w-[200px] rounded-[8px] border border-[#d6e3d8] bg-[#f8faf8] px-3 text-sm font-medium text-[#173d30]"
                >
                  <option value="">All Farms</option>
                  {(data?.farms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => void query.refetch()}
                className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
              >
                <RefreshCw
                  size={13}
                  aria-hidden="true"
                  className={query.isFetching ? "animate-spin" : ""}
                />
                Refresh
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {firstFarmId && (
                <>
                  <Link
                    href={`/production/create?farm=${farmParam || firstFarmId}`}
                    className="sf-btn-primary inline-flex h-10 items-center gap-1.5 rounded-[8px] px-4 text-xs"
                  >
                    <Plus size={14} aria-hidden="true" />
                    New Batch
                  </Link>
                  <Link
                    href={`/production/history?farm=${farmParam || firstFarmId}`}
                    className="inline-flex h-10 items-center rounded-[8px] border border-[#d6e3d8] bg-white px-3.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                  >
                    Batch History
                  </Link>
                  <Link
                    href={`/production/analytics?farm=${farmParam || firstFarmId}`}
                    className="inline-flex h-10 items-center rounded-[8px] border border-[#d6e3d8] bg-white px-3.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                  >
                    Flock Analytics
                  </Link>
                </>
              )}
            </div>
          </div>
        </section>

        {query.isError ? (
          <section role="alert" className="sf-card border-[#fecaca] bg-[#fef2f2] p-5 text-sm text-[#991b1b]">
            Could not load batch summary.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </section>
        ) : !data ? (
          <div className="space-y-4">
            <div className="sf-summary-banner h-28 animate-pulse" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="sf-card h-48 animate-pulse p-5" />
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Section 2: Overall Batch & Financial Summary Bar */}
            <section
              aria-label="Overall batch and financial summary"
              className="sf-summary-banner p-5 sm:p-6"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#173d30]">
                  Overall Batch Summary
                </h2>
                <span className="text-xs font-medium text-[#34483e]">
                  {data.summary.totalSheds} sheds ·{" "}
                  {data.summary.totalHistoricalBatches} total historical batches
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-5">
                <div className="rounded-xl bg-white/90 p-3.5">
                  <p className="text-[11px] font-semibold text-[#657a70]">
                    Active Batches
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {data.summary.activeBatches}
                  </p>
                  <p className="text-[11px] text-[#657a70]">
                    {data.summary.completedBatches} completed
                  </p>
                </div>

                <div className="rounded-xl bg-white/90 p-3.5">
                  <p className="text-[11px] font-semibold text-[#657a70]">
                    Current Chicks
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#173d30]">
                    {data.summary.totalCurrentChicks.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-[#657a70]">
                    Across active batches
                  </p>
                </div>

                {data.canViewFinancials && (
                  <>
                    <div className="rounded-xl bg-white/90 p-3.5">
                      <p className="text-[11px] font-semibold text-[#657a70]">
                        Chick Purchase Cost
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#173d30]">
                        {formatPkr(data.summary.totalChickPurchaseCostPkr)}
                      </p>
                      <p className="text-[11px] text-[#657a70]">
                        Current batches
                      </p>
                    </div>

                    <div className="rounded-xl bg-white/90 p-3.5">
                      <p className="text-[11px] font-semibold text-[#657a70]">
                        Additional Expenses
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#173d30]">
                        {formatPkr(data.summary.totalAdditionalExpensesPkr)}
                      </p>
                      <p className="text-[11px] text-[#657a70]">
                        Feed, medicine &amp; fuel
                      </p>
                    </div>

                    <div className="rounded-xl bg-white p-3.5 ring-1 ring-[#24684d]/25">
                      <p className="text-[11px] font-semibold text-[#24684d]">
                        Total Investment
                      </p>
                      <p className="mt-1 text-xl font-bold text-[#173d30]">
                        {formatPkr(data.summary.totalInvestmentPkr)}
                      </p>
                      <p className="text-[11px] text-[#657a70]">
                        Current batches to date
                      </p>
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Section 3: Clickable Shed Cards */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#173d30]">
                Sheds ({data.sheds.length})
              </h2>

              {data.sheds.length === 0 ? (
                <section className="sf-card p-8 text-center">
                  <p className="text-sm font-semibold text-[#173d30]">
                    No sheds found in this scope
                  </p>
                  <p className="mt-1 text-xs text-[#657a70]">
                    Add sheds under Farms &amp; Sheds before creating batches.
                  </p>
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {data.sheds.map((shed) => (
                    <article
                      key={shed.shedId}
                      className="sf-card group flex flex-col justify-between p-5 transition hover:border-[#24684d]/50"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3">
                            <span
                              className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.sage}`}
                            >
                              <SmartIcon
                                name={
                                  shed.currentBatchCount > 0
                                    ? "active-shed"
                                    : "shed"
                                }
                                size={34}
                                animate="hover"
                              />
                            </span>
                            <div className="min-w-0">
                              <Link
                                href={`/production/batches?farm=${shed.farmId}&shed=${shed.shedId}`}
                                className="inline-flex items-center gap-1 text-base font-bold text-[#173d30] hover:text-[#24684d]"
                              >
                                <span className="truncate">{shed.shedName}</span>
                                <ArrowUpRight size={15} aria-hidden="true" />
                              </Link>
                              <p className="truncate text-xs text-[#657a70]">
                                {shed.farmName}
                              </p>
                            </div>
                          </div>

                          <span
                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              shed.currentBatchCount > 0
                                ? "bg-[#e5f2e8] text-[#173d30]"
                                : "bg-[#f3f6f3] text-[#657a70]"
                            }`}
                          >
                            {shed.currentBatchCount} active
                          </span>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                          <div>
                            <p className="text-[11px] text-[#657a70]">
                              Current Batches
                            </p>
                            <p className="font-bold text-[#173d30]">
                              {shed.currentBatchCount}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#657a70]">
                              Recent Batches
                            </p>
                            <p className="font-bold text-[#173d30]">
                              {shed.recentBatchCount}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-[#657a70]">
                              Current Chicks
                            </p>
                            <p className="font-bold text-[#173d30]">
                              {shed.currentChicks.toLocaleString()}
                            </p>
                          </div>
                          {data.canViewFinancials && (
                            <div>
                              <p className="text-[11px] text-[#657a70]">
                                Current Investment
                              </p>
                              <p className="font-bold text-[#24684d]">
                                {formatPkr(shed.totalInvestmentPkr)}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 border-t border-[#e2ebe3] pt-3">
                        <Link
                          href={`/production/batches?farm=${shed.farmId}&shed=${shed.shedId}`}
                          className="sf-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs"
                        >
                          View Batches
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export function ShedFirstBatchesPage() {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER", "FARM_MANAGER"]}>
      <Suspense fallback={null}>
        <ShedFirstBatchesInner />
      </Suspense>
    </RequireAuth>
  );
}
