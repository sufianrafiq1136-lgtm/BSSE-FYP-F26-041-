import type { EffectiveRole } from "@/providers/auth-provider";

export type NavIconKey =
  | "dashboard"
  | "users"
  | "building"
  | "cpu"
  | "dollar"
  | "sliders"
  | "activity"
  | "bell"
  | "lightbulb"
  | "shield";

export type TileTone =
  "sage" | "mint" | "indigo" | "rose" | "emerald" | "amber" | "sky" | "purple";

export const TILE_TONE_CLASSES: Record<TileTone, string> = {
  sage: "bg-[#ddebdd] text-[#24684d]",
  mint: "bg-[#e0f2dc] text-[#24684d]",
  indigo: "bg-[#e0e7ff] text-[#4338ca]",
  rose: "bg-[#fce7f3] text-[#be185d]",
  emerald: "bg-[#d1fae5] text-[#047857]",
  amber: "bg-[#fef3c7] text-[#b45309]",
  sky: "bg-[#e0f2fe] text-[#0369a1]",
  purple: "bg-[#f3e8ff] text-[#7e22ce]",
};

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  tone: TileTone;
  section: "primary" | "system";
}

const ROLE_NAVIGATION: Record<EffectiveRole, NavItem[]> = {
  SUPER_ADMIN: [
    {
      label: "Overview",
      href: "/dashboard/admin",
      icon: "dashboard",
      tone: "sage",
      section: "primary",
    },
    {
      label: "Farm owners",
      href: "/dashboard/admin/owners",
      icon: "users",
      tone: "sky",
      section: "primary",
    },
    {
      label: "Farm registrations",
      href: "/dashboard/admin/farms",
      icon: "building",
      tone: "mint",
      section: "primary",
    },
    {
      label: "System health",
      href: "/system-status",
      icon: "activity",
      tone: "emerald",
      section: "system",
    },
  ],
  FARM_OWNER: [
    {
      label: "Alerts & summaries",
      href: "/alerts/center",
      icon: "bell",
      tone: "rose",
      section: "primary",
    },
    {
      label: "Environmental monitoring",
      href: "/environment/overview",
      icon: "activity",
      tone: "sky",
      section: "primary",
    },
    {
      label: "Power & generator",
      href: "/power/overview",
      icon: "activity",
      tone: "amber",
      section: "primary",
    },
    {
      label: "Heat-stress & forecasts",
      href: "/heat-stress/overview",
      icon: "bell",
      tone: "rose",
      section: "primary",
    },
    {
      label: "Batch costing",
      href: "/costing/overview",
      icon: "dollar",
      tone: "amber",
      section: "primary",
    },
    {
      label: "Flock production",
      href: "/production/batches",
      icon: "activity",
      tone: "mint",
      section: "primary",
    },
    {
      label: "Overview",
      href: "/dashboard/owner",
      icon: "dashboard",
      tone: "sage",
      section: "primary",
    },
    {
      label: "Sheds",
      href: "/dashboard/owner/sheds",
      icon: "building",
      tone: "mint",
      section: "primary",
    },
    {
      label: "Controller devices",
      href: "/dashboard/owner/devices",
      icon: "cpu",
      tone: "purple",
      section: "primary",
    },
    {
      label: "Team & roles",
      href: "/dashboard/owner/team",
      icon: "users",
      tone: "sky",
      section: "primary",
    },
    {
      label: "System health",
      href: "/system-status",
      icon: "activity",
      tone: "emerald",
      section: "system",
    },
  ],
  FARM_MANAGER: [
    {
      label: "Alerts & escalations",
      href: "/alerts/center",
      icon: "bell",
      tone: "rose",
      section: "primary",
    },
    {
      label: "Environmental monitoring",
      href: "/environment/overview",
      icon: "activity",
      tone: "sky",
      section: "primary",
    },
    {
      label: "Power & generator",
      href: "/power/overview",
      icon: "activity",
      tone: "amber",
      section: "primary",
    },
    {
      label: "Heat-stress & forecasts",
      href: "/heat-stress/overview",
      icon: "bell",
      tone: "rose",
      section: "primary",
    },
    {
      label: "Flock production",
      href: "/production/batches",
      icon: "activity",
      tone: "mint",
      section: "primary",
    },
    {
      label: "Overview",
      href: "/dashboard/manager",
      icon: "dashboard",
      tone: "sage",
      section: "primary",
    },
    {
      label: "Sheds",
      href: "/dashboard/manager/sheds",
      icon: "building",
      tone: "mint",
      section: "primary",
    },
    {
      label: "Farm team",
      href: "/dashboard/manager/team",
      icon: "users",
      tone: "sky",
      section: "primary",
    },
    {
      label: "System health",
      href: "/system-status",
      icon: "activity",
      tone: "emerald",
      section: "system",
    },
  ],
  FARM_WORKER: [
    {
      label: "Controller overview",
      href: "/dashboard/worker",
      icon: "dashboard",
      tone: "sage",
      section: "primary",
    },
    {
      label: "Lighting controls",
      href: "/dashboard/worker#lighting",
      icon: "lightbulb",
      tone: "amber",
      section: "primary",
    },
  ],
  NONE: [],
};

export function getWorkspaceHeading(role: EffectiveRole): string {
  switch (role) {
    case "SUPER_ADMIN":
      return "ADMIN WORKSPACE";
    case "FARM_OWNER":
      return "OWNER WORKSPACE";
    case "FARM_MANAGER":
      return "MANAGER WORKSPACE";
    case "FARM_WORKER":
      return "CONTROLLER WORKSPACE";
    default:
      return "WORKSPACE";
  }
}

export function getNavigationForRole(role: EffectiveRole): NavItem[] {
  return ROLE_NAVIGATION[role] ?? [];
}
