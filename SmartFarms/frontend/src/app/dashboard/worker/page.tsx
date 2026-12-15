"use client";

import { Cpu, Lightbulb, Lock } from "lucide-react";
import { useState } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { useAuth } from "@/providers/auth-provider";

function FarmWorkerDashboardContent() {
  const { user } = useAuth();
  const [demoLightOn, setDemoLightOn] = useState(false);

  return (
    <AppShell
      eyebrow="Verified On-Site Controller"
      pageTitle="Farm Worker Terminal"
      subtitle="Authorized shed lighting actions only. Smartphone access, critical environmental thresholds, and financial data are restricted."
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="On-Site Controller Only • Demonstration Preview"
          description="Farm Worker sessions are permitted strictly through cryptographically verified on-site controllers (smartphone browser sessions are blocked by backend RBAC). The lighting switch below is a UI preview only — physical relay actuation is a separate hardware integration task."
        />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="lighting" className="sf-card p-6">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                  <Lightbulb size={20} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-[#30291b]">
                    Shed Lighting Control
                  </h2>
                  <p className="text-[11px] text-[#70695d]">
                    Permission: `lighting:control` (Demo Preview)
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  demoLightOn
                    ? "bg-[#fff1bd] text-[#785900]"
                    : "bg-[#f5f1e7] text-[#70695d]"
                }`}
              >
                {demoLightOn ? "Lights ON (Demo)" : "Lights OFF (Demo)"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setDemoLightOn((prev) => !prev)}
              className="sf-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm"
            >
              <Lightbulb size={16} aria-hidden="true" />
              {demoLightOn
                ? "Switch Lights Off (Demo)"
                : "Switch Lights On (Demo)"}
            </button>
          </section>

          <section className="sf-card p-6">
            <div className="mb-4 flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#f9e9e6] text-[#8d4242]">
                <Lock size={20} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#30291b]">
                  Restricted Capabilities
                </h2>
                <p className="text-[11px] text-[#70695d]">
                  Enforced on the SmartFarms backend
                </p>
              </div>
            </div>
            <ul className="space-y-2 text-xs text-[#70695d]">
              <li>
                • Temperature thresholds and critical environmental settings are
                locked (`403 Forbidden`).
              </li>
              <li>
                • Financial reports, team role management, and controller device
                registration are restricted.
              </li>
              <li className="flex items-center gap-1.5 pt-1 font-semibold text-[#30291b]">
                <Cpu size={14} className="text-[#8b6500]" aria-hidden="true" />
                <span>
                  Active channel:{" "}
                  {user?.channel ?? "ON_SITE_CONTROLLER required"}
                </span>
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
