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
      eyebrow="Farm Ownership Workspace"
      pageTitle="Farm Owner Overview"
      subtitle="Oversee owned farms, team assignments, verified controller devices, owner financial reports, and authorized environmental settings."
      selectedFarmId={activeFarmId}
      onSelectFarmId={setSelectedFarmId}
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Live Auth & Devices vs Demonstration Metrics"
          description="Owned farm memberships and registered controller devices are loaded live from the backend API. Operational metrics, financial previews, and environmental target cards are labeled demonstration placeholders; no fabricated live sensor telemetry is shown."
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <article className="sf-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#777063]">
                Owned Farms
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                <Building2 size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#30291b]">
              {ownedMemberships.length}
            </p>
            <p className="mt-1 text-xs text-[#70695d]">
              Verified from active memberships
            </p>
          </article>

          <article className="sf-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#777063]">
                Active Controllers
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                <Cpu size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-[#30291b]">
              {devicesQuery.isLoading ? "…" : activeDevices.length}
            </p>
            <p className="mt-1 text-xs text-[#70695d]">
              Live from /api/v1/farms/:farmId/devices
            </p>
          </article>

          <article className="sf-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#777063]">
                Owner Financial Summary
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                <DollarSign size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-lg font-bold text-[#30291b]">
              Demonstration Only
            </p>
            <p className="mt-1 text-xs text-[#70695d]">
              Owner-exclusive scope (`farm:financials:read`)
            </p>
          </article>

          <article className="sf-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#777063]">
                Closed-Loop Automation
              </span>
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                <SlidersHorizontal size={18} aria-hidden="true" />
              </span>
            </div>
            <p className="mt-3 text-lg font-bold text-[#30291b]">
              Disabled on Prod
            </p>
            <p className="mt-1 text-xs text-[#70695d]">
              Restricted to experimental bench testbed
            </p>
          </article>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="devices" className="sf-card p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#30291b]">
                Registered Controller Devices
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Owner Only • Live API
              </span>
            </div>
            {devicesQuery.isLoading ? (
              <p className="text-xs text-[#70695d]">
                Loading controller devices…
              </p>
            ) : devicesQuery.error ? (
              <p className="text-xs text-[#8d4242]">
                Unable to load controller devices for this farm.
              </p>
            ) : (devicesQuery.data?.length ?? 0) === 0 ? (
              <p className="text-xs text-[#70695d]">
                No controller devices are registered on the selected farm yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#f1e8d1] text-xs">
                {devicesQuery.data?.map((device) => (
                  <li
                    key={device.id}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#30291b]">
                        {device.name}
                      </p>
                      <p className="truncate text-[11px] text-[#70695d]">
                        {device.deviceIdentifier} • {device.deviceType}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        device.isActive
                          ? "bg-[#fff1bd] text-[#785900]"
                          : "bg-[#f5f1e7] text-[#70695d]"
                      }`}
                    >
                      {device.isActive ? "Active" : "Revoked"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section id="team" className="sf-card p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#30291b]">
                Team Assignment Scope
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Demo Preview
              </span>
            </div>
            <div className="flex items-start gap-3 text-xs leading-relaxed text-[#70695d]">
              <Users
                size={18}
                className="mt-0.5 shrink-0 text-[#8b6500]"
                aria-hidden="true"
              />
              <p>
                Farm Owners can assign Farm Managers and Farm Workers within
                their owned farms. Role escalation to Super Admin or ownership
                transfer is blocked by backend authorization policies.
              </p>
            </div>
          </section>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="financials" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Financial Reports (Owner-Only)
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Demonstration Data
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#70695d]">
              Summary financial reporting is strictly limited to Farm Owners and
              hidden/denied for Farm Managers, Farm Workers, and Super Admins.
              Full financial modules will connect once reporting schemas are
              confirmed.
            </p>
          </section>

          <section id="environment" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Authorized Environmental Settings
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Hardware Pending
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#70695d]">
              Farm Owners and Farm Managers can manage authorized environmental
              thresholds once telemetry hardware is integrated. Production
              closed-loop automation remains disabled outside the experimental
              bench testbed.
            </p>
          </section>
        </div>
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
