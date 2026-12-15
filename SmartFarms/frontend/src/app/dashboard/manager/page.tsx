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
import { TILE_TONE_CLASSES } from "@/lib/navigation";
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
      eyebrow="MANAGER / OVERVIEW"
      pageTitle="Overview"
      subtitle="Smart Farms • Assigned farm operations • Demonstration operational previews"
      selectedFarmId={activeFarmId}
      onSelectFarmId={setSelectedFarmId}
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Demonstration operational preview"
          description="Your assigned farms are loaded live from GET /api/v1/auth/me. Batch, alert, and environmental cards are labeled demonstration previews; no fabricated live sensor telemetry is displayed."
        />

        {/* V5 Soft Sage Summary Banner */}
        <section className="sf-summary-banner p-6">
          <h2 className="text-base font-bold text-[#173d30]">
            Assigned operations at a glance
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-2xl font-bold text-[#173d30]">
                {managedMemberships.length}{" "}
                {managedMemberships.length === 1 ? "farm" : "farms"}
              </p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Verified assigned farms (Live)
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">Workers only</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Team assignment boundary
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

        <div>
          <h2 className="mb-3 text-base font-bold text-[#173d30]">
            Applications
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article id="operations" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}
              >
                <Building2 size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Assigned operations
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Daily farm operations scoped strictly to assigned farms (Demo)
              </p>
            </article>

            <article id="alerts" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
              >
                <Bell size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Batches &amp; alerts
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Active batches and priority operational alerts (Demo)
              </p>
            </article>

            <article id="workers" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}
              >
                <Users size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Worker assignments
              </h3>
              <p className="mt-1 text-xs text-[#657a70]">
                Manage assigned Farm Workers (Demo preview)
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

        <section className="sf-card p-6">
          <div className="flex items-start gap-3">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.rose}`}
            >
              <ShieldAlert size={19} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-[#173d30]">
                Manager Role Boundaries (Backend Enforced)
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#657a70]">
                Farm Managers cannot transfer farm ownership, assign Owner or
                Manager roles, register/revoke controller devices, or access
                Owner-only financial reports. Unauthorized cross-farm requests
                return HTTP 404.
              </p>
            </div>
          </div>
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
