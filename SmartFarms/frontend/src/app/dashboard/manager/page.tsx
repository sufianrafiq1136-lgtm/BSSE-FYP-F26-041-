"use client";

import {
  Bell,
  Building2,
  ShieldAlert,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { useAuth } from "@/providers/auth-provider";

function FarmManagerDashboardContent() {
  const { user } = useAuth();
  const managedMemberships = (user?.memberships ?? []).filter(
    (m) => m.role === "FARM_MANAGER",
  );
  const [selectedFarmId, setSelectedFarmId] = useState(
    managedMemberships[0]?.farmId ?? "",
  );
  const activeFarmId = selectedFarmId || managedMemberships[0]?.farmId || "";

  return (
    <AppShell
      eyebrow="Farm Operations Management"
      pageTitle="Farm Manager Overview"
      subtitle="Manage assigned farm operations, worker assignments, batches, alerts, and authorized environmental settings."
      selectedFarmId={activeFarmId}
      onSelectFarmId={setSelectedFarmId}
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Demonstration Operational Preview"
          description="Your assigned farms and permissions are verified live from GET /api/v1/auth/me. Batch, alert, and environmental cards below are labeled demonstration placeholders — no fabricated live sensor readings are displayed."
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Assigned Farms",
              value: String(managedMemberships.length),
              note: "Verified active memberships",
              icon: Building2,
            },
            {
              label: "Active Batches (Demo)",
              value: "—",
              note: "Pending operational batches API",
              icon: Bell,
            },
            {
              label: "Worker Scope",
              value: "Workers Only",
              note: "Cannot assign Owner or Manager roles",
              icon: Users,
            },
            {
              label: "Environmental Settings",
              value: "Authorized",
              note: "Closed-loop disabled on prod farms",
              icon: SlidersHorizontal,
            },
          ].map((card) => (
            <article key={card.label} className="sf-card p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#777063]">
                  {card.label}
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                  <card.icon size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold text-[#30291b]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#70695d]">{card.note}</p>
            </article>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="operations" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Assigned Farm Operations & Alerts
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Demonstration Data
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#70695d]">
              Managers oversee daily operations, active batches, and operational
              alerts strictly for their assigned farms. Cross-farm access is
              rejected with HTTP 404 by backend guards.
            </p>
          </section>

          <section id="workers" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Role Boundaries (Backend Enforced)
              </h2>
              <span className="rounded-full bg-[#f9e9e6] px-2.5 py-0.5 text-[10px] font-bold text-[#8d4242]">
                Restricted
              </span>
            </div>
            <div className="flex items-start gap-3 text-xs leading-relaxed text-[#70695d]">
              <ShieldAlert
                size={18}
                className="mt-0.5 shrink-0 text-[#8d4242]"
                aria-hidden="true"
              />
              <p>
                Farm Managers cannot transfer farm ownership, assign Owner or
                Manager roles, register/revoke controller devices, or access
                Owner-only financial reports.
              </p>
            </div>
          </section>
        </div>

        <section id="environment" className="sf-card p-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#30291b]">
              Authorized Environmental Settings
            </h2>
            <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
              Hardware Integration Pending
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#70695d]">
            Authorized environmental threshold management is available to Farm
            Managers on assigned farms once hardware telemetry is connected.
            Real closed-loop environmental control remains restricted to the
            experimental bench testbed.
          </p>
        </section>
      </div>
    </AppShell>
  );
}

export default function FarmManagerDashboardPage() {
  return (
    <RequireAuth allowedRoles={["FARM_MANAGER"]}>
      <FarmManagerDashboardContent />
    </RequireAuth>
  );
}
