"use client";

import { Building2, Lock, ShieldCheck, Users } from "lucide-react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import { DemoNoticeBanner } from "@/components/shared/demo-notice-banner";
import { useAuth } from "@/providers/auth-provider";

function SuperAdminDashboardContent() {
  const { user } = useAuth();

  return (
    <AppShell
      eyebrow="Platform Administration"
      pageTitle="Super Admin Overview"
      subtitle="Manage SmartFarms platform accounts, farm registrations, and platform-level account status."
    >
      <div className="space-y-6">
        <DemoNoticeBanner
          title="Platform Scope & Demonstration Data"
          description="Your authenticated profile is loaded live from GET /api/v1/auth/me. Platform account and farm registration counts below are demonstration placeholders until platform CRUD endpoints are approved."
        />

        <section className="sf-hero p-6 sm:p-7">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#8a6400]">
            Verified Platform Session
          </p>
          <h2 className="font-display mt-2 max-w-xl text-2xl font-medium text-[#30291b] sm:text-3xl">
            Welcome, {user?.fullName || user?.username}.
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#70695c]">
            Super Admin accounts govern platform registration and account
            lifecycle status. By design, private farm operational telemetry and
            owner financial records remain isolated from platform admin routes.
          </p>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Active Platform Account",
              value: user?.username ?? "superadmin",
              note: "Live from /api/v1/auth/me",
              icon: ShieldCheck,
            },
            {
              label: "Platform Accounts (Demo)",
              value: "—",
              note: "Pending platform accounts API",
              icon: Users,
            },
            {
              label: "Registered Farms (Demo)",
              value: "—",
              note: "Pending farm registration API",
              icon: Building2,
            },
            {
              label: "Private Farm Isolation",
              value: "404 Enforced",
              note: "No unrestricted farm data access",
              icon: Lock,
            },
          ].map((card) => (
            <article key={card.label} className="sf-card p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#777063]">
                  {card.label}
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#fff3c7] text-[#805c00]">
                  <card.icon size={18} aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 text-2xl font-bold tracking-tight text-[#30291b]">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-[#70695d]">{card.note}</p>
            </article>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section id="accounts" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Platform Account Governance
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Demo Preview
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#70695d]">
              Super Admin manages platform account provisioning and account
              status (`ACTIVE`, `SUSPENDED`, `DEACTIVATED`). Suspending an
              account immediately invalidates active sessions on the next API
              request.
            </p>
          </section>

          <section id="farms" className="sf-card p-6">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#30291b]">
                Farm Registrations & Isolation Policy
              </h2>
              <span className="rounded-full bg-[#fff3c8] px-2.5 py-0.5 text-[10px] font-bold text-[#8b6500]">
                Backend Enforced
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#70695d]">
              Farms are isolated at the database query and guard level
              (`FarmScopeGuard`). Requests to private farm operational or
              financial endpoints without explicit farm membership return HTTP
              404.
            </p>
          </section>
        </div>

        <section id="security" className="sf-card p-6">
          <h2 className="text-sm font-bold text-[#30291b]">
            Active Security Posture (Verified)
          </h2>
          <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-[#f1e8d1] bg-[#fffdf7] p-3.5">
              <dt className="text-[#70695d]">Password Hashing</dt>
              <dd className="mt-1 font-bold text-[#30291b]">
                Node scrypt (OWASP N=2¹⁷, r=8, p=1)
              </dd>
            </div>
            <div className="rounded-xl border border-[#f1e8d1] bg-[#fffdf7] p-3.5">
              <dt className="text-[#70695d]">Session Protection</dt>
              <dd className="mt-1 font-bold text-[#30291b]">
                HttpOnly Cookies + CSRF + Atomic Refresh
              </dd>
            </div>
            <div className="rounded-xl border border-[#f1e8d1] bg-[#fffdf7] p-3.5">
              <dt className="text-[#70695d]">Closed-Loop Control</dt>
              <dd className="mt-1 font-bold text-[#30291b]">
                Disabled on Production (Testbed Only)
              </dd>
            </div>
          </dl>
        </section>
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
