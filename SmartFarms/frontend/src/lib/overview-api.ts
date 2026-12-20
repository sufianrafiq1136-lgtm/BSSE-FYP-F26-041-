import { api } from "@/lib/api";
import type { FarmRole } from "@/types/auth";

export interface AuthorizedFarmSummary {
  id: string;
  name: string;
  code: string;
  role: FarmRole;
  isActive: boolean;
  locationName: string | null;
  shedCount: number;
  activeShedCount: number;
  activeBatchCount: number;
}

export interface AuthorizedShedSummary {
  id: string;
  farmId: string;
  farmName: string;
  name: string;
  isActive: boolean;
  capacity: number | null;
  activeBatchId: string | null;
  activeBatchCode: string | null;
  currentBirds: number | null;
  latestRiskLevel: string | null;
  latestTempC: number | null;
}

export interface OverviewPriorityAlert {
  id: string;
  farmId: string;
  farmName: string;
  shedId: string | null;
  shedName: string | null;
  category: string;
  priority: "Low" | "Medium" | "High" | "Critical";
  status: "Open" | "Acknowledged" | "Resolved";
  title: string;
  description: string;
  recommendedAction: string;
  occurrenceCount: number;
  occurredAt: string;
}

export interface OverviewSummaryData {
  scope: {
    farmId: string | null;
    farmName: string | null;
    shedId: string | null;
    shedName: string | null;
    resolvedFarmId: string | null;
    resolvedFarmName: string | null;
    isAllFarms: boolean;
    isAllSheds: boolean;
  };
  farms: AuthorizedFarmSummary[];
  sheds: AuthorizedShedSummary[];
  kpis: {
    totalFarms: number;
    totalSheds: number;
    activeSheds: number;
    activeBatches: number;
    teamMembers: number;
    teamScope: "farm";
    connectedDevices: number;
    totalDevices: number;
    connectedControllers: number;
    totalControllers: number;
    connectedSensors: number;
    totalSensors: number;
  };
  priorityAlerts: OverviewPriorityAlert[];
  alertCounts: {
    openCount: number;
    priorityCount: number;
  };
  operationalSummary: {
    totalLiveBirds: number;
    shedsAtHeatRisk: number;
    activeOutages: number;
    activeGeneratorSessions: number;
    latestTelemetryAt: string | null;
  };
}

export interface ScopedTeamMember {
  id: string;
  userId: string;
  farmId: string;
  farmName: string;
  name: string;
  username: string;
  role: FarmRole;
  isActive: boolean;
  accountStatus: string;
}

export interface GlobalSearchResult {
  id: string;
  category:
    | "page"
    | "farm"
    | "shed"
    | "batch"
    | "team"
    | "device"
    | "alert"
    | "owner";
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
  farmId?: string;
  shedId?: string;
}

export interface GlobalSearchResponse {
  query: string;
  results: GlobalSearchResult[];
}

export async function fetchOverviewSummary(params?: {
  farmId?: string;
  shedId?: string;
}): Promise<OverviewSummaryData> {
  const query = new URLSearchParams();
  if (params?.farmId) query.set("farmId", params.farmId);
  if (params?.shedId) query.set("shedId", params.shedId);
  const qs = query.toString();
  const { data } = await api.get<OverviewSummaryData>(
    `/api/v1/overview/summary${qs ? `?${qs}` : ""}`,
  );
  return data;
}

export async function fetchScopedTeam(params?: {
  farmId?: string;
  shedId?: string;
}): Promise<ScopedTeamMember[]> {
  const query = new URLSearchParams();
  if (params?.farmId) query.set("farmId", params.farmId);
  if (params?.shedId) query.set("shedId", params.shedId);
  const qs = query.toString();
  const { data } = await api.get<ScopedTeamMember[]>(
    `/api/v1/overview/team${qs ? `?${qs}` : ""}`,
  );
  return data;
}

export async function fetchGlobalSearch(params: {
  q: string;
  farmId?: string;
  shedId?: string;
}): Promise<GlobalSearchResponse> {
  const query = new URLSearchParams({ q: params.q });
  if (params.farmId) query.set("farmId", params.farmId);
  if (params.shedId) query.set("shedId", params.shedId);
  const { data } = await api.get<GlobalSearchResponse>(
    `/api/v1/search?${query.toString()}`,
  );
  return data;
}
