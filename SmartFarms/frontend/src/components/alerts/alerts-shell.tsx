"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useMemo } from "react";
import { RequireAuth } from "@/components/auth/require-auth";
import { AppShell } from "@/components/layout/app-shell";
import type { AlertPriority, AlertStatus } from "@/lib/alerts-api";
import { useAuth } from "@/providers/auth-provider";

const TABS = [
  { href: "/alerts/center", label: "Alert center", ownerOnly: false },
  { href: "/alerts/priority", label: "Priority alerts", ownerOnly: false },
  { href: "/alerts/history", label: "Alert history", ownerOnly: false },
  { href: "/alerts/escalation", label: "Escalation", ownerOnly: false },
  { href: "/alerts/preferences", label: "Preferences", ownerOnly: false },
  { href: "/alerts/deliveries", label: "Deliveries", ownerOnly: false },
  { href: "/alerts/urdu-summary", label: "Daily Urdu summary", ownerOnly: true },
  { href: "/alerts/whatsapp-settings", label: "WhatsApp settings", ownerOnly: true },
];

export function priorityBadgeClass(p: AlertPriority): string {
  switch (p) {
    case "Critical":
      return "bg-[#fee2e2] text-[#991b1b] border border-[#fecaca]";
    case "High":
      return "bg-[#fef3c7] text-[#92400e] border border-[#fde68a]";
    case "Medium":
      return "bg-[#e0f2fe] text-[#075985] border border-[#bae6fd]";
    default:
      return "bg-[#f3f6f3] text-[#34483e] border border-[#d6e3d8]";
  }
}

export function statusBadgeClass(s: AlertStatus): string {
  switch (s) {
    case "Open":
      return "bg-[#fef2f2] text-[#b91c1c]";
    case "Acknowledged":
      return "bg-[#fef3c7] text-[#92400e]";
    case "Resolved":
      return "bg-[#e5f2e8] text-[#173d30]";
  }
}

export function useAlertsFarmId() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const farmParam = searchParams.get("farm");

  const farmId = useMemo(() => {
    const memberships = user?.memberships ?? [];
    if (farmParam && memberships.some((m) => m.farmId === farmParam)) {
      return farmParam;
    }
    return memberships[0]?.farmId ?? "";
  }, [farmParam, user?.memberships]);

  const setFarmId = (nextId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("farm", nextId);
    router.push(`${pathname}?${params.toString()}`);
  };

  return { farmId, setFarmId };
}

export function AlertsShell({
  title,
  subtitle,
  ownerOnly = false,
  children,
}: {
  title: string;
  subtitle: string;
  ownerOnly?: boolean;
  children: (ctx: { farmId: string; isOwner: boolean }) => ReactNode;
}) {
  const { primaryRole } = useAuth();
  const pathname = usePathname();
  const { farmId, setFarmId } = useAlertsFarmId();
  const isOwner = primaryRole === "FARM_OWNER";

  const visibleTabs = TABS.filter((t) => !t.ownerOnly || isOwner);

  return (
    <RequireAuth
      allowedRoles={ownerOnly ? ["FARM_OWNER"] : ["FARM_OWNER", "FARM_MANAGER"]}
    >
      <AppShell
        pageTitle={title}
        eyebrow="Alerts & notifications"
        subtitle={subtitle}
        selectedFarmId={farmId}
        onSelectFarmId={setFarmId}
      >
        <div className="mb-5 flex flex-wrap gap-1.5 rounded-xl border border-[#e2ebe3] bg-white p-1.5">
          {visibleTabs.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={farmId ? `${tab.href}?farm=${farmId}` : tab.href}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#24684d] text-white"
                    : "text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        {!farmId ? (
          <div className="rounded-2xl border border-[#e2ebe3] bg-white p-6 text-sm text-[#657a70]">
            No authorized farm is assigned to this account yet.
          </div>
        ) : (
          children({ farmId, isOwner })
        )}
      </AppShell>
    </RequireAuth>
  );
}
