import { api } from "./api";

export type AlertPriority = "Low" | "Medium" | "High" | "Critical";
export type AlertStatus = "Open" | "Acknowledged" | "Resolved";

export interface ProviderAvailability {
  inApp: { configured: true; mode: "native"; provider: "in_app" };
  sms: { configured: boolean; mode: "live" | "mock"; provider: string };
  whatsapp: { configured: boolean; mode: "live" | "mock"; provider: string };
  webhookSignatureConfigured: boolean;
  realSendingEnabled: boolean;
}

export interface AlertItem {
  id: string;
  farmId: string;
  shedId: string | null;
  shedName: string | null;
  batchId: string | null;
  category: string;
  priority: AlertPriority;
  title: string;
  description: string;
  recommendedAction: string;
  status: AlertStatus;
  occurrenceCount: number;
  firstOccurredAt: string;
  lastOccurredAt: string;
  assignedUserId: string | null;
  assignedUserName: string | null;
  escalationDueAt: string | null;
  escalatedAt: string | null;
  escalationCancelledAt: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  sourceModule: string;
  isSimulated: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AlertSummaryCounts {
  openCount: number;
  openPriorityCount: number;
  acknowledgedCount: number;
  resolvedCount: number;
  escalatedCount: number;
}

export interface DeliveryRecord {
  id: string;
  alertId?: string | null;
  summaryId?: string | null;
  channel: "in_app" | "sms" | "whatsapp";
  provider: string;
  status: string;
  attemptCount: number;
  providerMessageId: string | null;
  recipientPhoneMasked: string | null;
  recipientName?: string | null;
  templateName?: string | null;
  isMock: boolean;
  lastError: string | null;
  createdAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
}

export interface AlertDetail extends AlertItem {
  escalationTargetName: string | null;
  acknowledgedByName: string | null;
  resolvedByName: string | null;
  events: Array<{
    id: string;
    sourceModule: string;
    sourceRef: string | null;
    occurredAt: string;
    summary: string;
    payload: Record<string, unknown>;
  }>;
  actions: Array<{
    id: string;
    actionType: string;
    notes: string;
    actorName: string;
    createdAt: string;
  }>;
  deliveries: DeliveryRecord[];
}

export interface AlertPolicy {
  groupingWindowMinutes: number;
  cooldownMinutes: number;
  escalateCriticalMinutes: number;
  escalateHighMinutes: number;
  escalateMediumMinutes: number | null;
  escalateLowEnabled: boolean;
  autoEscalateIfNoManager: boolean;
}

export interface NotificationPreference {
  farmId: string;
  userId: string;
  phoneMasked: string | null;
  hasPhone: boolean;
  phoneVerified: boolean;
  inAppEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  minPriority: AlertPriority;
  consentGranted: boolean;
  optedOutAt: string | null;
  providerAvailability: ProviderAvailability;
}

export interface UrduSummaryConfig {
  farmId: string;
  enabled: boolean;
  deliveryTimeLocal: string;
  timezone: string;
  recipientPhoneMasked: string | null;
  hasRecipientPhone: boolean;
  phoneVerified: boolean;
  consentGranted: boolean;
  optedOutAt: string | null;
  whatsappTemplateName: string;
  providerAvailability: ProviderAvailability;
}

export interface UrduSummaryPreview {
  reportDate: string;
  timezone: string;
  whatsappTemplateName: string;
  urduText: string;
  structuredData: {
    farmName: string;
    reportDate: string;
    activeBatchCount: number;
    liveBirds: number | null;
    dailyMortality: number | null;
    dailyFeedKg: number | null;
    dailyWaterLiters: number | null;
    fcr: number | null;
    avgTemperatureC: number | null;
    avgHumidityRh: number | null;
    environmentalRisk: "Low" | "Medium" | "High" | "Unknown";
    unresolvedPriorityAlerts: number;
    topAlertTitle: string | null;
    outageDurationMinutes: number | null;
    generatorRuntimeMinutes: number | null;
    recommendedActions: string[];
    hasSimulatedData: boolean;
  };
  providerAvailability: ProviderAvailability;
}

export interface UrduSummaryHistoryItem {
  id: string;
  reportDate: string;
  urduText: string;
  isTest: boolean;
  createdAt: string;
  delivery: {
    id: string;
    status: string;
    provider: string;
    providerMessageId: string | null;
    isMock: boolean;
    recipientPhoneMasked: string | null;
    sentAt: string | null;
    deliveredAt: string | null;
    readAt: string | null;
  } | null;
}

export async function listAlerts(
  farmId: string,
  params?: {
    status?: string;
    priority?: string;
    category?: string;
    shedId?: string;
    priorityOnly?: boolean;
    limit?: number;
  },
) {
  const qs = new URLSearchParams();
  if (params?.status) qs.set("status", params.status);
  if (params?.priority) qs.set("priority", params.priority);
  if (params?.category) qs.set("category", params.category);
  if (params?.shedId) qs.set("shedId", params.shedId);
  if (params?.priorityOnly) qs.set("priorityOnly", "true");
  if (params?.limit) qs.set("limit", String(params.limit));
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const { data } = await api.get<{ summary: AlertSummaryCounts; alerts: AlertItem[] }>(
    `/api/v1/farms/${farmId}/alerts${query}`,
  );
  return data;
}

export async function scanFarmAlerts(farmId: string) {
  const { data } = await api.post<{
    processed: number;
    created: number;
    grouped: number;
    escalated: number;
    deliveriesProcessed: number;
  }>(`/api/v1/farms/${farmId}/alerts/scan`);
  return data;
}

export async function getAlertDetail(farmId: string, alertId: string) {
  const { data } = await api.get<AlertDetail>(`/api/v1/farms/${farmId}/alerts/${alertId}`);
  return data;
}

export async function acknowledgeAlert(farmId: string, alertId: string, notes?: string) {
  const { data } = await api.post<AlertDetail>(
    `/api/v1/farms/${farmId}/alerts/${alertId}/acknowledge`,
    { notes },
  );
  return data;
}

export async function resolveAlert(farmId: string, alertId: string, notes?: string) {
  const { data } = await api.post<AlertDetail>(
    `/api/v1/farms/${farmId}/alerts/${alertId}/resolve`,
    { notes },
  );
  return data;
}

export async function getAlertPolicy(farmId: string) {
  const { data } = await api.get<AlertPolicy>(`/api/v1/farms/${farmId}/alerts/policy`);
  return data;
}

export async function updateAlertPolicy(farmId: string, body: Partial<AlertPolicy>) {
  const { data } = await api.patch<AlertPolicy>(`/api/v1/farms/${farmId}/alerts/policy`, body);
  return data;
}

export async function getNotificationPreferences(farmId: string) {
  const { data } = await api.get<NotificationPreference>(
    `/api/v1/farms/${farmId}/alerts/preferences`,
  );
  return data;
}

export async function updateNotificationPreferences(
  farmId: string,
  body: Record<string, unknown>,
) {
  const { data } = await api.patch<NotificationPreference>(
    `/api/v1/farms/${farmId}/alerts/preferences`,
    body,
  );
  return data;
}

export async function listNotificationDeliveries(farmId: string) {
  const { data } = await api.get<{
    providerAvailability: ProviderAvailability;
    deliveries: DeliveryRecord[];
  }>(`/api/v1/farms/${farmId}/alerts/deliveries`);
  return data;
}

export async function getUrduSummaryConfig(farmId: string) {
  const { data } = await api.get<UrduSummaryConfig>(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/config`,
  );
  return data;
}

export async function updateUrduSummaryConfig(
  farmId: string,
  body: Record<string, unknown>,
) {
  const { data } = await api.patch<UrduSummaryConfig>(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/config`,
    body,
  );
  return data;
}

export async function previewUrduSummary(farmId: string, date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : "";
  const { data } = await api.get<UrduSummaryPreview>(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/preview${q}`,
  );
  return data;
}

export async function sendTestUrduSummary(farmId: string, date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : "";
  const { data } = await api.post(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/send-test${q}`,
  );
  return data;
}

export async function sendDailyUrduSummary(farmId: string, date?: string) {
  const q = date ? `?date=${encodeURIComponent(date)}` : "";
  const { data } = await api.post(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/send-daily${q}`,
  );
  return data;
}

export async function listUrduSummaryHistory(farmId: string) {
  const { data } = await api.get<UrduSummaryHistoryItem[]>(
    `/api/v1/farms/${farmId}/alerts/urdu-summary/history`,
  );
  return data;
}
