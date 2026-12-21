"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ClipboardList,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  Shield,
  Thermometer,
  Wifi,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { SmartIcon } from "@/components/shared/smart-icon";
import { AddTeamMemberModal } from "./add-team-member-modal";
import { ApiError, api } from "@/lib/api";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  fetchOverviewSummary,
  fetchScopedTeam,
} from "@/lib/overview-api";
import { formatRoleLabel, useAuth } from "@/providers/auth-provider";
import { useScopeFilter } from "@/providers/scope-provider";
import type {
  AuthMembership,
  ControllerDeviceSummary,
  FarmRole,
} from "@/types/auth";
import {
  Field,
  SaveForm,
  StatusSelect,
  useRecords,
} from "./controls";

type View = "overview" | "farms" | "sheds" | "team" | "devices";

const titles: Record<View, string> = {
  overview: "Overview",
  farms: "Farms",
  sheds: "Sheds",
  team: "Team Management",
  devices: "Devices & Controllers",
};

const subtitles: Record<View, string> = {
  overview: "Farm summary and daily operations.",
  farms: "Select a farm to inspect sheds, batches, and team members.",
  sheds: "Monitor shed status, capacity, active batches, and conditions.",
  team: "Manage farm managers and workers across your authorized farms.",
  devices:
    "Manage on-site controller devices and check live connectivity status.",
};

function readQueryParam(name: string, fallback = ""): string {
  if (typeof window === "undefined") return fallback;
  return new URLSearchParams(window.location.search).get(name) ?? fallback;
}

function isControllerConnected(device: ControllerDeviceSummary): boolean {
  if (!device.isActive || device.revokedAt || !device.lastSeenAt) return false;
  const ageMs = Date.now() - new Date(device.lastSeenAt).getTime();
  return Number.isFinite(ageMs) && ageMs <= 15 * 60 * 1000;
}

function riskBadgeClasses(level: string | null) {
  switch (level) {
    case "High":
      return "bg-[#fee2e2] text-[#991b1b]";
    case "Medium":
      return "bg-[#fef3c7] text-[#92400e]";
    case "Low":
      return "bg-[#e5f2e8] text-[#173d30]";
    default:
      return "bg-[#f3f6f3] text-[#657a70]";
  }
}

