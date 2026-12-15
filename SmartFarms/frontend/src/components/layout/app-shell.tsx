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
import { useMemo, useState, type ReactNode } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import {
  getNavigationForRole,
  type NavIconKey,
} from "@/lib/navigation";
import {
  formatRoleLabel,
  useAuth,
} from "@/providers/auth-provider";

const DEMO_SHEDS = [
  { id: "shed-a", label: "Shed A (Demo)" },
  { id: "shed-b", label: "Shed B (Demo)" },
];

const DEMO_NOTIFICATIONS = [
  {
    id: "n-1",
    title: "Session security active",
    detail: "HttpOnly cookies, CSRF guard, and token rotation are enforced.",
    tag: "System",
  },
  {
    id: "n-2",
    title: "Live telemetry pending hardware integration",
    detail: "No fabricated sensor alerts are generated in this milestone.",
    tag: "Demo",
  },
];

function NavIcon({ icon }: { icon: NavIconKey }) {
  const props = { size: 18, className: "shrink-0 text-[#ffdf79]", "aria-hidden": true as const };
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
  selectedShedId?: string;
  onSelectShedId?: (shedId: string) => void;
  children: ReactNode;
}

export function AppShell({
  pageTitle,
  eyebrow,
  subtitle,
  selectedFarmId,
  onSelectFarmId,
  selectedShedId,
  onSelectShedId,
  children,
}: AppShellProps) {
  const { user, primaryRole, logout, logoutAll } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [internalShedId, setInternalShedId] = useState(DEMO_SHEDS[0].id);

  const navItems = useMemo(
    () => getNavigationForRole(primaryRole),
    [primaryRole],
  );
  const primaryNav = navItems.filter((item) => item.section === "primary");
  const systemNav = navItems.filter((item) => item.section === "system");

  const showFarmSelector =
    primaryRole !== "SUPER_ADMIN" &&
    primaryRole !== "NONE" &&
    (user?.memberships.length ?? 0) > 0;

  const activeFarmId = selectedFarmId ?? user?.memberships[0]?.farmId ?? "";
  const activeShedId = selectedShedId ?? internalShedId;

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
      <p className="mb-2 px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#f2da83]">
        Workspace
      </p>
      <nav aria-label="Primary navigation" className="space-y-1">
        {primaryNav.map((item) => {
          const baseHref = item.href.split("#")[0];
          const isActive =
            pathname === baseHref && !item.href.includes("#");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition ${
                isActive
                  ? "bg-[#f4be1c]/20 text-white shadow-[inset_3px_0_0_#f2bd2c]"
                  : "text-[#eee8dc] hover:bg-white/10 hover:text-white"
              }`}
            >
              <NavIcon icon={item.icon} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {systemNav.length > 0 && (
        <>
          <p className="mt-6 mb-2 px-3 text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#f2da83]">
            Diagnostics
          </p>
          <nav aria-label="System navigation" className="space-y-1">
            {systemNav.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition ${
                    isActive
                      ? "bg-[#f4be1c]/20 text-white shadow-[inset_3px_0_0_#f2bd2c]"
                      : "text-[#eee8dc] hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <NavIcon icon={item.icon} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </>
      )}

      <div className="mt-auto pt-6">
        <div className="rounded-xl border border-[#f4be1c]/20 bg-white/5 p-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-2 w-2 rounded-full bg-[#f0b71d] shadow-[0_0_0_4px_rgba(240,183,29,0.2)]" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#fff2c6]">
                {formatRoleLabel(primaryRole)}
              </p>
              <p className="truncate text-[10px] text-[#dfd2a3]">
                Channel:{" "}
                {user?.channel === "ON_SITE_CONTROLLER"
                  ? "On-Site Controller"
                  : "Smartphone / Web"}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-3 flex min-h-[40px] w-full items-center gap-3 rounded-xl px-3 text-left text-[13px] font-medium text-[#eee8dc] transition hover:bg-white/10 hover:text-white"
        >
          <LogOut size={17} className="text-[#ffdf79]" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#fffdf7] text-[#30291d] lg:grid lg:grid-cols-[232px_minmax(0,1fr)] xl:grid-cols-[252px_minmax(0,1fr)]">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto bg-[#30291b] px-4 py-6 text-[#f8f4e8] lg:flex">
        <div className="mb-8 px-1.5">
          <BrandMark darkSurface />
        </div>
        {renderSidebarLinks()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-[#30291b]/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-[#30291b] px-4 py-5 text-[#f8f4e8] shadow-2xl">
            <div className="mb-6 flex items-center justify-between px-1">
              <BrandMark compact darkSurface />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-[#eee8dc] hover:bg-white/10"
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
        <header className="sticky top-0 z-20 flex min-h-[68px] flex-wrap items-center justify-between gap-3 border-b border-[#efe5c6]/90 bg-[#fffdf7]/95 px-4 py-2.5 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-[#efe5c6] bg-white p-2 text-[#30291b] hover:bg-[#fff3c8] lg:hidden"
            >
              <Menu size={18} />
            </button>
            <div className="lg:hidden">
              <BrandMark compact />
            </div>
            <div className="hidden items-center gap-2 text-xs font-semibold text-[#70695d] lg:flex">
              <span className="inline-block h-2 w-2 rounded-full bg-[#e5ad00]" />
              <span>SmartFarms</span>
              <span className="text-[#c8bd9f]">/</span>
              <span className="text-[#30291b]">{pageTitle}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {showFarmSelector && (
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor="farm-selector">
                  Select farm
                </label>
                <select
                  id="farm-selector"
                  value={activeFarmId}
                  onChange={(e) => onSelectFarmId?.(e.target.value)}
                  className="max-w-[155px] rounded-xl border border-[#e9dfc4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#30291b] outline-none focus:border-[#dbb13f] sm:max-w-[190px]"
                >
                  {user?.memberships.map((m, idx) => (
                    <option key={m.farmId} value={m.farmId}>
                      Farm #{idx + 1} ({m.farmId.slice(0, 8)})
                    </option>
                  ))}
                </select>

                <label className="sr-only" htmlFor="shed-selector">
                  Select shed
                </label>
                <select
                  id="shed-selector"
                  value={activeShedId}
                  onChange={(e) => {
                    setInternalShedId(e.target.value);
                    onSelectShedId?.(e.target.value);
                  }}
                  className="hidden rounded-xl border border-[#e9dfc4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#30291b] outline-none focus:border-[#dbb13f] sm:block"
                >
                  {DEMO_SHEDS.map((shed) => (
                    <option key={shed.id} value={shed.id}>
                      {shed.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                aria-label="Toggle notifications"
                aria-expanded={notificationsOpen}
                onClick={() => {
                  setNotificationsOpen((prev) => !prev);
                  setProfileMenuOpen(false);
                }}
                className="relative grid h-9 w-9 place-items-center rounded-xl border border-[#efe5c6] bg-white text-[#6e675a] hover:bg-[#fff3c8] hover:text-[#8b6500]"
              >
                <Bell size={17} />
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#e5ad00]" />
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-[#efe5c6] bg-white p-3 shadow-xl sm:w-80">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-[#30291b]">
                      Notifications
                    </span>
                    <span className="rounded-full bg-[#fff3c8] px-2 py-0.5 text-[10px] font-bold text-[#8b6500]">
                      Demo Feed
                    </span>
                  </div>
                  <div className="space-y-2">
                    {DEMO_NOTIFICATIONS.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-[#f1e8d1] bg-[#fffdf7] p-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#30291b]">
                            {item.title}
                          </span>
                          <span className="text-[10px] font-bold text-[#8b6500]">
                            {item.tag}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#70695d]">
                          {item.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                onClick={() => {
                  setProfileMenuOpen((prev) => !prev);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-xl border border-[#efe5c6] bg-white px-2.5 py-1.5 text-left hover:bg-[#fff8e4]"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full border border-[#f0e3b7] bg-[#fff3ca] text-xs font-bold text-[#8b6500]">
                  {initials}
                </span>
                <div className="hidden max-w-[140px] sm:block">
                  <p className="truncate text-xs font-bold text-[#30291b]">
                    {user?.fullName || user?.username}
                  </p>
                  <p className="truncate text-[10px] text-[#70695d]">
                    {formatRoleLabel(primaryRole)}
                  </p>
                </div>
                <ChevronDown
                  size={14}
                  className="text-[#70695d]"
                  aria-hidden="true"
                />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#efe5c6] bg-white p-2 shadow-xl">
                  <div className="border-b border-[#f1e8d1] px-3 py-2.5">
                    <p className="truncate text-xs font-bold text-[#30291b]">
                      {user?.fullName}
                    </p>
                    <p className="truncate text-[11px] text-[#70695d]">
                      @{user?.username}
                      {user?.email ? ` • ${user.email}` : ""}
                    </p>
                  </div>
                  <div className="mt-1 space-y-1">
                    <Link
                      href="/change-password"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#504838] hover:bg-[#fff3c8] hover:text-[#8b6500]"
                    >
                      <KeyRound size={15} aria-hidden="true" />
                      Change password
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#504838] hover:bg-[#fff3c8] hover:text-[#8b6500]"
                    >
                      <LogOut size={15} aria-hidden="true" />
                      Sign out
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLogoutAll()}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#8d4242] hover:bg-[#f9e9e6]"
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

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-7 sm:px-6 lg:px-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#8b6500]">
                {eyebrow}
              </p>
              <h1 className="font-display mt-1 text-3xl font-medium tracking-tight text-[#30291b] sm:text-4xl">
                {pageTitle}
              </h1>
              {subtitle && (
                <p className="mt-1.5 text-sm text-[#70695d]">{subtitle}</p>
              )}
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#eee1b3] bg-[#fff3c8] px-3.5 py-1.5 text-xs font-bold text-[#7c5b00]">
              <span className="h-2 w-2 rounded-full bg-[#e5ad00]" />
              {formatRoleLabel(primaryRole)}
            </span>
          </div>

          {children}
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#efe5c6]/70 px-4 py-4 text-[11px] text-[#847d6e] sm:px-6 lg:px-8">
          <span>SmartFarms • BSSE Final Year Project</span>
          <span>Backend-enforced RBAC • HttpOnly Cookie Security</span>
        </footer>
      </div>
    </div>
  );
}
