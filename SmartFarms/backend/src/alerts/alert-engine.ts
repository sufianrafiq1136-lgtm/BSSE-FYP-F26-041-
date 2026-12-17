import * as crypto from 'node:crypto';

export type AlertPriority = 'Low' | 'Medium' | 'High' | 'Critical';
export type AlertStatus = 'Open' | 'Acknowledged' | 'Resolved';
export type NotificationChannel = 'in_app' | 'sms' | 'whatsapp';

export const PRIORITY_RANK: Record<AlertPriority, number> = {
  Low: 1,
  Medium: 2,
  High: 3,
  Critical: 4,
};

export interface AlertPolicyConfig {
  groupingWindowMinutes: number;
  cooldownMinutes: number;
  escalateCriticalMinutes: number;
  escalateHighMinutes: number;
  escalateMediumMinutes: number | null;
  escalateLowEnabled: boolean;
  autoEscalateIfNoManager: boolean;
}

export const DEFAULT_ALERT_POLICY: AlertPolicyConfig = {
  groupingWindowMinutes: 60,
  cooldownMinutes: 30,
  escalateCriticalMinutes: 10,
  escalateHighMinutes: 20,
  escalateMediumMinutes: null,
  escalateLowEnabled: false,
  autoEscalateIfNoManager: true,
};

export function priorityMeetsMinimum(
  priority: AlertPriority,
  minPriority: AlertPriority,
): boolean {
  return PRIORITY_RANK[priority] >= PRIORITY_RANK[minPriority];
}

export function shouldGroupAlert(
  existingStatus: AlertStatus,
  lastOccurredAt: Date,
  now: Date,
  policy: AlertPolicyConfig,
): { group: boolean; reason: string } {
  const elapsedMin = (now.getTime() - lastOccurredAt.getTime()) / 60_000;
  if (existingStatus !== 'Resolved' && elapsedMin <= policy.groupingWindowMinutes) {
    return { group: true, reason: 'within_grouping_window' };
  }
  if (existingStatus === 'Resolved' && elapsedMin <= policy.cooldownMinutes) {
    return { group: true, reason: 'within_cooldown_window' };
  }
  return { group: false, reason: 'new_alert_required' };
}

export function computeEscalationDueAt(
  priority: AlertPriority,
  now: Date,
  policy: AlertPolicyConfig,
  hasAssignedManager: boolean,
): Date | null {
  if (!hasAssignedManager) {
    return null;
  }
  let minutes: number | null = null;
  if (priority === 'Critical') {
    minutes = policy.escalateCriticalMinutes;
  } else if (priority === 'High') {
    minutes = policy.escalateHighMinutes;
  } else if (priority === 'Medium') {
    minutes = policy.escalateMediumMinutes;
  } else if (priority === 'Low' && policy.escalateLowEnabled) {
    minutes = 60;
  }
  if (minutes === null || minutes <= 0) return null;
  return new Date(now.getTime() + minutes * 60_000);
}

export function computeNextRetryAt(attemptCount: number, now: Date): Date {
  const backoffSeconds = [30, 120, 300, 900, 1800];
  const idx = Math.min(Math.max(0, attemptCount - 1), backoffSeconds.length - 1);
  return new Date(now.getTime() + backoffSeconds[idx] * 1000);
}

export function asText(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return fallback;
}

export function asTextOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return null;
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.trim();
  if (cleaned.length <= 6) return '***';
  return `${cleaned.slice(0, 4)}****${cleaned.slice(-3)}`;
}

