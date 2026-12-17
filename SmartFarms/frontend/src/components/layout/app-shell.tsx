"use client";

import {
  Activity,
  Bell,
  Building2,
  ChevronDown,
  Cpu,
  DollarSign,
  KeyRound,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Menu,
  Shield,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { listAlerts, type AlertItem } from "@/lib/alerts-api";
import {
  getNavigationForRole,
  getWorkspaceHeading,
  TILE_TONE_CLASSES,
  type NavIconKey,
} from "@/lib/navigation";
import { formatRoleLabel, useAuth } from "@/providers/auth-provider";

function NavIcon({ icon }: { icon: NavIconKey }) {
  const props = { size: 15, strokeWidth: 2, "aria-hidden": true as const };
  switch (icon) {
    case "dashboard":
      return <LayoutDashboard {...props} />;
    case "users":
      return <Users {...props} />;
    case "building":
      return <Building2 {...props} />;
    case "cpu":
      return <Cpu {...props} />;
    case "dollar":
      return <DollarSign {...props} />;
    case "sliders":
      return <SlidersHorizontal {...props} />;
    case "activity":
      return <Activity {...props} />;
    case "bell":
      return <Bell {...props} />;
    case "lightbulb":
      return <Lightbulb {...props} />;
    case "shield":
      return <Shield {...props} />;
  }
}

interface AppShellProps {
  pageTitle: string;
  eyebrow: string;
  subtitle?: string;
  selectedFarmId?: string;
  onSelectFarmId?: (farmId: string) => void;
  children: ReactNode;
}

export function AppShell({
  pageTitle,
  eyebrow,
  subtitle,
  selectedFarmId,
  onSelectFarmId,
  children,
}: AppShellProps) {
  const { user, primaryRole, logout, logoutAll } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [alertsMenuOpen, setAlertsMenuOpen] = useState(false);
  const [openAlertCount, setOpenAlertCount] = useState(0);
  const [priorityAlertCount, setPriorityAlertCount] = useState(0);
  const [recentAlerts, setRecentAlerts] = useState<AlertItem[]>([]);

  const navItems = useMemo(
    () => getNavigationForRole(primaryRole),
    [primaryRole],
  );
  const primaryNav = navItems.filter((item) => item.section === "primary");
  const systemNav = navItems.filter((item) => item.section === "system");

  const showFarmSelector =
    Boolean(onSelectFarmId) && primaryRole !== "SUPER_ADMIN" &&
    primaryRole !== "NONE" &&
    (user?.memberships.length ?? 0) > 0;

  const activeFarmId = selectedFarmId ?? user?.memberships[0]?.farmId ?? "";
  const canViewFarmAlerts =
    (primaryRole === "FARM_OWNER" || primaryRole === "FARM_MANAGER") &&
    Boolean(activeFarmId);

  useEffect(() => {
    if (!canViewFarmAlerts || !activeFarmId) return;
    let cancelled = false;
    void listAlerts(activeFarmId, { status: "Open", limit: 5 })
      .then((res) => {
        if (cancelled) return;
        setOpenAlertCount(res.summary.openCount);
        setPriorityAlertCount(res.summary.openPriorityCount);
        setRecentAlerts(res.alerts);
      })
      .catch(() => {
        // Keep header non-blocking if alerts endpoint fails transiently
      });
    return () => {
      cancelled = true;
    };
  }, [canViewFarmAlerts, activeFarmId, pathname]);

  const initials = (user?.fullName || user?.username || "SF")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const handleLogout = async () => {
    setProfileMenuOpen(false);
    await logout();
    router.replace("/login");
  };

  const handleLogoutAll = async () => {
    setProfileMenuOpen(false);
    await logoutAll();
    router.replace("/login");
  };

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <>
      <p className="mb-2.5 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#173d30]">
        {getWorkspaceHeading(primaryRole)}
      </p>
      <nav aria-label="Primary navigation" className="space-y-1">
        {primaryNav.map((item) => {
          const baseHref = item.href.split("#")[0];
          const isActive =
            baseHref === "/costing/overview"
              ? pathname.startsWith("/costing/")
              : baseHref === "/alerts/center"
                ? pathname.startsWith("/alerts/")
                : baseHref === "/heat-stress/overview"
                  ? pathname.startsWith("/heat-stress/")
                  : baseHref === "/power/overview"
                    ? pathname.startsWith("/power/")
                    : baseHref === "/environment/overview"
                      ? pathname.startsWith("/environment/")
                      : pathname === baseHref && !item.href.includes("#");
          return (
            <Link
              key={item.href}
              href={selectedFarmId ? item.href + "?farm=" + selectedFarmId : item.href}
              onClick={onNavigate}
              className={`flex min-h-[38px] items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[13px] transition ${
                isActive
                  ? "bg-[#e5f2e8] font-bold text-[#173d30]"
                  : "font-normal text-[#34483e] hover:bg-[#f3f6f3]"
              }`}
            >
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] ${TILE_TONE_CLASSES[item.tone]}`}
              >
                <NavIcon icon={item.icon} />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {systemNav.length > 0 && (
        <>
          <p className="mt-6 mb-2.5 px-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#657a70]">
            SYSTEM
          </p>
          <nav aria-label="System navigation" className="space-y-1">
            {systemNav.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex min-h-[38px] items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-[13px] transition ${
                    isActive
                      ? "bg-[#e5f2e8] font-bold text-[#173d30]"
                      : "font-normal text-[#34483e] hover:bg-[#f3f6f3]"
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-[7px] ${TILE_TONE_CLASSES[item.tone]}`}
                  >
                    <NavIcon icon={item.icon} />
                  </span>
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </>
      )}

      <div className="mt-auto border-t border-[#e2ebe3] pt-4">
        <div className="rounded-xl bg-[#f3f6f3] p-3">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#24684d]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-[#173d30]">
                {formatRoleLabel(primaryRole)}
              </p>
              <p className="truncate text-[11px] text-[#657a70]">
                {user?.channel === "ON_SITE_CONTROLLER"
                  ? "On-site controller"
                  : "Smartphone / Web"}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-2 flex min-h-[38px] w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left text-[13px] font-medium text-[#34483e] transition hover:bg-[#fef2f2] hover:text-[#991b1b]"
        >
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] bg-[#f3f6f3] text-[#657a70]">
            <LogOut size={15} aria-hidden="true" />
          </span>
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#f3f6f3] text-[#34483e] lg:grid lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-4 lg:p-4">
      {/* Desktop Floating White Sidebar (Figma V5) */}
      <aside className="sf-sidebar sticky top-4 hidden h-[calc(100vh-2rem)] flex-col overflow-y-auto p-4 lg:flex">
        <div className="mb-6 px-1">
          <BrandMark />
        </div>
        {renderSidebarLinks()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-[#173d30]/40 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-4 shadow-2xl">
            <div className="mb-5 flex items-center justify-between px-1">
              <BrandMark compact />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#34483e] hover:bg-[#f3f6f3]"
              >
                <X size={20} />
              </button>
            </div>
            {renderSidebarLinks(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex min-h-[64px] flex-wrap items-center justify-between gap-3 bg-[#f3f6f3]/95 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-[#e2ebe3] bg-white p-2 text-[#173d30] hover:bg-[#e5f2e8] lg:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="lg:hidden">
              <BrandMark compact />
            </div>
            <p className="hidden text-[11px] font-semibold uppercase tracking-[0.12em] text-[#657a70] lg:block">
              {eyebrow}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {showFarmSelector && (
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="farm-selector">
                  Select farm
                </label>
                <select
                  id="farm-selector"
                  value={activeFarmId}
                  onChange={(e) => onSelectFarmId?.(e.target.value)}
                  className="max-w-[155px] rounded-lg border border-[#d6e3d8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#173d30] outline-none focus:border-[#24684d] sm:max-w-[190px]"
                >
                  {user?.memberships.map((m, idx) => (
                    <option key={m.farmId} value={m.farmId}>
                      {m.farmName || `Farm ${idx + 1}`}
                    </option>
                  ))}
                </select>


              </div>
            )}

            {/* Real DB-backed Notification Bell (Owner & Manager) */}
            {canViewFarmAlerts && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Open farm alerts"
                  aria-expanded={alertsMenuOpen}
                  onClick={() => {
                    setAlertsMenuOpen((prev) => !prev);
                    setProfileMenuOpen(false);
                  }}
                  className="relative flex h-9 items-center gap-1.5 rounded-[8px] border border-[#d6e3d8] bg-white px-2.5 text-xs font-semibold text-[#173d30] hover:bg-[#e5f2e8]"
                >
                  <Bell size={15} aria-hidden="true" />
                  {openAlertCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white ${
                        priorityAlertCount > 0 ? "bg-[#b91c1c]" : "bg-[#24684d]"
                      }`}
                    >
                      {openAlertCount}
                    </span>
                  )}
                </button>

                {alertsMenuOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-[#e2ebe3] bg-white p-3 shadow-lg">
                    <div className="flex items-center justify-between border-b border-[#e2ebe3] pb-2">
                      <p className="text-xs font-bold text-[#173d30]">
                        Open farm alerts ({openAlertCount})
                      </p>
                      <Link
                        href={`/alerts/priority?farm=${activeFarmId}`}
                        onClick={() => setAlertsMenuOpen(false)}
                        className="text-[11px] font-semibold text-[#24684d] hover:underline"
                      >
                        Priority ({priorityAlertCount})
                      </Link>
                    </div>
                    <div className="mt-2 max-h-60 space-y-2 overflow-y-auto">
                      {recentAlerts.length === 0 ? (
                        <p className="py-3 text-center text-xs text-[#657a70]">
                          No open alerts right now.
                        </p>
                      ) : (
                        recentAlerts.map((a) => (
                          <Link
                            key={a.id}
                            href={`/alerts/details?farm=${activeFarmId}&id=${a.id}`}
                            onClick={() => setAlertsMenuOpen(false)}
                            className="block rounded-lg bg-[#f3f6f3] p-2.5 text-xs hover:bg-[#e5f2e8]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#173d30] truncate">
                                {a.title}
                              </span>
                              <span className="shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#991b1b]">
                                {a.priority}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[11px] text-[#657a70]">
                              {a.recommendedAction}
                            </p>
                          </Link>
                        ))
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#e2ebe3] pt-2 text-[11px]">
                      <Link
                        href={`/alerts/center?farm=${activeFarmId}`}
                        onClick={() => setAlertsMenuOpen(false)}
                        className="font-semibold text-[#24684d] hover:underline"
                      >
                        Open Alert Center
                      </Link>
                      {primaryRole === "FARM_OWNER" && (
                        <Link
                          href={`/alerts/urdu-summary?farm=${activeFarmId}`}
                          onClick={() => setAlertsMenuOpen(false)}
                          className="font-semibold text-[#173d30] hover:underline"
                        >
                          Daily Urdu Summary
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                }}
                className="flex h-9 items-center gap-2 rounded-[8px] border border-[#d6e3d8] bg-white px-2.5 text-left hover:bg-[#e5f2e8]"
              >
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#ddebdd] text-[11px] font-bold text-[#173d30]">
                  {initials}
                </span>
                <span className="hidden max-w-[120px] truncate text-xs font-semibold text-[#173d30] sm:inline">
                  {user?.fullName || user?.username}
                </span>
                <ChevronDown
                  size={14}
                  className="text-[#657a70]"
                  aria-hidden="true"
                />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[#e2ebe3] bg-white p-2 shadow-lg">
                  <div className="border-b border-[#e2ebe3] px-3 py-2">
                    <p className="truncate text-xs font-bold text-[#173d30]">
                      {user?.fullName}
                    </p>
                    <p className="truncate text-[11px] text-[#657a70]">
                      @{user?.username}
                      {user?.email ? ` • ${user.email}` : ""}
                    </p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/change-password"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
                    >
                      <KeyRound size={15} aria-hidden="true" />
                      Change password
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#34483e] hover:bg-[#e5f2e8] hover:text-[#173d30]"
                    >
                      <LogOut size={15} aria-hidden="true" />
                      Sign out
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogoutAll()}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[#991b1b] hover:bg-[#fef2f2]"
                    >
                      <LogOut size={15} aria-hidden="true" />
                      Sign out all devices
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-2 pb-8 sm:px-6 lg:px-4">
          <div className="mb-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#657a70] lg:hidden">
              {eyebrow}
            </p>
            <div className="mt-1 flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-[#ddebdd] text-[#24684d]">
                <LayoutDashboard size={20} aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[#173d30] sm:text-3xl">
                {pageTitle}
              </h1>
            </div>
            {subtitle && (
              <p className="mt-1.5 text-xs text-[#657a70] sm:text-sm">
                {subtitle}
              </p>
            )}
          </div>

          {children}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-4 py-4 text-[11px] text-[#657a70] sm:px-6 lg:px-4">
          <span>Smart Farms • BSSE Final Year Project</span>
        </footer>
      </div>
    </div>
  );
}