function FarmsCardsView({ home }: { home: string }) {
  const { farmId, setFarmId } = useScopeFilter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(() => readQueryParam("status", "all"));

  const overview = useQuery({
    queryKey: ["overview-summary", "all", "all"],
    queryFn: () => fetchOverviewSummary(),
    staleTime: 15_000,
  });

  if (overview.isError) {
    return (
      <section role="alert" className="sf-panel text-sm text-[#991b1b]">
        Could not load your farms.{" "}
        <button
          type="button"
          onClick={() => void overview.refetch()}
          className="underline"
        >
          Try again
        </button>
      </section>
    );
  }

  if (!overview.data) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="sf-card h-44 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  const farms = overview.data.farms.filter((f) => {
    const matchesSearch = (
      f.name +
      " " +
      f.code +
      " " +
      (f.locationName ?? "")
    )
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus =
      status === "all" || f.isActive === (status === "active");
    const matchesScope = !farmId || f.id === farmId;
    return matchesSearch && matchesStatus && matchesScope;
  });

  return (
    <div className="space-y-5">
      <section className="sf-card p-4">
        <div className="sf-toolbar justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Search farms
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Farm name, code, or location…"
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
              >
                <option value="all">All farms</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>

          {farmId && (
            <button
              type="button"
              onClick={() => setFarmId("")}
              className="rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
            >
              Show all farms
            </button>
          )}
        </div>
      </section>

      {farms.length === 0 ? (
        <section className="sf-card p-8 text-center">
          <p className="text-sm font-semibold text-[#173d30]">
            No matching farms found
          </p>
          <p className="mt-1 text-xs text-[#657a70]">
            Try clearing your search or status filter.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {farms.map((farm) => (
            <article
              key={farm.id}
              className="sf-card group flex flex-col justify-between p-5 transition hover:border-[#24684d]/50"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.mint}`}
                    >
                      <SmartIcon name="farm" size={34} animate="hover" />
                    </span>
                    <div className="min-w-0">
                      <Link
                        href={`${home}/sheds?farm=${farm.id}`}
                        onClick={() => setFarmId(farm.id)}
                        className="group inline-flex items-center gap-1 text-base font-bold text-[#173d30] hover:text-[#24684d]"
                      >
                        <span className="truncate">{farm.name}</span>
                        <ArrowUpRight
                          size={15}
                          aria-hidden="true"
                          className="shrink-0 opacity-70 group-hover:opacity-100"
                        />
                      </Link>
                      <p className="text-xs text-[#657a70]">
                        Code: {farm.code} · {formatRoleLabel(farm.role)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      farm.isActive
                        ? "bg-[#e5f2e8] text-[#173d30]"
                        : "bg-[#f3f6f3] text-[#657a70]"
                    }`}
                  >
                    {farm.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                {farm.locationName && (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#657a70]">
                    <MapPin size={13} aria-hidden="true" />
                    {farm.locationName}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#f3f6f3] p-3">
                  <div>
                    <p className="text-[11px] font-medium text-[#657a70]">
                      Sheds
                    </p>
                    <p className="text-lg font-bold text-[#173d30]">
                      {farm.activeShedCount}
                      <span className="text-xs font-normal text-[#657a70]">
                        {" "}
                        / {farm.shedCount} active
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-[#657a70]">
                      Active Batches
                    </p>
                    <p className="text-lg font-bold text-[#173d30]">
                      {farm.activeBatchCount}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#e2ebe3] pt-3.5">
                <Link
                  href={`${home}/sheds?farm=${farm.id}`}
                  onClick={() => setFarmId(farm.id)}
                  className="sf-btn-primary inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-xs"
                >
                  Open Sheds
                </Link>
                <Link
                  href={`/production/batches?farm=${farm.id}`}
                  onClick={() => setFarmId(farm.id)}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                >
                  Batches
                </Link>
                <Link
                  href={`${home}/team?farm=${farm.id}`}
                  onClick={() => setFarmId(farm.id)}
                  className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                >
                  Team
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function ShedsCardsView({
  primaryFarm,
  isOwnerRole,
  home,
}: {
  primaryFarm?: AuthMembership;
  isOwnerRole: boolean;
  home: string;
}) {
  const queryClient = useQueryClient();
  const { farmId, shedId, setFarmId, setShedId, resetScope } = useScopeFilter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(() => readQueryParam("status", "all"));
  const [createFarmId, setCreateFarmId] = useState(
    () => farmId || primaryFarm?.farmId || "",
  );

  const overview = useQuery({
    queryKey: ["overview-summary", farmId || "all", shedId || "all"],
    queryFn: () =>
      fetchOverviewSummary({
        farmId: farmId || undefined,
        shedId: shedId || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["overview-summary"] });
    await overview.refetch();
  };

  if (overview.isError) {
    return (
      <section role="alert" className="sf-panel text-sm text-[#991b1b]">
        Could not load sheds.{" "}
        <button
          type="button"
          onClick={() => void overview.refetch()}
          className="underline"
        >
          Try again
        </button>
      </section>
    );
  }

  if (!overview.data) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="sf-card h-48 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  const ownerFarms = overview.data.farms.filter((f) => f.role === "FARM_OWNER");
  const targetCreateFarmId =
    farmId && ownerFarms.some((f) => f.id === farmId)
      ? farmId
      : createFarmId && ownerFarms.some((f) => f.id === createFarmId)
        ? createFarmId
        : ownerFarms[0]?.id ?? "";

  const visibleSheds = overview.data.sheds.filter((s) => {
    if (shedId && s.id !== shedId) return false;
    const matchesSearch = (
      s.name +
      " " +
      s.farmName +
      " " +
      (s.activeBatchCode ?? "")
    )
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus =
      status === "all" || s.isActive === (status === "active");
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-5">
      {isOwnerRole && ownerFarms.length > 0 && (
        <section className="sf-panel">
          <h2>Add a shed</h2>
          <SaveForm
            submit="Add shed"
            refresh={invalidateAll}
            action={(d) => {
              const chosenFarm = String(d.get("farmId") || targetCreateFarmId);
              return api.post(`/api/v1/farms/${chosenFarm}/sheds`, {
                name: d.get("name"),
              });
            }}
          >
            {ownerFarms.length > 1 && (
              <label>
                Farm
                <select
                  name="farmId"
                  value={targetCreateFarmId}
                  onChange={(e) => setCreateFarmId(e.target.value)}
                >
                  {ownerFarms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Field name="name" label="Shed name" />
          </SaveForm>
        </section>
      )}

      <section className="sf-card p-4">
        <div className="sf-toolbar justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Farm
              <select
                value={farmId}
                onChange={(e) => setFarmId(e.target.value)}
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
              >
                <option value="">All Farms</option>
                {overview.data.farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Search sheds
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Shed name or batch…"
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
              >
                <option value="all">All sheds</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>

          {(farmId || shedId || status !== "all") && (
            <button
              type="button"
              onClick={() => {
                resetScope();
                setStatus("all");
                setSearch("");
              }}
              className="rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-2 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
            >
              Reset filters
            </button>
          )}
        </div>
      </section>

      {visibleSheds.length === 0 ? (
        <section className="sf-card p-8 text-center">
          <p className="text-sm font-semibold text-[#173d30]">
            No matching sheds found
          </p>
          <p className="mt-1 text-xs text-[#657a70]">
            Adjust your filters or add a new shed above.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleSheds.map((shed) => {
            const canEditShed = ownerFarms.some((f) => f.id === shed.farmId);
            return (
              <article
                key={shed.id}
                className="sf-card group flex flex-col justify-between p-5 transition hover:border-[#24684d]/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.sage}`}
                      >
                        <SmartIcon
                          name={shed.isActive ? "active-shed" : "shed"}
                          size={34}
                          animate="hover"
                        />
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`${home}/sheds/details?shed=${shed.id}`}
                          onClick={() => {
                            setFarmId(shed.farmId);
                            setShedId(shed.id);
                          }}
                          className="group inline-flex items-center gap-1 text-base font-bold text-[#173d30] hover:text-[#24684d]"
                        >
                          <span className="truncate">{shed.name}</span>
                          <ArrowUpRight
                            size={15}
                            aria-hidden="true"
                            className="shrink-0 opacity-70 group-hover:opacity-100"
                          />
                        </Link>
                        <p className="truncate text-xs text-[#657a70]">
                          {shed.farmName}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        shed.isActive
                          ? "bg-[#e5f2e8] text-[#173d30]"
                          : "bg-[#f3f6f3] text-[#657a70]"
                      }`}
                    >
                      {shed.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                    <div>
                      <p className="text-[11px] text-[#657a70]">Controller</p>
                      <p className="truncate font-bold text-[#173d30]">
                        {shed.controllerName ? (
                          <span className="inline-flex items-center gap-1">
                            <span
                              className={`h-2 w-2 rounded-full ${shed.controllerOnline ? "bg-[#24684d]" : "bg-[#94a3b8]"}`}
                            />
                            {shed.controllerName}
                          </span>
                        ) : (
                          <span className="font-medium text-[#657a70]">
                            No Controller Assigned
                          </span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#657a70]">Current Batch</p>
                      <p className="truncate font-bold text-[#173d30]">
                        {shed.activeBatchCode ?? "None"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#657a70]">Live Birds</p>
                      <p className="font-bold text-[#173d30]">
                        {shed.currentBirds !== null
                          ? shed.currentBirds.toLocaleString()
                          : "0"}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#657a70]">
                        Environment
                      </p>
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${riskBadgeClasses(shed.latestRiskLevel)}`}
                      >
                        <Thermometer size={11} aria-hidden="true" />
                        {shed.latestTempC !== null
                          ? `${shed.latestTempC.toFixed(1)}°C`
                          : shed.latestRiskLevel ?? "No data"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#e2ebe3] pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`${home}/sheds/details?shed=${shed.id}`}
                      onClick={() => {
                        setFarmId(shed.farmId);
                        setShedId(shed.id);
                      }}
                      className="sf-btn-primary inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-xs"
                    >
                      Open Shed
                    </Link>
                    <Link
                      href={`/production/batches?farm=${shed.farmId}&shed=${shed.id}`}
                      className="inline-flex items-center gap-1 rounded-[8px] border border-[#d6e3d8] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                    >
                      <Layers size={12} aria-hidden="true" />
                      Batches
                    </Link>
                  </div>

                  {canEditShed && (
                    <details className="mt-2.5 text-xs">
                      <summary className="cursor-pointer font-semibold text-[#24684d]">
                        Edit shed
                      </summary>
                      <div className="mt-2 rounded-lg bg-[#f3f6f3] p-3">
                        <SaveForm
                          submit="Save shed"
                          refresh={invalidateAll}
                          action={(d) =>
                            api.patch(
                              `/api/v1/farms/${shed.farmId}/sheds/${shed.id}`,
                              {
                                name: d.get("name"),
                                isActive: d.get("status") === "active",
                              },
                            )
                          }
                        >
                          <Field
                            label="Shed name"
                            name="name"
                            value={shed.name}
                          />
                          <StatusSelect active={shed.isActive} />
                        </SaveForm>
                      </div>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TeamCardsView({ isOwnerRole }: { isOwnerRole: boolean }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { farmId, shedId, setFarmId } = useScopeFilter();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [status, setStatus] = useState("all");
  const [addModalOpen, setAddModalOpen] = useState(false);

  const operationalMemberships = (user?.memberships ?? []).filter(
    (m) => m.role === "FARM_OWNER" || m.role === "FARM_MANAGER",
  );

  const teamQuery = useQuery({
    queryKey: ["overview-team", farmId || "all", shedId || "all"],
    queryFn: () =>
      fetchScopedTeam({
        farmId: farmId || undefined,
        shedId: shedId || undefined,
      }),
    staleTime: 15_000,
  });

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["overview-summary"] });
    await queryClient.invalidateQueries({ queryKey: ["overview-team"] });
    await teamQuery.refetch();
  };

  const roleSelect = (canAssignManager: boolean, current = "FARM_WORKER") => (
    <label>
      Role
      <select name="role" defaultValue={current}>
        <option value="FARM_WORKER">Farm Worker</option>
        {canAssignManager && (
          <option value="FARM_MANAGER">Farm Manager</option>
        )}
      </select>
    </label>
  );

  if (teamQuery.isError) {
    return (
      <section role="alert" className="sf-panel text-sm text-[#991b1b]">
        Could not load team members.{" "}
        <button
          type="button"
          onClick={() => void teamQuery.refetch()}
          className="underline"
        >
          Try again
        </button>
      </section>
    );
  }

  if (!teamQuery.data) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="sf-card h-44 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  const availableRoles: Array<FarmRole> = Array.from(
    new Set<FarmRole>([
      "FARM_MANAGER",
      "FARM_WORKER",
      ...teamQuery.data.map((m) => m.role),
    ]),
  );

  const members = teamQuery.data.filter((m) => {
    const matchesSearch = (
      m.name +
      " " +
      m.username +
      " " +
      m.farmName +
      " " +
      formatRoleLabel(m.role)
    )
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesRole = roleFilter === "all" || m.role === roleFilter;
    const matchesStatus =
      status === "all" || m.isActive === (status === "active");
    return matchesSearch && matchesRole && matchesStatus;
  });

  const teamBase = isOwnerRole
    ? "/dashboard/owner/team"
    : "/dashboard/manager/team";

  return (
    <div className="space-y-5">
      {/* Compact Header Action & Filter Bar */}
      <section className="sf-card p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
          <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Search team
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, username, role…"
                className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal text-[#173d30] outline-none focus:border-[#24684d]"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Farm Assignment
              <select
                value={farmId}
                onChange={(e) => setFarmId(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
              >
                <option value="">All Farms</option>
                {operationalMemberships.map((m) => (
                  <option key={m.farmId} value={m.farmId}>
                    {m.farmName}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Role
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
              >
                <option value="all">All Roles</option>
                {availableRoles.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleLabel(r)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
            {shedId && (
              <span className="text-xs font-medium text-[#657a70]">
                Farm-level assignments
              </span>
            )}
            {operationalMemberships.length > 0 && (
              <button
                type="button"
                onClick={() => setAddModalOpen(true)}
                className="sf-btn-primary inline-flex h-9 items-center gap-1.5 rounded-[8px] px-4 text-xs"
              >
                <Plus size={14} aria-hidden="true" />
                Add Team Member
              </button>
            )}
          </div>
        </div>
      </section>

      <AddTeamMemberModal
        open={addModalOpen}
        memberships={operationalMemberships}
        defaultFarmId={farmId || operationalMemberships[0]?.farmId || ""}
        onClose={() => setAddModalOpen(false)}
        onCreated={invalidateAll}
      />

      {members.length === 0 ? (
        <section className="sf-card p-8 text-center">
          <p className="text-sm font-semibold text-[#173d30]">
            No matching team members found
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {members.map((m) => {
            const isFarmOwnerOnThisFarm =
              isOwnerRole &&
              operationalMemberships.some(
                (fm) => fm.farmId === m.farmId && fm.role === "FARM_OWNER",
              );
            const canEdit =
              m.role !== "FARM_OWNER" &&
              (isFarmOwnerOnThisFarm || m.role === "FARM_WORKER");

            return (
              <article
                key={m.id}
                className="sf-card group flex flex-col justify-between p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.indigo}`}
                      >
                        <SmartIcon name="team" size={32} animate="hover" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-[#173d30]">
                          {m.name}
                        </h3>
                        <p className="truncate text-xs text-[#657a70]">
                          @{m.username}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        m.isActive
                          ? "bg-[#e5f2e8] text-[#173d30]"
                          : "bg-[#f3f6f3] text-[#657a70]"
                      }`}
                    >
                      {m.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Role</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#173d30]">
                        <Shield size={12} aria-hidden="true" />
                        {formatRoleLabel(m.role)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Assigned Farm</span>
                      <span className="truncate font-semibold text-[#173d30]">
                        {m.farmName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Account</span>
                      <span className="capitalize font-medium text-[#34483e]">
                        {m.accountStatus.toLowerCase()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-2.5 border-t border-[#e2ebe3] pt-3 text-xs">
                  {m.role === "FARM_WORKER" && (
                    <Link
                      href={`${teamBase}/tasks?farm=${m.farmId}&worker=${m.userId}`}
                      className="sf-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] px-3 py-2 text-xs"
                    >
                      <ClipboardList size={14} aria-hidden="true" />
                      Tasks
                    </Link>
                  )}

                  {canEdit && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-semibold text-[#24684d]">
                        Edit assignment
                      </summary>
                      <div className="mt-2 rounded-lg bg-[#f3f6f3] p-3">
                        <SaveForm
                          submit="Save assignment"
                          refresh={invalidateAll}
                          action={(d) =>
                            api.patch(
                              `/api/v1/farms/${m.farmId}/members/${m.id}`,
                              {
                                role: d.get("role"),
                                isActive: d.get("status") === "active",
                              },
                            )
                          }
                        >
                          {roleSelect(isFarmOwnerOnThisFarm, m.role)}
                          <StatusSelect active={m.isActive} />
                        </SaveForm>
                      </div>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DevicesCardsView({
  farm,
  ownerFarms,
  onSelectFarm,
}: {
  farm: AuthMembership;
  ownerFarms: AuthMembership[];
  onSelectFarm: (farmId: string) => void;
}) {
  const queryClient = useQueryClient();
  const base = `/api/v1/farms/${farm.farmId}`;
  const devices = useRecords<ControllerDeviceSummary>(
    `farms/${farm.farmId}/devices`,
    farm.role === "FARM_OWNER",
  );
  const overview = useQuery({
    queryKey: ["overview-summary", farm.farmId, "all"],
    enabled: farm.role === "FARM_OWNER",
    queryFn: () => fetchOverviewSummary({ farmId: farm.farmId }),
    staleTime: 15_000,
  });

  const [selectedShedId, setSelectedShedId] = useState("");
  const [controllerMode, setControllerMode] = useState<"physical" | "simulated">(
    "physical",
  );
  const [deviceIdentifier, setDeviceIdentifier] = useState("");
  const [regError, setRegError] = useState("");
  const [regPending, setRegPending] = useState(false);

  const [search, setSearch] = useState("");
  const [connectivity, setConnectivity] = useState(() =>
    readQueryParam("connectivity", "all"),
  );
  const [credential, setCredential] = useState<{
    name: string;
    controllerMode?: string;
    deviceIdentifier: string;
    deviceKey: string;
  } | null>(null);

  const refreshDevices = async () => {
    await queryClient.invalidateQueries({ queryKey: ["overview-summary"] });
    await Promise.all([devices.refetch(), overview.refetch()]);
  };

  if (farm.role !== "FARM_OWNER") {
    return (
      <section className="sf-panel text-sm">
        Select a farm where you are the Farm Owner to manage controllers.
      </section>
    );
  }

  if (devices.isError) {
    return (
      <section role="alert" className="sf-panel text-sm text-[#991b1b]">
        Could not load controller devices.{" "}
        <button
          type="button"
          onClick={() => void devices.refetch()}
          className="underline"
        >
          Try again
        </button>
      </section>
    );
  }

  if (!devices.data) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="sf-card h-44 animate-pulse p-5" />
        ))}
      </div>
    );
  }

  const farmSheds = (overview.data?.sheds ?? []).filter(
    (s) => s.farmId === farm.farmId && s.isActive,
  );
  const assignedShedIds = new Set(
    devices.data
      .filter((d) => d.isActive && !d.revokedAt && d.shedId)
      .map((d) => d.shedId as string),
  );
  const selectedShed = farmSheds.find((s) => s.id === selectedShedId) ?? null;

  const handleRegisterController = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (regPending) return;
    if (!selectedShedId) {
      setRegError("Select an active shed without an assigned controller.");
      return;
    }
    setRegPending(true);
    setRegError("");
    try {
      const payload: {
        shedId: string;
        controllerMode: "physical" | "simulated";
        deviceIdentifier?: string;
      } = {
        shedId: selectedShedId,
        controllerMode,
      };
      if (deviceIdentifier.trim()) {
        payload.deviceIdentifier = deviceIdentifier.trim();
      }
      const res = await api.post(`${base}/devices`, payload);
      setCredential(res.data);
      setSelectedShedId("");
      setDeviceIdentifier("");
      await refreshDevices();
    } catch (err) {
      setRegError(
        err instanceof ApiError
          ? err.message
          : "Could not register controller. Please check the shed selection.",
      );
    } finally {
      setRegPending(false);
    }
  };

  const visible = devices.data.filter((d) => {
    const connected = d.isConnected ?? isControllerConnected(d);
    const matchesSearch = (
      d.name +
      " " +
      d.deviceIdentifier +
      " " +
      (d.shedName ?? "") +
      " " +
      (d.controllerMode ?? "physical")
    )
      .toLowerCase()
      .includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (connectivity === "connected") return connected;
    if (connectivity === "offline") return d.isActive && !d.revokedAt && !connected;
    if (connectivity === "revoked") return !d.isActive || Boolean(d.revokedAt);
    return true;
  });

  return (
    <div className="space-y-5">
      <section className="sf-panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="!mb-0">Register a Shed Controller</h2>
            <p className="text-xs text-[#657a70]">
              Choose a farm, shed, and controller type. Simulated controllers automatically create 4 virtual environmental sensors.
            </p>
          </div>
          <Link
            href={`/environment/nodes?farm=${farm.farmId}`}
            className="text-xs font-semibold text-[#24684d] hover:underline"
          >
            View Sensor Nodes →
          </Link>
        </div>

        <form
          onSubmit={(e) => void handleRegisterController(e)}
          noValidate
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="controller-farm-select"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Farm *
              </label>
              <select
                id="controller-farm-select"
                value={farm.farmId}
                disabled={regPending}
                onChange={(e) => {
                  onSelectFarm(e.target.value);
                  setSelectedShedId("");
                  setRegError("");
                }}
                className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
              >
                {ownerFarms.map((f) => (
                  <option key={f.farmId} value={f.farmId}>
                    {f.farmName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="controller-shed-select"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Select Shed *
              </label>
              <select
                id="controller-shed-select"
                value={selectedShedId}
                disabled={regPending}
                onChange={(e) => {
                  setSelectedShedId(e.target.value);
                  setRegError("");
                }}
                className={`h-10 w-full rounded-[8px] border bg-white px-3 text-sm ${
                  regError ? "border-[#dc2626]" : "border-[#d6e3d8]"
                }`}
              >
                <option value="">
                  {farmSheds.length > 0
                    ? "Select a shed…"
                    : "No active sheds in this farm"}
                </option>
                {farmSheds.map((s) => {
                  const taken = assignedShedIds.has(s.id);
                  return (
                    <option key={s.id} value={s.id} disabled={taken}>
                      {s.name}
                      {taken ? " (Controller assigned)" : ""}
                    </option>
                  );
                })}
              </select>
              {selectedShed && (
                <p className="mt-1 text-[11px] font-medium text-[#24684d]">
                  Display Name: <strong>{selectedShed.name} Controller</strong>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="controller-mode-select"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Controller Type *
              </label>
              <select
                id="controller-mode-select"
                value={controllerMode}
                disabled={regPending}
                onChange={(e) =>
                  setControllerMode(
                    e.target.value === "simulated" ? "simulated" : "physical",
                  )
                }
                className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
              >
                <option value="physical">Physical (ESP32 Wi-Fi)</option>
                <option value="simulated">Simulated (Virtual 4-Sensor)</option>
              </select>
              <p className="mt-1 text-[11px] text-[#657a70]">
                {controllerMode === "simulated"
                  ? "Auto-creates Temp, Humidity, NH₃ & CO₂ sensors"
                  : "Real ESP32 hardware; no artificial readings"}
              </p>
            </div>

            <div>
              <label
                htmlFor="controller-hw-id"
                className="mb-1 block text-xs font-semibold text-[#173d30]"
              >
                Hardware ID (optional)
              </label>
              <input
                id="controller-hw-id"
                type="text"
                value={deviceIdentifier}
                disabled={regPending}
                onChange={(e) => setDeviceIdentifier(e.target.value)}
                placeholder="Auto-generated if blank"
                className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
              />
            </div>
          </div>

          {regError && (
            <p role="alert" className="text-xs font-medium text-[#dc2626]">
              {regError}
            </p>
          )}

          <div>
            <button
              type="submit"
              disabled={regPending || farmSheds.length === 0}
              className="sf-btn-primary h-10 rounded-[8px] px-5 text-xs"
            >
              {regPending ? "Registering…" : "Register Controller"}
            </button>
          </div>
        </form>

        {credential && (
          <div role="status" className="sf-summary-banner mt-4 p-4 text-sm">
            <strong className="text-[#173d30]">
              {credential.name} registered (
              {credential.controllerMode === "simulated"
                ? "Simulated — 4 virtual sensors created"
                : "Physical ESP32"}
              ) — save these setup credentials
            </strong>
            <p className="mt-1">Controller ID: {credential.deviceIdentifier}</p>
            <p className="break-all">Setup key: {credential.deviceKey}</p>
            <button
              type="button"
              onClick={() => setCredential(null)}
              className="mt-2 rounded-[8px] bg-white px-3 py-1.5 text-xs font-semibold text-[#173d30]"
            >
              Hide setup key
            </button>
          </div>
        )}
      </section>

      <section className="sf-card p-4">
        <div className="sf-toolbar justify-between">
          <div className="flex flex-wrap items-end gap-3">
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Search controllers
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Controller, shed, type, or ID…"
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-normal"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#173d30]">
              Connectivity
              <select
                value={connectivity}
                onChange={(e) => setConnectivity(e.target.value)}
                className="h-9 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-medium"
              >
                <option value="all">All controllers</option>
                <option value="connected">Online (last 15m)</option>
                <option value="offline">Offline</option>
                <option value="revoked">Revoked / Inactive</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => void refreshDevices()}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
          >
            <RefreshCw size={13} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      {visible.length === 0 ? (
        <section className="sf-card p-8 text-center">
          <p className="text-sm font-semibold text-[#173d30]">
            No registered controllers found
          </p>
          <p className="mt-1 text-xs text-[#657a70]">
            {connectivity === "connected"
              ? "No controllers have checked in within the last 15 minutes."
              : "Select a shed above to register a Physical or Simulated controller."}
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((d) => {
            const connected = d.isConnected ?? isControllerConnected(d);
            const revoked = !d.isActive || Boolean(d.revokedAt);
            const isSim = d.controllerMode === "simulated";
            return (
              <article
                key={d.id}
                className="sf-card group flex flex-col justify-between p-5 transition hover:border-[#24684d]/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${
                          isSim ? TILE_TONE_CLASSES.sky : TILE_TONE_CLASSES.purple
                        }`}
                      >
                        <SmartIcon name="devices" size={32} animate="hover" />
                      </span>
                      <div className="min-w-0">
                        <Link
                          href={`/dashboard/owner/devices/details?farm=${d.farmId}&id=${d.id}`}
                          className="inline-flex items-center gap-1 text-base font-bold text-[#173d30] hover:text-[#24684d]"
                        >
                          <span className="truncate">{d.name}</span>
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </Link>
                        <p className="truncate font-mono text-[11px] text-[#657a70]">
                          {d.deviceIdentifier}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        connected
                          ? "bg-[#e5f2e8] text-[#173d30]"
                          : revoked
                            ? "bg-[#fee2e2] text-[#991b1b]"
                            : "bg-[#f3f6f3] text-[#657a70]"
                      }`}
                    >
                      {connected ? (
                        <Wifi size={11} aria-hidden="true" />
                      ) : (
                        <WifiOff size={11} aria-hidden="true" />
                      )}
                      {connected ? "Online" : revoked ? "Revoked" : "Offline"}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        isSim
                          ? "bg-[#e0f2fe] text-[#0369a1]"
                          : "bg-[#f3e8ff] text-[#7e22ce]"
                      }`}
                    >
                      {isSim ? "Simulated" : "Physical (ESP32)"}
                    </span>
                    {isSim && d.simulationRunning && (
                      <span className="rounded-full bg-[#d1fae5] px-2.5 py-0.5 text-[11px] font-bold text-[#047857]">
                        Simulation Running
                      </span>
                    )}
                  </div>

                  <div className="mt-3 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Farm</span>
                      <span className="truncate font-semibold text-[#173d30]">
                        {d.farmName ?? farm.farmName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Assigned Shed</span>
                      <span className="truncate font-semibold text-[#173d30]">
                        {d.shedName ?? "Unassigned"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Equipment Devices</span>
                      <span className="font-bold text-[#173d30]">
                        {d.equipmentDeviceCount ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Registered Sensors</span>
                      <span className="font-bold text-[#173d30]">
                        {d.sensorNodeCount ?? 0}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#657a70]">Last Seen</span>
                      <span className="font-semibold text-[#173d30]">
                        {d.lastSeenAt
                          ? new Date(d.lastSeenAt).toLocaleString()
                          : "Never connected"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 border-t border-[#e2ebe3] pt-3">
                  <Link
                    href={`/dashboard/owner/devices/details?farm=${d.farmId}&id=${d.id}`}
                    className="sf-btn-primary inline-flex items-center gap-1 rounded-[8px] px-3 py-1.5 text-xs"
                  >
                    {isSim ? "Open Simulation & Devices" : "Open Connected Devices"}
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </Link>

                  {!revoked && (
                    <details className="mt-2.5 text-xs">
                      <summary className="cursor-pointer font-semibold text-[#24684d]">
                        Manage controller credentials
                      </summary>
                      <div className="mt-2 space-y-2 rounded-lg bg-[#f3f6f3] p-3">
                        <SaveForm
                          submit="Replace setup key"
                          refresh={refreshDevices}
                          action={async () =>
                            setCredential(
                              (
                                await api.post(
                                  `${base}/devices/${d.id}/rotate-key`,
                                )
                              ).data,
                            )
                          }
                        />
                        <SaveForm
                          submit="Revoke controller access"
                          refresh={refreshDevices}
                          action={async () => {
                            await api.patch(`${base}/devices/${d.id}/revoke`);
                            setCredential(null);
                          }}
                        />
                      </div>
                    </details>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Workspace({
  view,
  home,
  role,
}: {
  view: View;
  home: string;
  role: "owner" | "manager";
}) {
  const { user } = useAuth();
  const { farmId, setFarmId } = useScopeFilter();
  const isOwnerRole = role === "owner";

  const activeFarm =
    user?.memberships.find((m) => m.farmId === farmId) ??
    user?.memberships.find((m) => m.role !== "FARM_WORKER");

  return (
    <AppShell
      eyebrow={isOwnerRole ? "OWNER / MANAGEMENT" : "MANAGER / MANAGEMENT"}
      pageTitle={titles[view]}
      subtitle={subtitles[view]}
      selectedFarmId={activeFarm?.farmId}
      onSelectFarmId={
        view === "devices" ? (id) => setFarmId(id) : undefined
      }
      hideHeaderFarmSelector={view !== "devices"}
    >
      {view === "farms" && <FarmsCardsView home={home} />}
      {view === "sheds" && (
        <ShedsCardsView
          primaryFarm={activeFarm}
          isOwnerRole={isOwnerRole}
          home={home}
        />
      )}
      {view === "team" && <TeamCardsView isOwnerRole={isOwnerRole} />}
      {view === "devices" &&
        (activeFarm ? (
          <DevicesCardsView
            farm={activeFarm}
            ownerFarms={(user?.memberships ?? []).filter(
              (m) => m.role === "FARM_OWNER",
            )}
            onSelectFarm={(id) => setFarmId(id)}
          />
        ) : (
          <section className="sf-panel text-sm">
            No farms are currently assigned to your account.
          </section>
        ))}
    </AppShell>
  );
}

export function FarmPage({
  view,
  role,
}: {
  view: View;
  role: "owner" | "manager";
}) {
  return (
    <RequireAuth
      allowedRoles={[role === "owner" ? "FARM_OWNER" : "FARM_MANAGER"]}
    >
      <Workspace view={view} home={"/dashboard/" + role} role={role} />
    </RequireAuth>
  );
}
