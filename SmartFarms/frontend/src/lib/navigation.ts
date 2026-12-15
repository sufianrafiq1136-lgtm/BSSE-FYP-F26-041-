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

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  section: "primary" | "system";
}

const ROLE_NAVIGATION: Record<EffectiveRole, NavItem[]> = {
  SUPER_ADMIN: [
    {
      label: "Platform Overview",
      href: "/dashboard/admin",
      icon: "dashboard",
      section: "primary",
    },
    {
      label: "Platform Accounts",
      href: "/dashboard/admin#accounts",
      icon: "users",
      section: "primary",
    },
    {
      label: "Farm Registrations",
      href: "/dashboard/admin#farms",
      icon: "building",
      section: "primary",
    },
    {
      label: "Security & Access",
      href: "/dashboard/admin#security",
      icon: "shield",
      section: "primary",
    },
    {
      label: "System Health",
      href: "/system-status",
      icon: "activity",
      section: "system",
    },
  ],
  FARM_OWNER: [
    {
      label: "Owner Overview",
      href: "/dashboard/owner",
      icon: "dashboard",
      section: "primary",
    },
    {
      label: "Owned Farms & Sheds",
      href: "/dashboard/owner#farms",
      icon: "building",
      section: "primary",
    },
    {
      label: "Controller Devices",
      href: "/dashboard/owner#devices",
      icon: "cpu",
      section: "primary",
    },
    {
      label: "Team Assignments",
      href: "/dashboard/owner#team",
      icon: "users",
      section: "primary",
    },
    {
      label: "Financial Reports",
      href: "/dashboard/owner#financials",
      icon: "dollar",
      section: "primary",
    },
    {
      label: "Environmental Settings",
      href: "/dashboard/owner#environment",
      icon: "sliders",
      section: "primary",
    },
    {
      label: "System Health",
      href: "/system-status",
      icon: "activity",
      section: "system",
    },
  ],
  FARM_MANAGER: [
    {
      label: "Manager Overview",
      href: "/dashboard/manager",
      icon: "dashboard",
      section: "primary",
    },
    {
      label: "Assigned Operations",
      href: "/dashboard/manager#operations",
      icon: "building",
      section: "primary",
    },
    {
      label: "Worker Assignments",
      href: "/dashboard/manager#workers",
      icon: "users",
      section: "primary",
    },
    {
      label: "Alerts & Batches",
      href: "/dashboard/manager#alerts",
      icon: "bell",
      section: "primary",
    },
    {
      label: "Environmental Settings",
      href: "/dashboard/manager#environment",
      icon: "sliders",
      section: "primary",
    },
    {
      label: "System Health",
      href: "/system-status",
      icon: "activity",
      section: "system",
    },
  ],
  FARM_WORKER: [
    {
      label: "Controller Overview",
      href: "/dashboard/worker",
      icon: "dashboard",
      section: "primary",
    },
    {
      label: "Lighting Controls",
      href: "/dashboard/worker#lighting",
      icon: "lightbulb",
      section: "primary",
    },
  ],
  NONE: [],
};

export function getNavigationForRole(role: EffectiveRole): NavItem[] {
  return ROLE_NAVIGATION[role] ?? [];
}
