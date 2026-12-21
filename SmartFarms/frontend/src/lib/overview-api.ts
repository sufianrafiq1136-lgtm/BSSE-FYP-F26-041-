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
  latestHumidityRh: number | null;
  latestAmmoniaPpm: number | null;
  latestCo2Ppm: number | null;
  controllerId: string | null;
  controllerName: string | null;
  controllerOnline: boolean;
}

export interface ShedBatchCardItem {
  id: string;
  farmId: string;
  shedId: string;
  code: string;
  breed: string;
  status: string;
  placement: string;
  expected: string;
  ended: string | null;
  chicks: number;
  currentBirds: number;
  chickPurchaseCostPkr: number | null;
  additionalExpensesPkr: number | null;
  totalInvestmentPkr: number | null;
}

export interface ShedDetailsData {
  shed: AuthorizedShedSummary;
  canViewFinancials: boolean;
  environment: {
    temperatureC: number | null;
    humidityRh: number | null;
    ammoniaPpm: number | null;
    co2Ppm: number | null;
    riskLevel: string | null;
    measuredAt: string | null;
  };
  controller: {
    id: string;
    name: string;
    deviceIdentifier: string;
    isOnline: boolean;
    lastSeenAt: string | null;
  } | null;
  equipmentDevices: Array<{
    id: string;
    name: string;
    deviceType: string;
    isOn: boolean;
    activityStatus: string;
    controlMode: string;
    communicationStatus: string;
    lastCommunicationAt: string | null;
  }>;
  sensorNodes: Array<{
    id: string;
    name: string;
    identifier: string;
    type: string;
    enabled: boolean;
    connected: boolean;
    latestValue: number | null;
    lastCommunicationAt: string | null;
  }>;
  currentBatches: ShedBatchCardItem[];
  recentBatches: ShedBatchCardItem[];
}

export interface ShedFirstBatchesSummaryData {
  farms: Array<{ id: string; name: string; code: string; role: FarmRole }>;
  selectedFarmId: string | null;
  canViewFinancials: boolean;
  summary: {
    totalSheds: number;
    activeBatches: number;
    completedBatches: number;
    totalHistoricalBatches: number;
    totalCurrentChicks: number;
    totalChickPurchaseCostPkr: number | null;
    totalAdditionalExpensesPkr: number | null;
    totalInvestmentPkr: number | null;
  };
  sheds: Array<{
    shedId: string;
    shedName: string;
    farmId: string;
    farmName: string;
    isActive: boolean;
    capacity: number | null;
    currentBatchCount: number;
    recentBatchCount: number;
    currentChicks: number;
    chickPurchaseCostPkr: number | null;
    additionalExpensesPkr: number | null;
    totalInvestmentPkr: number | null;
    controllerId: string | null;
    controllerName: string | null;
    controllerOnline: boolean;
  }>;
}

export interface ControllerDetailsData {
  controller: {
    id: string;
    farmId: string;
    farmName?: string;
    shedId: string | null;
    shedName?: string | null;
    deviceIdentifier: string;
    name: string;
    deviceType: string;
    controllerMode?: "physical" | "simulated";
    simulationRunning?: boolean;
    simulationStartedAt?: string | null;
    simulationLastReadingAt?: string | null;
    isActive: boolean;
    isConnected?: boolean;
    connectedDeviceCount?: number;
    equipmentDeviceCount?: number;
    sensorNodeCount?: number;
    revokedAt: string | null;
    lastSeenAt: string | null;
  };
  equipmentDevices: Array<{
    id: string;
    farmId: string;
    controllerId: string;
    shedId: string | null;
    name: string;
    deviceType: string;
    isOn: boolean;
    activityStatus: string;
    controlMode: string;
    communicationStatus: string;
    lastCommunicationAt: string | null;
  }>;
  sensorNodes: Array<{
    id: string;
    name: string;
    identifier: string;
    type: string;
    source: string;
    unit: string;
    shedId: string;
    shedName: string;
    enabled: boolean;
    connected: boolean;
    latestValue: number | null;
    measuredAt: string | null;
    lastCommunicationAt: string | null;
  }>;
}

export interface SimulationStatusData {
  controllerId: string;
  controllerMode: "physical" | "simulated";
  running: boolean;
  startedAt: string | null;
  lastReadingAt: string | null;
  intervalSeconds: number;
  latestReadings: Array<{
    nodeId: string;
    name: string;
    type: string;
    unit: string;
    source: "simulator";
    value: number | null;
    measuredAt: string | null;
  }>;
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

export async function fetchShedDetails(shedId: string): Promise<ShedDetailsData> {
  const { data } = await api.get<ShedDetailsData>(
    `/api/v1/overview/sheds/${shedId}`,
  );
  return data;
}

export async function fetchShedFirstBatchesSummary(
  farmId?: string,
): Promise<ShedFirstBatchesSummaryData> {
  const qs = farmId ? `?farmId=${encodeURIComponent(farmId)}` : "";
  const { data } = await api.get<ShedFirstBatchesSummaryData>(
    `/api/v1/overview/batches-summary${qs}`,
  );
  return data;
}

export async function fetchControllerDetails(
  farmId: string,
  deviceId: string,
): Promise<ControllerDetailsData> {
  const { data } = await api.get<ControllerDetailsData>(
    `/api/v1/farms/${farmId}/devices/${deviceId}/details`,
  );
  return data;
}

export async function addControllerEquipment(
  farmId: string,
  deviceId: string,
  payload: {
    name: string;
    deviceType: string;
    controlMode?: "manual" | "automatic";
  },
) {
  const { data } = await api.post(
    `/api/v1/farms/${farmId}/devices/${deviceId}/equipment`,
    payload,
  );
  return data;
}

export async function fetchSimulationStatus(
  farmId: string,
  deviceId: string,
): Promise<SimulationStatusData> {
  const { data } = await api.get<SimulationStatusData>(
    `/api/v1/farms/${farmId}/devices/${deviceId}/simulation/status`,
  );
  return data;
}

export async function startControllerSimulation(
  farmId: string,
  deviceId: string,
): Promise<SimulationStatusData> {
  const { data } = await api.post<SimulationStatusData>(
    `/api/v1/farms/${farmId}/devices/${deviceId}/simulation/start`,
  );
  return data;
}

export async function stopControllerSimulation(
  farmId: string,
  deviceId: string,
): Promise<SimulationStatusData> {
  const { data } = await api.post<SimulationStatusData>(
    `/api/v1/farms/${farmId}/devices/${deviceId}/simulation/stop`,
  );
  return data;
}
