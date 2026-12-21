"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowUpRight, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { SmartIcon, type SmartIconName } from "@/components/shared/smart-icon";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import { fetchShedDetails } from "@/lib/overview-api";

function formatPkr(amount: number | null): string {
  if (amount === null || !Number.isFinite(amount)) return "—";
  return `Rs. ${Math.round(amount).toLocaleString()}`;
}

function equipmentIcon(type: string): SmartIconName {
  switch (type) {
    case "ventilation_fan":
      return "ventilation";
    case "light":
      return "power";
    case "heater":
      return "temperature";
    case "cooling_pad":
      return "cooling";
    case "air_inlet":
      return "ventilation";
    default:
      return "devices";
  }
}

function formatEquipmentType(type: string): string {
  switch (type) {
    case "ventilation_fan":
      return "Ventilation Fan";
    case "light":
      return "Lighting";
    case "heater":
      return "Heater";
    case "cooling_pad":
      return "Cooling Pad";
    case "air_inlet":
      return "Air Inlet";
    default:
      return type;
  }
}

function ShedDetailsInner({ role }: { role: "owner" | "manager" }) {
  const searchParams = useSearchParams();
  const shedId = searchParams.get("shed") ?? "";
  const home = role === "owner" ? "/dashboard/owner" : "/dashboard/manager";

  const query = useQuery({
    queryKey: ["shed-details", shedId],
    enabled: Boolean(shedId),
    queryFn: () => fetchShedDetails(shedId),
    staleTime: 15_000,
  });

  const data = query.data;

  return (
    <AppShell
      eyebrow={role === "owner" ? "OWNER / SHED DETAILS" : "MANAGER / SHED DETAILS"}
      pageTitle={data ? data.shed.name : "Shed Details"}
      subtitle={
        data
          ? `${data.shed.farmName} · Independent environment, controller, devices, and batches`
          : "Inspect shed environment, assigned controller, connected devices, and batches."
      }
      hideHeaderFarmSelector
      selectedFarmId={data?.shed.farmId}
    >
      <div className="space-y-6">
        <div>
          <Link
            href={`${home}/sheds${data ? `?farm=${data.shed.farmId}` : ""}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24684d] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Sheds
          </Link>
        </div>

        {!shedId ? (
          <section className="sf-card p-6 text-sm text-[#657a70]">
            Select a shed from the Sheds page to view its details.
          </section>
        ) : query.isError ? (
          <section role="alert" className="sf-card border-[#fecaca] bg-[#fef2f2] p-5 text-sm text-[#991b1b]">
            Could not load shed details.{" "}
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
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="sf-card h-36 animate-pulse p-5" />
            ))}
          </div>
        ) : (
          <>
            {/* Independent Shed Environment */}
            <section className="sf-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}>
                    <SmartIcon name="shed" size={32} animate="hover" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#173d30]">
                      Shed Environment
                    </h2>
                    <p className="text-xs text-[#657a70]">
                      Independent readings for {data.shed.name}
                      {data.environment.riskLevel
                        ? ` · Heat-stress risk: ${data.environment.riskLevel}`
                        : ""}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/environment/conditions?farm=${data.shed.farmId}&shed=${data.shed.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#24684d] hover:underline"
                >
                  Open Environmental Monitoring
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                <div className="group rounded-xl bg-[#f3f6f3] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#657a70]">Temperature</span>
                    <SmartIcon name="temperature" size={28} animate="hover" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {data.environment.temperatureC !== null
                      ? `${data.environment.temperatureC.toFixed(1)} °C`
                      : "—"}
                  </p>
                </div>

                <div className="group rounded-xl bg-[#f3f6f3] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#657a70]">Humidity</span>
                    <SmartIcon name="humidity" size={28} animate="hover" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {data.environment.humidityRh !== null
                      ? `${data.environment.humidityRh.toFixed(1)} %`
                      : "—"}
                  </p>
                </div>

                <div className="group rounded-xl bg-[#f3f6f3] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#657a70]">Ammonia (NH₃)</span>
                    <SmartIcon name="ammonia" size={28} animate="hover" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {data.environment.ammoniaPpm !== null
                      ? `${data.environment.ammoniaPpm.toFixed(1)} ppm`
                      : "—"}
                  </p>
                </div>

                <div className="group rounded-xl bg-[#f3f6f3] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#657a70]">CO₂</span>
                    <SmartIcon name="co2" size={28} animate="hover" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#173d30]">
                    {data.environment.co2Ppm !== null
                      ? `${Math.round(data.environment.co2Ppm)} ppm`
                      : "—"}
                  </p>
                </div>
              </div>
            </section>

            {/* Assigned Controller & Connected Devices */}
            <section className="sf-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.purple}`}>
                    <SmartIcon name="devices" size={32} animate="hover" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#173d30]">
                      Assigned Controller &amp; Connected Devices
                    </h2>
                    <p className="text-xs text-[#657a70]">
                      Hardware controller and equipment linked to {data.shed.name}
                    </p>
                  </div>
                </div>
                {role === "owner" && (
                  <Link
                    href={
                      data.controller
                        ? `/dashboard/owner/devices/details?farm=${data.shed.farmId}&id=${data.controller.id}`
                        : `/dashboard/owner/devices?farm=${data.shed.farmId}`
                    }
                    className="sf-btn-primary inline-flex items-center gap-1 rounded-[8px] px-3.5 py-2 text-xs"
                  >
                    {data.controller ? "Manage Controller & Devices" : "Register Controller"}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                )}
              </div>

              {!data.controller ? (
                <div className="rounded-xl bg-[#f3f6f3] p-5 text-center">
                  <p className="text-sm font-bold text-[#173d30]">
                    No Controller Assigned
                  </p>
                  <p className="mt-1 text-xs text-[#657a70]">
                    {role === "owner"
                      ? "Register a controller for this shed from Devices & Controllers."
                      : "Ask the Farm Owner to register a controller for this shed."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f3f6f3] p-4">
                    <div>
                      <p className="text-sm font-bold text-[#173d30]">
                        {data.controller.name}
                      </p>
                      <p className="font-mono text-xs text-[#657a70]">
                        {data.controller.deviceIdentifier}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                        data.controller.isOnline
                          ? "bg-[#e5f2e8] text-[#173d30]"
                          : "bg-white text-[#657a70]"
                      }`}
                    >
                      {data.controller.isOnline ? (
                        <Wifi size={12} aria-hidden="true" />
                      ) : (
                        <WifiOff size={12} aria-hidden="true" />
                      )}
                      {data.controller.isOnline ? "Online" : "Offline"}
                    </span>
                  </div>

                  {data.equipmentDevices.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {data.equipmentDevices.map((eq) => (
                        <div
                          key={eq.id}
                          className="group rounded-xl border border-[#e2ebe3] bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <SmartIcon
                                name={equipmentIcon(eq.deviceType)}
                                size={30}
                                animate="hover"
                              />
                              <div>
                                <p className="text-sm font-bold text-[#173d30]">
                                  {eq.name}
                                </p>
                                <p className="text-[11px] text-[#657a70]">
                                  {formatEquipmentType(eq.deviceType)} · {eq.controlMode}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                eq.isOn
                                  ? "bg-[#e5f2e8] text-[#173d30]"
                                  : "bg-[#f3f6f3] text-[#657a70]"
                              }`}
                            >
                              {eq.isOn ? "ON" : "OFF"}
                            </span>
                          </div>
                          <p className="mt-2.5 text-xs text-[#657a70]">
                            Activity: <strong className="text-[#173d30]">{eq.activityStatus}</strong> ·{" "}
                            <span className="capitalize">{eq.communicationStatus}</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#657a70]">
                      No equipment devices registered under this controller yet.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Current Batches & Recent Batches */}
            <section className="sf-card p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}>
                    <SmartIcon name="active-batch" size={32} animate="hover" />
                  </span>
                  <div>
                    <h2 className="text-base font-bold text-[#173d30]">
                      Shed Batches
                    </h2>
                    <p className="text-xs text-[#657a70]">
                      {data.currentBatches.length} current · {data.recentBatches.length} recent
                    </p>
                  </div>
                </div>
                <Link
                  href={`/production/batches?farm=${data.shed.farmId}&shed=${data.shed.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#24684d] hover:underline"
                >
                  Open Shed Batch Management
                  <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>

              <div className="space-y-5">
                <div>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#173d30]">
                    Current Batches
                  </h3>
                  {data.currentBatches.length === 0 ? (
                    <p className="rounded-xl bg-[#f3f6f3] p-4 text-xs text-[#657a70]">
                      No active batches in {data.shed.name}.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {data.currentBatches.map((b) => (
                        <Link
                          key={b.id}
                          href={`/production/details?farm=${b.farmId}&shed=${b.shedId}&batch=${b.id}`}
                          className="sf-card group block p-4 transition hover:border-[#24684d]/50"
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-bold text-[#173d30] group-hover:text-[#24684d]">
                              {b.code} ({b.breed})
                            </p>
                            <span className="rounded-full bg-[#e5f2e8] px-2.5 py-0.5 text-[11px] font-bold text-[#173d30]">
                              {b.status}
                            </span>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <span className="text-[#657a70]">Current Chicks</span>
                              <p className="font-bold text-[#173d30]">
                                {b.currentBirds.toLocaleString()}
                              </p>
                            </div>
                            {data.canViewFinancials && (
                              <div>
                                <span className="text-[#657a70]">Total Investment</span>
                                <p className="font-bold text-[#173d30]">
                                  {formatPkr(b.totalInvestmentPkr)}
                                </p>
                              </div>
                            )}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#657a70]">
                    Recent Batches
                  </h3>
                  {data.recentBatches.length === 0 ? (
                    <p className="rounded-xl bg-[#f3f6f3] p-4 text-xs text-[#657a70]">
                      No completed batches recorded for this shed yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {data.recentBatches.slice(0, 4).map((b) => (
                        <Link
                          key={b.id}
                          href={`/production/details?farm=${b.farmId}&shed=${b.shedId}&batch=${b.id}`}
                          className="sf-card group block p-4 transition hover:border-[#24684d]/50"
                        >
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-bold text-[#173d30] group-hover:text-[#24684d]">
                              {b.code} ({b.breed})
                            </p>
                            <span className="rounded-full bg-[#f3f6f3] px-2.5 py-0.5 text-[11px] font-bold text-[#657a70]">
                              {b.status}
                            </span>
                          </div>
                          <p className="mt-2 text-xs text-[#657a70]">
                            Placed {b.placement}
                            {b.ended ? ` · Ended ${b.ended}` : ""}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export function ShedDetailsPage({ role }: { role: "owner" | "manager" }) {
  return (
    <RequireAuth
      allowedRoles={[role === "owner" ? "FARM_OWNER" : "FARM_MANAGER"]}
    >
      <Suspense fallback={null}>
        <ShedDetailsInner role={role} />
      </Suspense>
    </RequireAuth>
  );
}