export function computeWebhookSignature(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyWebhookSignature(
  payload: string,
  signatureHeader: string | undefined,
  secret: string,
): boolean {
  if (!signatureHeader || !secret) return false;
  const normalized = signatureHeader.replace(/^sha256=/i, '').trim();
  const expected = computeWebhookSignature(payload, secret);
  const a = Buffer.from(normalized, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getLocalDateAndTime(
  now: Date,
  timeZone: string,
): { date: string; time: string } {
  let tz = timeZone || 'Asia/Karachi';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(now);
  } catch {
    tz = 'Asia/Karachi';
  }
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return { date, time: `${hh}:${mm}` };
}

export interface DailyUrduSummaryData {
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
  environmentalRisk: 'Low' | 'Medium' | 'High' | 'Unknown';
  unresolvedPriorityAlerts: number;
  topAlertTitle: string | null;
  outageDurationMinutes: number | null;
  generatorRuntimeMinutes: number | null;
  recommendedActions: string[];
  hasSimulatedData: boolean;
}

const RISK_URDU: Record<DailyUrduSummaryData['environmentalRisk'], string> = {
  Low: 'کم (نارمل)',
  Medium: 'درمیانہ (توجہ درکار)',
  High: 'زیادہ (فوری معائنہ کریں)',
  Unknown: 'نامعلوم (مکمل ڈیٹا دستیاب نہیں)',
};

function fmtNum(v: number | null, suffix = '', digits = 1): string {
  if (v === null || Number.isNaN(v)) return 'دستیاب نہیں';
  const formatted = Number.isInteger(v) ? String(v) : v.toFixed(digits);
  return suffix ? `${formatted} ${suffix}` : formatted;
}

export function formatDailyUrduSummary(data: DailyUrduSummaryData): string {
  const lines: string[] = [
    `سمارٹ فارمز — روزانہ فارم رپورٹ`,
    `فارم: ${data.farmName}`,
    `تاریخ: ${data.reportDate}`,
    ``,
    `فلاک اور پیداوار:`,
    `• فعال بیچز: ${data.activeBatchCount}`,
    `• زندہ پرندے: ${fmtNum(data.liveBirds, '', 0)}`,
    `• آج کی اموات: ${fmtNum(data.dailyMortality, '', 0)}`,
    `• خوراک (فیڈ): ${fmtNum(data.dailyFeedKg, 'کلوگرام', 1)}`,
    `• پانی کا استعمال: ${fmtNum(data.dailyWaterLiters, 'لیٹر', 1)}`,
    `• ایف سی آر (FCR): ${fmtNum(data.fcr, '', 2)}`,
    ``,
    `ماحول اور خطرے کی صورتحال:`,
    `• درجہ حرارت: ${fmtNum(data.avgTemperatureC, '°C', 1)}`,
    `• نمی (RH): ${fmtNum(data.avgHumidityRh, '%', 1)}`,
    `• ماحولیاتی خطرہ: ${RISK_URDU[data.environmentalRisk]}`,
    ``,
    `بجلی اور جنریٹر (آج):`,
    `• بجلی کی بندش: ${fmtNum(data.outageDurationMinutes, 'منٹ', 0)}`,
    `• جنریٹر چلنے کا وقت: ${fmtNum(data.generatorRuntimeMinutes, 'منٹ', 0)}`,
    ``,
    `اہم الرٹس:`,
    `• حل طلب ترجیحی الرٹس: ${data.unresolvedPriorityAlerts}`,
  ];

  if (data.topAlertTitle) {
    lines.push(`• تازہ اہم الرٹ: ${data.topAlertTitle}`);
  }

  lines.push(``);
  lines.push(`تجویز کردہ معائنہ:`);
  if (data.recommendedActions.length > 0) {
    for (const action of data.recommendedActions.slice(0, 3)) {
      lines.push(`• ${action}`);
    }
  } else {
    lines.push(`• شیڈ کی معمول کی نگرانی جاری رکھیں اور پانی و ہواداری کا جائزہ لیں۔`);
  }

  if (data.hasSimulatedData) {
    lines.push(``);
    lines.push(`نوٹ: اس رپورٹ میں کچھ ڈیٹا سمیولیٹڈ (تجرباتی) ہے۔`);
  }

  return lines.join('\n');
}
