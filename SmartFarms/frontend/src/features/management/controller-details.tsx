"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Play, Plus, Square, Wifi, WifiOff } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { SmartIcon, type SmartIconName } from "@/components/shared/smart-icon";
import { ApiError } from "@/lib/api";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import {
  addControllerEquipment,
  fetchControllerDetails,
  fetchSimulationStatus,
  startControllerSimulation,
  stopControllerSimulation,
} from "@/lib/overview-api";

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

function sensorIcon(type: string): SmartIconName {
  switch (type) {
    case "temperature":
      return "temperature";
    case "humidity":
      return "humidity";
    case "ammonia":
      return "ammonia";
    case "co2":
      return "co2";
    case "main_current":
      return "power";
    case "generator_current":
      return "generator";
    default:
      return "devices";
  }
}

function equipmentLabel(type: string): string {
  switch (type) {
    case "ventilation_fan":
      return "Ventilation Fan";
    case "light":
      return "Light";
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

function ControllerDetailsInner() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const farmId = searchParams.get("farm") ?? "";
  const deviceId = searchParams.get("id") ?? "";

  const [eqName, setEqName] = useState("");
  const [eqType, setEqType] = useState("ventilation_fan");
  const [eqMode, setEqMode] = useState<"manual" | "automatic">("manual");
  const [eqError, setEqError] = useState("");
  const [eqSuccess, setEqSuccess] = useState("");
  const [saving, setSaving] = useState(false);

  const [simPending, setSimPending] = useState(false);
  const [simError, setSimError] = useState("");

  const query = useQuery({
    queryKey: ["controller-details", farmId, deviceId],
    enabled: Boolean(farmId && deviceId),
    queryFn: () => fetchControllerDetails(farmId, deviceId),
    refetchInterval: 5000,
  });

  const isSimulated = query.data?.controller.controllerMode === "simulated";

  const simQuery = useQuery({
    queryKey: ["controller-simulation", farmId, deviceId],
    enabled: Boolean(farmId && deviceId && isSimulated),
    queryFn: () => fetchSimulationStatus(farmId, deviceId),
    refetchInterval: 5000,
  });

  const data = query.data;
  const sim = simQuery.data;

  const handleToggleSimulation = async (action: "start" | "stop") => {
    if (simPending || !farmId || !deviceId) return;
    setSimPending(true);
    setSimError("");
    try {
      if (action === "start") {
        await startControllerSimulation(farmId, deviceId);
      } else {
        await stopControllerSimulation(farmId, deviceId);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["controller-simulation", farmId, deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["controller-details", farmId, deviceId] }),
        queryClient.invalidateQueries({ queryKey: ["overview-summary"] }),
      ]);
      await Promise.all([simQuery.refetch(), query.refetch()]);
    } catch (err) {
      setSimError(
        err instanceof ApiError
          ? err.message
          : `Could not ${action} simulation.`,
      );
    } finally {
      setSimPending(false);
    }
  };

  const handleAddEquipment = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || !farmId || !deviceId) return;
    if (eqName.trim().length < 2) {
      setEqError("Enter a device name (at least 2 characters).");
      return;
    }
    setSaving(true);
    setEqError("");
    setEqSuccess("");
    try {
      await addControllerEquipment(farmId, deviceId, {
        name: eqName.trim(),
        deviceType: eqType,
        controlMode: eqMode,
      });
      setEqName("");
      await queryClient.invalidateQueries({
        queryKey: ["controller-details", farmId, deviceId],
      });
      await query.refetch();
      setEqSuccess("Connected device registered.");
    } catch (err) {
      setEqError(
        err instanceof ApiError
          ? err.message
          : "Could not add connected device.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      eyebrow="OWNER / CONTROLLER DETAILS"
      pageTitle={data ? data.controller.name : "Controller Details"}
      subtitle={
        data
          ? `${data.controller.farmName ?? "Farm"}${data.controller.shedName ? ` · ${data.controller.shedName}` : ""}`
          : "Inspect controller connectivity, environmental sensors, and connected equipment."
      }
      hideHeaderFarmSelector
      selectedFarmId={farmId || undefined}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href={`/dashboard/owner/devices${farmId ? `?farm=${farmId}` : ""}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#24684d] hover:underline"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to Devices &amp; Controllers
          </Link>
          {data?.controller.shedId && (
            <Link
              href={`/dashboard/owner/sheds/details?shed=${data.controller.shedId}`}
              className="text-xs font-semibold text-[#24684d] hover:underline"
            >
              Open Shed Dashboard →
            </Link>
          )}
        </div>

        {!farmId || !deviceId ? (
          <section className="sf-card p-6 text-sm text-[#657a70]">
            Select a controller from Devices &amp; Controllers to inspect its sensors and equipment.
          </section>
        ) : query.isError ? (
          <section role="alert" className="sf-card border-[#fecaca] bg-[#fef2f2] p-5 text-sm text-[#991b1b]">
            Could not load controller details.{" "}
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="font-semibold underline"
            >
              Try again
            </button>
          </section>
        ) : !data ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="sf-card h-36 animate-pulse p-5" />
            ))}
          </div>
        ) : (
          <>
            {/* Controller Summary Card */}
            <section className="sf-card p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <span
                    className={`grid h-12 w-12 place-items-center rounded-[12px] ${
                      isSimulated ? TILE_TONE_CLASSES.sky : TILE_TONE_CLASSES.purple
                    }`}
                  >
                    <SmartIcon name="devices" size={34} animate="hover" />
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-[#173d30]">
                        {data.controller.name}
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          isSimulated
                            ? "bg-[#e0f2fe] text-[#0369a1]"
                            : "bg-[#f3e8ff] text-[#7e22ce]"
                        }`}
                      >
                        {isSimulated ? "Simulated Controller" : "Physical (ESP32 Wi-Fi)"}
                      </span>
                    </div>
                    <p className="font-mono text-xs text-[#657a70]">
                      ID: {data.controller.deviceIdentifier}
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                    data.controller.isConnected
                      ? "bg-[#e5f2e8] text-[#173d30]"
                      : !data.controller.isActive || data.controller.revokedAt
                        ? "bg-[#fee2e2] text-[#991b1b]"
                        : "bg-[#f3f6f3] text-[#657a70]"
                  }`}
                >
                  {data.controller.isConnected ? (
                    <Wifi size={13} aria-hidden="true" />
                  ) : (
                    <WifiOff size={13} aria-hidden="true" />
                  )}
                  {data.controller.isConnected
                    ? "Online"
                    : !data.controller.isActive || data.controller.revokedAt
                      ? "Revoked"
                      : "Offline"}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-[#f3f6f3] p-4 text-xs sm:grid-cols-5">
                <div>
                  <span className="text-[#657a70]">Farm</span>
                  <p className="mt-0.5 font-bold text-[#173d30]">
                    {data.controller.farmName ?? "—"}
                  </p>
                </div>
                <div>
                  <span className="text-[#657a70]">Assigned Shed</span>
                  <p className="mt-0.5 font-bold text-[#173d30]">
                    {data.controller.shedName ?? "Unassigned"}
                  </p>
                </div>
                <div>
                  <span className="text-[#657a70]">Environmental Sensors</span>
                  <p className="mt-0.5 font-bold text-[#173d30]">
                    {data.sensorNodes.length}
                  </p>
                </div>
                <div>
                  <span className="text-[#657a70]">Equipment Devices</span>
                  <p className="mt-0.5 font-bold text-[#173d30]">
                    {data.equipmentDevices.length}
                  </p>
                </div>
                <div>
                  <span className="text-[#657a70]">Last Communication</span>
                  <p className="mt-0.5 font-bold text-[#173d30]">
                    {data.controller.lastSeenAt
                      ? new Date(data.controller.lastSeenAt).toLocaleString()
                      : "Never connected"}
                  </p>
                </div>
              </div>
            </section>

            {/* Simulated Controller Live Control Panel */}
            {isSimulated ? (
              <section className="sf-summary-banner p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-bold text-[#173d30]">
                        Virtual Sensor Simulation
                      </h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          sim?.running
                            ? "bg-[#24684d] text-white"
                            : "bg-white text-[#657a70]"
                        }`}
                      >
                        {sim?.running ? "Running" : "Stopped"}
                      </span>
                      <span className="rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-bold text-[#0369a1]">
                        Simulated Data
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#34483e]">
                      Generates realistic Temperature, Humidity, NH₃, and CO₂ readings every 10 seconds through the backend telemetry ingestion API.
                      {sim?.lastReadingAt
                        ? ` Last reading: ${new Date(sim.lastReadingAt).toLocaleTimeString()}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={simPending || Boolean(sim?.running)}
                      onClick={() => void handleToggleSimulation("start")}
                      className="sf-btn-primary inline-flex h-9 items-center gap-1.5 rounded-[8px] px-4 text-xs"
                    >
                      <Play size={13} aria-hidden="true" />
                      Start Simulation
                    </button>
                    <button
                      type="button"
                      disabled={simPending || !sim?.running}
                      onClick={() => void handleToggleSimulation("stop")}
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#dc2626]/40 bg-white px-4 text-xs font-semibold text-[#991b1b] transition hover:bg-[#fef2f2] disabled:opacity-50"
                    >
                      <Square size={13} aria-hidden="true" />
                      Stop Simulation
                    </button>
                  </div>
                </div>

                {simError && (
                  <p role="alert" className="mt-3 text-xs font-medium text-[#dc2626]">
                    {simError}
                  </p>
                )}
              </section>
            ) : (
              <section className="sf-card border-[#e0e7ff] bg-[#f8faff] p-4 text-xs text-[#34483e]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p>
                    <strong className="text-[#173d30]">
                      Physical ESP32 Wi-Fi Controller:
                    </strong>{" "}
                    Real telemetry is accepted only from verified hardware credentials. Artificial readings are never generated for physical controllers. Physical relay actuation remains pending hardware integration.
                  </p>
                  <Link
                    href={`/environment/nodes?farm=${farmId}`}
                    className="shrink-0 font-semibold text-[#24684d] hover:underline"
                  >
                    Register Physical Sensors →
                  </Link>
                </div>
              </section>
            )}

            {/* Environmental Sensors Section */}
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#173d30]">
                Environmental Sensors ({data.sensorNodes.length})
              </h2>
              {data.sensorNodes.length === 0 ? (
                <section className="sf-card p-6 text-center text-sm text-[#657a70]">
                  No environmental sensors registered on this controller yet.
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {data.sensorNodes.map((sn) => (
                    <article key={sn.id} className="sf-card group p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <SmartIcon name={sensorIcon(sn.type)} size={32} animate="hover" />
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold text-[#173d30]">
                              {sn.name}
                            </h3>
                            <p className="text-[11px] capitalize text-[#657a70]">
                              {sn.source === "simulator" ? "Simulated sensor" : "Physical sensor"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            sn.connected
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {sn.connected ? "Online" : "Offline"}
                        </span>
                      </div>

                      <p className="mt-3 text-2xl font-bold text-[#173d30]">
                        {sn.latestValue !== null ? sn.latestValue : "—"}{" "}
                        <span className="text-xs font-semibold text-[#657a70]">
                          {sn.unit}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] text-[#657a70]">
                        {sn.measuredAt
                          ? `Updated ${new Date(sn.measuredAt).toLocaleTimeString()}`
                          : "Awaiting first reading"}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Register Connected Equipment Device */}
            {data.controller.isActive && !data.controller.revokedAt && (
              <section className="sf-panel">
                <h2>Add Controllable Equipment Device</h2>
                <form
                  onSubmit={(e) => void handleAddEquipment(e)}
                  noValidate
                  className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end"
                >
                  <div>
                    <label
                      htmlFor="eq-name"
                      className="mb-1 block text-xs font-semibold text-[#173d30]"
                    >
                      Device Name *
                    </label>
                    <input
                      id="eq-name"
                      type="text"
                      value={eqName}
                      disabled={saving}
                      onChange={(e) => {
                        setEqName(e.target.value);
                        setEqError("");
                      }}
                      placeholder="e.g., Exhaust Fan 1"
                      className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="eq-type"
                      className="mb-1 block text-xs font-semibold text-[#173d30]"
                    >
                      Equipment Type
                    </label>
                    <select
                      id="eq-type"
                      value={eqType}
                      disabled={saving}
                      onChange={(e) => setEqType(e.target.value)}
                      className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
                    >
                      <option value="ventilation_fan">Ventilation Fan</option>
                      <option value="light">Light</option>
                      <option value="heater">Heater</option>
                      <option value="cooling_pad">Cooling Pad</option>
                      <option value="air_inlet">Air Inlet</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="eq-mode"
                      className="mb-1 block text-xs font-semibold text-[#173d30]"
                    >
                      Control Mode
                    </label>
                    <select
                      id="eq-mode"
                      value={eqMode}
                      disabled={saving}
                      onChange={(e) =>
                        setEqMode(
                          e.target.value === "automatic" ? "automatic" : "manual",
                        )
                      }
                      className="h-10 w-full rounded-[8px] border border-[#d6e3d8] bg-white px-3 text-sm"
                    >
                      <option value="manual">Manual</option>
                      <option value="automatic">Automatic</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="sf-btn-primary inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] px-4 text-xs"
                  >
                    <Plus size={14} aria-hidden="true" />
                    {saving ? "Adding…" : "Add Equipment"}
                  </button>

                  {eqError && (
                    <p role="alert" className="text-xs font-medium text-[#dc2626] sm:col-span-4">
                      {eqError}
                    </p>
                  )}
                  {eqSuccess && (
                    <p role="status" className="text-xs font-semibold text-[#24684d] sm:col-span-4">
                      {eqSuccess}
                    </p>
                  )}
                </form>
              </section>
            )}

            {/* Controllable Equipment Cards */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#173d30]">
                  Controllable Equipment ({data.equipmentDevices.length})
                </h2>
                <span className="rounded-full bg-[#f3f6f3] px-3 py-1 text-[11px] font-medium text-[#657a70]">
                  Simulated commands never operate physical equipment
                </span>
              </div>

              {data.equipmentDevices.length === 0 ? (
                <section className="sf-card p-6 text-center text-sm text-[#657a70]">
                  No controllable equipment registered under this controller yet.
                </section>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {data.equipmentDevices.map((eq) => (
                    <article key={eq.id} className="sf-card group p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-[12px] ${TILE_TONE_CLASSES.mint}`}>
                            <SmartIcon
                              name={equipmentIcon(eq.deviceType)}
                              size={32}
                              animate="hover"
                            />
                          </span>
                          <div>
                            <h3 className="text-base font-bold text-[#173d30]">
                              {eq.name}
                            </h3>
                            <p className="text-xs text-[#657a70]">
                              {equipmentLabel(eq.deviceType)}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            eq.isOn
                              ? "bg-[#e5f2e8] text-[#173d30]"
                              : "bg-[#f3f6f3] text-[#657a70]"
                          }`}
                        >
                          {eq.isOn ? "ON" : "OFF"}
                        </span>
                      </div>

                      <div className="mt-4 space-y-2 rounded-xl bg-[#f3f6f3] p-3 text-xs">
                        <div className="flex justify-between">
                          <span className="text-[#657a70]">Activity</span>
                          <span className="font-semibold text-[#173d30]">
                            {eq.activityStatus}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#657a70]">Mode</span>
                          <span className="capitalize font-semibold text-[#173d30]">
                            {eq.controlMode}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#657a70]">Communication</span>
                          <span
                            className={`capitalize font-bold ${
                              eq.communicationStatus === "online"
                                ? "text-[#24684d]"
                                : eq.communicationStatus === "fault"
                                  ? "text-[#dc2626]"
                                  : "text-[#657a70]"
                            }`}
                          >
                            {eq.communicationStatus}
                          </span>
                        </div>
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

export function ControllerDetailsPage() {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER"]}>
      <Suspense fallback={null}>
        <ControllerDetailsInner />
      </Suspense>
    </RequireAuth>
  );
}
