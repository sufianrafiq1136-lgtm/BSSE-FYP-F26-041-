"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  Cpu,
  DollarSign,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import { useAuth } from "@/providers/auth-provider";
import { fetchFarmControllerDevices } from "@/services/auth";

function FarmOwnerDashboardContent() {
  const { user } = useAuth();
  const ownedMemberships = (user?.memberships ?? []).filter(
    (m) => m.role === "FARM_OWNER",
  );
  const [selectedFarmId, setSelectedFarmId] = useState(
    ownedMemberships[0]?.farmId ?? "",
  );
  const activeFarmId = selectedFarmId || ownedMemberships[0]?.farmId || "";

  const devicesQuery = useQuery({
    queryKey: ["farm-devices", activeFarmId],
    queryFn: () => fetchFarmControllerDevices(activeFarmId),
    enabled: Boolean(activeFarmId),
    retry: false,
  });

  const activeDevices = (devicesQuery.data ?? []).filter((d) => d.isActive);

  return (
    <AppShell
      eyebrow="OWNER / OVERVIEW"
      pageTitle="Overview"
      subtitle="Smart Farms • Live auth & controller devices • Demonstration operational previews"
      selectedFarmId={activeFarmId}
      onSelectFarmId={setSelectedFarmId}
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Live ownership & controllers • Demonstration previews"
          description="Owned farm memberships and controller devices below are loaded live from the backend API. Financial and environmental cards are demonstration previews; no fabricated live sensor data is displayed."
        />

        {/* V5 Soft Sage Summary Banner ("Your farm at a glance") */}
        <section id="farms" className="sf-summary-banner p-6">
          <h2 className="text-base font-bold text-[#173d30]">
            Your farm at a glance
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-2xl font-bold text-[#173d30]">
                {ownedMemberships.length}{" "}
                {ownedMemberships.length === 1 ? "farm" : "farms"}
              </p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Verified owned memberships (Live)
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">
                {devicesQuery.isLoading ? "…" : activeDevices.length}{" "}
                {activeDevices.length === 1 ? "controller" : "controllers"}
              </p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Active verified devices (Live)
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">Testbed only</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Production closed-loop disabled
              </p>
            </div>
          </div>
        </section>

        {/* V5 Applications Grid */}
        <div>
          <h2 className="mb-3 text-base font-bold text-[#173d30]">
            Applications
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}
              >
                <Building2 size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Farms &amp; sheds
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Manage owned farms and shed structure (Demo preview)
              </p>
            </article>

            <article id="team" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}
              >
                <Users size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Team &amp; roles
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Assign Farm Managers and Farm Workers (Demo preview)
              </p>
            </article>

            <article id="financials" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
              >
                <DollarSign size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Financial reports
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Owner-only summary scope (`farm:financials:read`, Demo)
              </p>
            </article>

            <article id="environment" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.indigo}`}
              >
                <SlidersHorizontal size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Environmental settings
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Authorized thresholds (Hardware integration pending)
              </p>
            </article>
          </div>
        </div>

        {/* Live Registered Controller Devices Card */}
        <section id="devices" className="sf-card p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span
                className={`grid h-10 w-10 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.purple}`}
              >
                <Cpu size={19} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#173d30]">
                  Registered Controller Devices
                </h2>
                <p className="text-xs text-[#657a70]">
                  Live data from `GET /api/v1/farms/:farmId/devices` (Owner
                  only)
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#e5f2e8] px-2.5 py-0.5 text-[11px] font-semibold text-[#24684d]">
              Live API
            </span>
          </div>

          {devicesQuery.isLoading ? (
            <p className="text-xs text-[#657a70]">
              Loading controller devices…
            </p>
          ) : devicesQuery.error ? (
            <p className="text-xs text-[#991b1b]">
              Unable to load controller devices for this farm.
            </p>
          ) : (devicesQuery.data?.length ?? 0) === 0 ? (
            <p className="text-xs text-[#657a70]">
              No controller devices are registered on the selected farm yet.
            </p>
          ) : (
            <ul className="divide-y divide-[#e2ebe3] text-xs">
              {devicesQuery.data?.map((device) => (
                <li
                  key={device.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-[#173d30]">
                      {device.name}
                    </p>
                    <p className="truncate text-[11px] text-[#657a70]">
                      {device.deviceIdentifier} • {device.deviceType}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      device.isActive
                        ? "bg-[#e5f2e8] text-[#24684d]"
                        : "bg-[#f3f6f3] text-[#657a70]"
                    }`}
                  >
                    {device.isActive ? "Active" : "Revoked"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default function FarmOwnerDashboardPage() {
  return (
    <RequireAuth allowedRoles={["FARM_OWNER"]}>
      <FarmOwnerDashboardContent />
    </RequireAuth>
  );
}
