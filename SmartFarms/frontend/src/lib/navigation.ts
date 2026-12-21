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
  | "shield"
  | "layers"
  | "thermometer"
  | "zap"
  | "camera"
  | "filetext"
  | "settings";

export type TileTone =
  | "sage"
  | "mint"
  | "indigo"
  | "rose"
  | "emerald"
  | "amber"
  | "sky"
  | "purple";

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

export interface NavChildItem {
  label: string;
  href: string;
}

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  tone: TileTone;
  matchPrefixes?: string[];
  children?: NavChildItem[];
  disabled?: boolean;
  badge?: string;
}

export interface NavGroup {
  id: string;
  title: string;
  collapsible?: boolean;
  items: NavItem[];
}

const ROLE_NAV_GROUPS: Record<EffectiveRole, NavGroup[]> = {
  SUPER_ADMIN: [
    {
      id: "admin-overview",
      title: "Overview",
      items: [
        {
          label: "Overview",
          href: "/dashboard/admin",
          icon: "dashboard",
          tone: "sage",
        },
      ],
    },
    {
      id: "admin-platform",
      title: "Platform Management",
      collapsible: true,
      items: [
        {
          label: "Farm Registrations",
          href: "/dashboard/admin/farms",
          icon: "building",
          tone: "mint",
        },
        {
          label: "Farm Owners",
          href: "/dashboard/admin/owners",
          icon: "users",
          tone: "sky",
        },
      ],
    },
    {
      id: "admin-system",
      title: "System",
      items: [
        {
          label: "System Health",
          href: "/system-status",
          icon: "activity",
          tone: "emerald",
        },
      ],
    },
  ],

  FARM_OWNER: [
    {
      id: "owner-overview",
      title: "Overview",
      items: [
        {
          label: "Overview",
          href: "/dashboard/owner",
          icon: "dashboard",
          tone: "sage",
        },
      ],
    },
    {
      id: "owner-operations",
      title: "Farm Operations",
      collapsible: true,
      items: [
        {
          label: "Farms & Sheds",
          href: "/dashboard/owner/sheds",
          icon: "building",
          tone: "mint",
          matchPrefixes: ["/dashboard/owner/farms", "/dashboard/owner/sheds"],
          children: [
            { label: "All Farms", href: "/dashboard/owner/farms" },
            { label: "Sheds", href: "/dashboard/owner/sheds" },
          ],
        },
        {
          label: "Batch Management",
          href: "/production/batches",
          icon: "layers",
          tone: "emerald",
          matchPrefixes: ["/production/"],
        },
        {
          label: "Environmental Monitoring",
          href: "/environment/overview",
          icon: "thermometer",
          tone: "sky",
          matchPrefixes: ["/environment/", "/heat-stress/"],
          children: [
            { label: "Shed Environment", href: "/environment/overview" },
            { label: "Heat Stress & Forecasts", href: "/heat-stress/overview" },
          ],
        },
        {
          label: "Alerts & Notifications",
          href: "/alerts/center",
          icon: "bell",
          tone: "rose",
          matchPrefixes: ["/alerts/"],
        },
        {
          label: "Power & Generator",
          href: "/power/overview",
          icon: "zap",
          tone: "amber",
          matchPrefixes: ["/power/"],
        },
        {
          label: "Camera Monitoring",
          href: "#",
          icon: "camera",
          tone: "purple",
          disabled: true,
          badge: "Planned",
        },
      ],
    },
    {
      id: "owner-management",
      title: "Management",
      collapsible: true,
      items: [
        {
          label: "Batch & Finance",
          href: "/costing/overview",
          icon: "dollar",
          tone: "amber",
          matchPrefixes: ["/costing/"],
        },
        {
          label: "Team Management",
          href: "/dashboard/owner/team",
          icon: "users",
          tone: "sky",
          matchPrefixes: ["/dashboard/owner/team"],
        },
        {
          label: "Devices & Controllers",
          href: "/dashboard/owner/devices",
          icon: "cpu",
          tone: "purple",
        },
        {
          label: "Reports",
          href: "/production/analytics",
          icon: "filetext",
          tone: "indigo",
          children: [
            { label: "Flock Performance", href: "/production/analytics" },
            { label: "Daily Urdu Summary", href: "/alerts/urdu-summary" },
            { label: "Profitability Report", href: "/costing/profitability" },
          ],
        },
      ],
    },
    {
      id: "owner-general",
      title: "General",
      items: [
        {
          label: "Settings",
          href: "/alerts/preferences",
          icon: "settings",
          tone: "sage",
          children: [
            { label: "Notification Preferences", href: "/alerts/preferences" },
            { label: "WhatsApp Summary", href: "/alerts/whatsapp-settings" },
            { label: "Environment Thresholds", href: "/heat-stress/settings" },
            { label: "Change Password", href: "/change-password" },
          ],
        },
      ],
    },
  ],

  FARM_MANAGER: [
    {
      id: "manager-overview",
      title: "Overview",
      items: [
        {
          label: "Overview",
          href: "/dashboard/manager",
          icon: "dashboard",
          tone: "sage",
        },
      ],
    },
    {
      id: "manager-operations",
      title: "Farm Operations",
      collapsible: true,
      items: [
        {
          label: "Farms & Sheds",
          href: "/dashboard/manager/sheds",
          icon: "building",
          tone: "mint",
          matchPrefixes: [
            "/dashboard/manager/farms",
            "/dashboard/manager/sheds",
          ],
          children: [
            { label: "Assigned Farms", href: "/dashboard/manager/farms" },
            { label: "Sheds", href: "/dashboard/manager/sheds" },
          ],
        },
        {
          label: "Batch Management",
          href: "/production/batches",
          icon: "layers",
          tone: "emerald",
          matchPrefixes: ["/production/"],
        },
        {
          label: "Environmental Monitoring",
          href: "/environment/overview",
          icon: "thermometer",
          tone: "sky",
          matchPrefixes: ["/environment/", "/heat-stress/"],
          children: [
            { label: "Shed Environment", href: "/environment/overview" },
            { label: "Heat Stress & Forecasts", href: "/heat-stress/overview" },
          ],
        },
        {
          label: "Alerts & Notifications",
          href: "/alerts/center",
          icon: "bell",
          tone: "rose",
          matchPrefixes: ["/alerts/"],
        },
        {
          label: "Power & Generator",
          href: "/power/overview",
          icon: "zap",
          tone: "amber",
          matchPrefixes: ["/power/"],
        },
      ],
    },
    {
      id: "manager-management",
      title: "Management",
      collapsible: true,
      items: [
        {
          label: "Team Management",
          href: "/dashboard/manager/team",
          icon: "users",
          tone: "sky",
          matchPrefixes: ["/dashboard/manager/team"],
        },
        {
          label: "Reports",
          href: "/production/analytics",
          icon: "filetext",
          tone: "indigo",
        },
      ],
    },
    {
      id: "manager-general",
      title: "General",
      items: [
        {
          label: "Settings",
          href: "/alerts/preferences",
          icon: "settings",
          tone: "sage",
          children: [
            { label: "Notification Preferences", href: "/alerts/preferences" },
            { label: "Environment Thresholds", href: "/heat-stress/settings" },
            { label: "Change Password", href: "/change-password" },
          ],
        },
      ],
    },
  ],

  FARM_WORKER: [
    {
      id: "worker-controller",
      title: "Controller",
      items: [
        {
          label: "My Tasks",
          href: "/dashboard/worker?tab=tasks",
          icon: "layers",
          tone: "emerald",
        },
        {
          label: "Controller Overview",
          href: "/dashboard/worker?tab=overview",
          icon: "dashboard",
          tone: "sage",
        },
        {
          label: "Lighting Controls",
          href: "/dashboard/worker?tab=overview#lighting",
          icon: "lightbulb",
          tone: "amber",
        },
      ],
    },
  ],

  NONE: [],
};

export function getNavGroupsForRole(role: EffectiveRole): NavGroup[] {
  return ROLE_NAV_GROUPS[role] ?? [];
}

export function getSearchablePagesForRole(
  role: EffectiveRole,
): Array<{ label: string; href: string; group: string }> {
  const groups = getNavGroupsForRole(role);
  const pages: Array<{ label: string; href: string; group: string }> = [];
  for (const group of groups) {
    for (const item of group.items) {
      if (item.disabled || item.href === "#") continue;
      pages.push({ label: item.label, href: item.href, group: group.title });
      if (item.children) {
        for (const child of item.children) {
          pages.push({
            label: `${item.label} — ${child.label}`,
            href: child.href,
            group: group.title,
          });
        }
      }
    }
  }
  return pages;
}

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
