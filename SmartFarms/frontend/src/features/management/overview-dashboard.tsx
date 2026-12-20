"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Feather,
  Filter,
  Home,
  Layers,
  RefreshCw,
  RotateCcw,
  Thermometer,
  Users,
  Wifi,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  fetchOverviewSummary,
  type OverviewPriorityAlert,
} from "@/lib/overview-api";
import { useScopeFilter } from "@/providers/scope-provider";

function formatAlertTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Just now";
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function priorityPillClasses(priority: OverviewPriorityAlert["priority"]) {
  switch (priority) {
    case "Critical":
      return "bg-[#fee2e2] text-[#991b1b]";
    case "High":
      return "bg-[#fef3c7] text-[#92400e]";
    case "Medium":
      return "bg-[#e0f2fe] text-[#075985]";
    default:
      return "bg-[#f3f6f3] text-[#34483e]";
  }
}

interface SummaryCardProps {
  title: string;
  value: number;
  caption: string;
  href: string;
  tone: keyof typeof TILE_TONE_CLASSES;
  icon: React.ReactNode;
}

function SummaryCard({
  title,
  value,
  caption,
  href,
  tone,
  icon,
}: SummaryCardProps) {
  return (
    <Link
      href={href}
      className="sf-card group flex flex-col justify-between p-5 transition duration-150 hover:border-[#24684d]/50 hover:bg-[#fbfdfb] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#24684d]"
    >
      <div className="flex items-start justify-between gap-3">
        <span
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES[tone]}`}
        >
          {icon}
        </span>
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#657a70] transition group-hover:text-[#24684d]">
          Open
          <ArrowUpRight
            size={14}
            aria-hidden="true"
            className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
          />
        </span>
      </div>

      <div className="mt-4">
        <p className="text-xs font-semibold text-[#657a70]">{title}</p>
        <p className="mt-1 text-3xl font-bold tracking-tight text-[#173d30]">
          {value.toLocaleString()}
        </p>
        <p className="mt-1 text-xs text-[#657a70]">{caption}</p>
      </div>
    </Link>
  );
}

function SummaryCardSkeleton() {
  return (
    <div className="sf-card animate-pulse p-5">
      <div className="flex items-start justify-between">
        <div className="h-11 w-11 rounded-[10px] bg-[#e2ebe3]" />
        <div className="h-4 w-10 rounded bg-[#e2ebe3]" />
      </div>
      <div className="mt-4 space-y-2">
        <div className="h-3.5 w-24 rounded bg-[#e2ebe3]" />
        <div className="h-8 w-16 rounded bg-[#e2ebe3]" />
        <div className="h-3 w-32 rounded bg-[#f1f4f1]" />
      </div>
    </div>
  );
}

function OverviewContent({ role }: { role: "owner" | "manager" }) {
  const { farmId, shedId, setFarmId, setShedId, resetScope, buildHref } =
    useScopeFilter();
  const home = role === "owner" ? "/dashboard/owner" : "/dashboard/manager";

  const query = useQuery({
    queryKey: ["overview-summary", farmId || "all", shedId || "all"],
    queryFn: () =>
      fetchOverviewSummary({
        farmId: farmId || undefined,
        shedId: shedId || undefined,
      }),
    staleTime: 15_000,
  });

  // If the stored/URL shedId is no longer valid for the user's authorized scope, reset cleanly.
  useEffect(() => {
    if (query.isError && (farmId || shedId)) {
      resetScope();
    }
  }, [query.isError, farmId, shedId, resetScope]);

  const data = query.data;
  const hasActiveFilter = Boolean(farmId || shedId);

  const scopeLabel = data
    ? data.scope.shedName
      ? `${data.scope.resolvedFarmName ?? data.scope.farmName ?? "Farm"} · ${data.scope.shedName}`
      : data.scope.farmName
        ? `${data.scope.farmName} · All Sheds`
        : "All Farms · All Sheds"
    : "Loading scope…";

  const effectiveFarmForLinks =
    data?.scope.resolvedFarmId ?? farmId ?? data?.farms[0]?.id ?? "";

  const cards: SummaryCardProps[] = data
    ? [
        {
          title: "Total Farms",
          value: data.kpis.totalFarms,
          caption:
            data.scope.isAllFarms && !data.scope.shedId
              ? "Accessible farms"
              : data.scope.resolvedFarmName ?? "Selected farm",
          href: buildHref(`${home}/farms`),
          tone: "mint",
          icon: <Building2 size={20} aria-hidden="true" />,
        },
        {
          title: "Total Sheds",
          value: data.kpis.totalSheds,
          caption: data.scope.shedId ? "Selected shed" : "Registered sheds",
          href: buildHref(`${home}/sheds`),
          tone: "sage",
          icon: <Home size={20} aria-hidden="true" />,
        },
        {
          title: "Active Sheds",
          value: data.kpis.activeSheds,
          caption:
            data.kpis.totalSheds > 0
              ? `of ${data.kpis.totalSheds} total sheds`
              : "No sheds registered",
          href: buildHref(`${home}/sheds`, { status: "active" }),
          tone: "emerald",
          icon: <CheckCircle2 size={20} aria-hidden="true" />,
        },
        {
          title: "Active Batches",
          value: data.kpis.activeBatches,
          caption:
            data.kpis.activeBatches === 1
              ? "Active flock cycle"
              : "Active flock cycles",
          href: buildHref("/production/batches", {
            farm: effectiveFarmForLinks || undefined,
            status: "Active",
          }),
          tone: "sky",
          icon: <Layers size={20} aria-hidden="true" />,
        },
        {
          title: "Team Members",
          value: data.kpis.teamMembers,
          caption: data.scope.shedId
            ? `Farm team (${data.scope.resolvedFarmName ?? "associated farm"})`
            : "Active farm staff",
          href: buildHref(`${home}/team`, {
            farm: effectiveFarmForLinks || undefined,
          }),
          tone: "indigo",
          icon: <Users size={20} aria-hidden="true" />,
        },
        {
          title: "Connected Devices",
          value: data.kpis.connectedDevices,
          caption:
            data.kpis.totalDevices > 0
              ? `of ${data.kpis.totalDevices} registered online`
              : "No devices registered",
          href:
            role === "owner"
              ? buildHref("/dashboard/owner/devices", {
                  farm: effectiveFarmForLinks || undefined,
                  connectivity: "connected",
                })
              : buildHref("/environment/nodes", {
                  farm: effectiveFarmForLinks || undefined,
                  connectivity: "connected",
                }),
          tone: "purple",
          icon: <Wifi size={20} aria-hidden="true" />,
        },
      ]
    : [];

  return (
    <AppShell
      eyebrow={role === "owner" ? "OWNER / OVERVIEW" : "MANAGER / OVERVIEW"}
      pageTitle="Overview"
      subtitle="A clear daily summary of your farms, sheds, active flocks, and priority alerts."
      hideHeaderFarmSelector
      selectedFarmId={effectiveFarmForLinks || undefined}
    >
      <div className="space-y-6">
        {/* Section B — Farm and Shed Filters */}
        <section
          aria-label="Farm and shed filters"
          className="sf-card p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:max-w-2xl">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="overview-farm-filter"
                  className="text-xs font-semibold text-[#173d30]"
                >
                  Farm
                </label>
                <select
                  id="overview-farm-filter"
                  value={farmId}
                  onChange={(e) => setFarmId(e.target.value)}
                  disabled={query.isLoading && !data}
                  className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-[#f8faf8] px-3 text-sm font-medium text-[#173d30] outline-none transition focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/15"
                >
                  <option value="">All Farms</option>
                  {(data?.farms ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="overview-shed-filter"
                  className="text-xs font-semibold text-[#173d30]"
                >
                  Shed
                </label>
                <select
                  id="overview-shed-filter"
                  value={shedId}
                  onChange={(e) => setShedId(e.target.value)}
                  disabled={query.isLoading && !data}
                  className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-[#f8faf8] px-3 text-sm font-medium text-[#173d30] outline-none transition focus:border-[#24684d] focus:bg-white focus:ring-2 focus:ring-[#24684d]/15"
                >
                  <option value="">All Sheds</option>
                  {(data?.sheds ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {farmId ? s.name : `${s.name} (${s.farmName})`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#e5f2e8] px-3 py-1.5 text-xs font-semibold text-[#173d30]">
                <Filter size={13} aria-hidden="true" className="text-[#24684d]" />
                <span>{scopeLabel}</span>
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetScope}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#34483e] transition hover:bg-[#f3f6f3] hover:text-[#173d30]"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  Reset filters
                </button>
              )}

              <button
                type="button"
                aria-label="Refresh overview"
                onClick={() => void query.refetch()}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#173d30] transition hover:bg-[#e5f2e8]"
              >
                <RefreshCw
                  size={13}
                  aria-hidden="true"
                  className={query.isFetching ? "animate-spin" : ""}
                />
                Refresh
              </button>
            </div>
          </div>
        </section>

        {/* Error State */}
        {query.isError && !data && (
          <section
            role="alert"
            className="sf-card border-[#fecaca] bg-[#fef2f2] p-5 text-sm text-[#991b1b]"
          >
            <p className="font-semibold">
              We could not load your farm summary right now.
            </p>
            <p className="mt-1 text-xs text-[#7f1d1d]">
              Please check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-[8px] bg-[#991b1b] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#7f1d1d]"
            >
              <RefreshCw size={13} aria-hidden="true" />
              Try again
            </button>
          </section>
        )}

        {/* Section C — Six Interactive Summary Cards */}
        <section aria-label="Key farm metrics">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {query.isLoading && !data
              ? Array.from({ length: 6 }).map((_, idx) => (
                  <SummaryCardSkeleton key={idx} />
                ))
              : cards.map((card) => <SummaryCard key={card.title} {...card} />)}
          </div>
        </section>

        {/* Section D — Priority Alerts */}
        <section aria-label="Priority alerts" className="sf-card p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2ebe3] pb-4">
            <div className="flex items-center gap-3">
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.rose}`}
              >
                <AlertTriangle size={18} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#173d30]">
                  Priority Alerts
                </h2>
                <p className="text-xs text-[#657a70]">
                  {data
                    ? data.alertCounts.openCount > 0
                      ? `${data.alertCounts.openCount} open alert${data.alertCounts.openCount === 1 ? "" : "s"} requiring attention`
                      : "All sheds are clear right now"
                    : "Checking active alerts…"}
                </p>
              </div>
            </div>

            <Link
              href={buildHref("/alerts/center", {
                farm: effectiveFarmForLinks || undefined,
              })}
              className="sf-btn-primary inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-xs"
            >
              View All Alerts
              <ArrowUpRight size={14} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-4">
            {query.isLoading && !data ? (
              <div className="space-y-2.5">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-16 animate-pulse rounded-xl bg-[#f3f6f3]"
                  />
                ))}
              </div>
            ) : !data || data.priorityAlerts.length === 0 ? (
              <div className="rounded-xl bg-[#f3f6f3] px-4 py-6 text-center">
                <p className="text-sm font-semibold text-[#173d30]">
                  No unresolved alerts in this scope
                </p>
                <p className="mt-1 text-xs text-[#657a70]">
                  New heat-stress, power, or sensor issues will appear here
                  automatically.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#e2ebe3]">
                {data.priorityAlerts.map((alert) => (
                  <li key={alert.id} className="py-3 first:pt-0 last:pb-0">
                    <Link
                      href={`/alerts/details?farm=${alert.farmId}&id=${alert.id}`}
                      className="group flex flex-col gap-2 rounded-xl p-2.5 transition hover:bg-[#f3f6f3] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${priorityPillClasses(alert.priority)}`}
                          >
                            {alert.priority}
                          </span>
                          <span className="text-xs font-medium text-[#657a70]">
                            {alert.farmName}
                            {alert.shedName ? ` · ${alert.shedName}` : ""}
                          </span>
                          <span className="rounded bg-[#f1f4f1] px-1.5 py-0.5 text-[10px] font-semibold text-[#34483e]">
                            {alert.status}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-sm font-semibold text-[#173d30] group-hover:text-[#24684d]">
                          {alert.title}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-[#657a70]">
                          {alert.recommendedAction || alert.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 text-xs text-[#657a70]">
                        <span>{formatAlertTime(alert.occurredAt)}</span>
                        <ArrowUpRight
                          size={15}
                          aria-hidden="true"
                          className="text-[#24684d]"
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Section E — Essential Operational Summary */}
        <section
          aria-label="Essential operational summary"
          className="sf-summary-banner p-5 sm:p-6"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#173d30]">
                Current Farm Conditions
              </h2>
              <p className="text-xs text-[#34483e]">
                High-level operational status for {scopeLabel.toLowerCase()}.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <Link
              href={buildHref("/production/batches", {
                farm: effectiveFarmForLinks || undefined,
              })}
              className="flex items-start gap-3 rounded-xl bg-white/90 p-4 transition hover:bg-white"
            >
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}
              >
                <Feather size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#657a70]">
                  Active Flock Population
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#173d30]">
                  {data
                    ? `${data.operationalSummary.totalLiveBirds.toLocaleString()} birds`
                    : "—"}
                </p>
                <p className="mt-0.5 text-xs text-[#24684d]">
                  Open Batch Management →
                </p>
              </div>
            </Link>

            <Link
              href={buildHref("/heat-stress/overview", {
                farm: effectiveFarmForLinks || undefined,
              })}
              className="flex items-start gap-3 rounded-xl bg-white/90 p-4 transition hover:bg-white"
            >
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}
              >
                <Thermometer size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#657a70]">
                  Heat-Stress Status
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#173d30]">
                  {data
                    ? data.operationalSummary.shedsAtHeatRisk > 0
                      ? `${data.operationalSummary.shedsAtHeatRisk} shed${data.operationalSummary.shedsAtHeatRisk === 1 ? "" : "s"} at risk`
                      : "Normal conditions"
                    : "—"}
                </p>
                <p className="mt-0.5 text-xs text-[#24684d]">
                  Open Environmental Monitoring →
                </p>
              </div>
            </Link>

            <Link
              href={buildHref("/power/overview", {
                farm: effectiveFarmForLinks || undefined,
              })}
              className="flex items-start gap-3 rounded-xl bg-white/90 p-4 transition hover:bg-white"
            >
              <span
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
              >
                <Zap size={18} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#657a70]">
                  Power &amp; Generator
                </p>
                <p className="mt-0.5 text-lg font-bold text-[#173d30]">
                  {data
                    ? data.operationalSummary.activeOutages > 0
                      ? `${data.operationalSummary.activeOutages} active outage${data.operationalSummary.activeOutages === 1 ? "" : "s"}`
                      : data.operationalSummary.activeGeneratorSessions > 0
                        ? "Generator running"
                        : "Grid power normal"
                    : "—"}
                </p>
                <p className="mt-0.5 text-xs text-[#24684d]">
                  Open Power &amp; Generator →
                </p>
              </div>
            </Link>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export function OverviewDashboardPage({ role }: { role: "owner" | "manager" }) {
  return (
    <RequireAuth
      allowedRoles={[role === "owner" ? "FARM_OWNER" : "FARM_MANAGER"]}
    >
      <OverviewContent role={role} />
    </RequireAuth>
  );
}
