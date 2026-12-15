"use client";

import { Cpu, Lightbulb, Lock } from "lucide-react";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import { useAuth } from "@/providers/auth-provider";

function FarmWorkerDashboardContent() {
  const { user } = useAuth();
  const [demoLightOn, setDemoLightOn] = useState(false);

  return (
    <AppShell
      eyebrow="CONTROLLER / WORKER OVERVIEW"
      pageTitle="Controller Overview"
      subtitle="Smart Farms • Verified on-site controller workspace • Demonstration lighting preview"
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Verified on-site controller only • Demonstration preview"
          description="Farm Worker accounts can only sign in through cryptographically verified on-site controllers (smartphone logins are rejected with HTTP 403). The lighting control below is a UI preview only — physical relay switching is a separate hardware integration task."
        />

        {/* V5 Soft Sage Summary Banner */}
        <section className="sf-summary-banner p-6">
          <h2 className="text-base font-bold text-[#173d30]">
            Verified controller terminal status
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-2xl font-bold text-[#173d30]">
                {demoLightOn ? "Lights ON" : "Lights OFF"}
              </p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Authorized action (Demo preview)
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">Controller</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Channel: {user?.channel ?? "ON_SITE_CONTROLLER"}
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">Locked</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Thresholds &amp; financials denied
              </p>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="lighting" className="sf-card p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span
                  className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
                >
                  <Lightbulb size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#173d30]">
                    Shed lighting control
                  </h2>
                  <p className="text-xs text-[#657a70]">
                    Permission: `lighting:control` (Demo preview)
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  demoLightOn
                    ? "bg-[#e5f2e8] text-[#24684d]"
                    : "bg-[#f3f6f3] text-[#657a70]"
                }`}
              >
                {demoLightOn ? "ON (Demo)" : "OFF (Demo)"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDemoLightOn((prev) => !prev)}
              className="sf-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-[8px] px-4 py-2.5 text-sm"
            >
              <Lightbulb size={16} aria-hidden="true" />
              {demoLightOn
                ? "Switch lights off (Demo)"
                : "Switch lights on (Demo)"}
            </button>
          </section>

          <section className="sf-card p-6">
            <div className="mb-4 flex items-center gap-3">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.rose}`}
              >
                <Lock size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#173d30]">
                  Restricted settings (Backend enforced)
                </h2>
                <p className="text-xs text-[#657a70]">
                  Blocked by `RbacGuard` and `FarmScopeGuard`
                </p>
              </div>
            </div>
            <ul className="space-y-2 text-xs text-[#657a70]">
              <li>
                • Temperature thresholds and critical environmental settings are
                strictly denied (`403 Forbidden`).
              </li>
              <li>
                • Financial reports, team management, and controller device
                registration are inaccessible.
              </li>
              <li className="flex items-center gap-1.5 pt-1 font-semibold text-[#173d30]">
                <Cpu size={14} className="text-[#24684d]" aria-hidden="true" />
                <span>Verified hardware controller required</span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </AppShell>
  );
}

export default function FarmWorkerDashboardPage() {
  return (
    <RequireAuth allowedRoles={["FARM_WORKER"]}>
      <FarmWorkerDashboardContent />
    </RequireAuth>
  );
}
