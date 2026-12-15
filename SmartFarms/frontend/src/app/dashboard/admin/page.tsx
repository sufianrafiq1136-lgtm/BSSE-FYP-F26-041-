"use client";

import { Building2, Lock, ShieldCheck, Users } from "lucide-react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { TILE_TONE_CLASSES } from "@/lib/navigation";
import { useAuth } from "@/providers/auth-provider";

function SuperAdminDashboardContent() {
  const { user } = useAuth();

  return (
    <AppShell
      eyebrow="ADMIN / OVERVIEW"
      pageTitle="Overview"
      subtitle="Smart Farms • Platform administration workspace"
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Live platform auth • Demonstration summary"
          description="Your platform admin identity is verified live from GET /api/v1/auth/me. Platform account and farm registration management views below are clearly labeled previews pending platform CRUD endpoints."
        />

        {/* V5 Soft Sage Summary Banner */}
        <section className="sf-summary-banner p-6">
          <h2 className="text-base font-bold text-[#173d30]">
            Platform governance at a glance
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="text-2xl font-bold text-[#173d30]">
                {user?.username ?? "superadmin"}
              </p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Active platform admin (Live)
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">404 Isolated</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Private farm data boundary
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold text-[#173d30]">OWASP N=2¹⁷</p>
              <p className="mt-0.5 text-xs text-[#34483e]">
                Node scrypt + HttpOnly CSRF
              </p>
            </div>
          </div>
        </section>

        <div>
          <h2 className="mb-3 text-base font-bold text-[#173d30]">
            Platform modules
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article id="accounts" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.sky}`}
              >
                <Users size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Platform accounts
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#657a70]">
                Manage platform accounts and account status (ACTIVE, SUSPENDED,
                DEACTIVATED). Demonstration preview.
              </p>
            </article>

            <article id="farms" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.mint}`}
              >
                <Building2 size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Farm registrations
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#657a70]">
                Onboard farms and manage farm registration lifecycle.
                Demonstration preview pending platform CRUD.
              </p>
            </article>

            <article id="security" className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.purple}`}
              >
                <ShieldCheck size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Session & token security
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#657a70]">
                15m HS256 JWTs, atomic rotating refresh tokens, reuse family
                revocation, and auth rate limiting active.
              </p>
            </article>

            <article className="sf-card p-5">
              <span
                className={`grid h-11 w-11 place-items-center rounded-[10px] ${TILE_TONE_CLASSES.amber}`}
              >
                <Lock size={20} aria-hidden="true" />
              </span>
              <h3 className="mt-3.5 text-sm font-bold text-[#173d30]">
                Private farm isolation
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[#657a70]">
                Super Admin has no unrestricted access to private farm
                operational or owner financial records (`404` enforced).
              </p>
            </article>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

export default function SuperAdminDashboardPage() {
  return (
    <RequireAuth allowedRoles={["SUPER_ADMIN"]}>
      <SuperAdminDashboardContent />
    </RequireAuth>
  );
}
