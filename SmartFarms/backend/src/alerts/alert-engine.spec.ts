import {
  DEFAULT_ALERT_POLICY,
  computeEscalationDueAt,
  computeNextRetryAt,
  computeWebhookSignature,
  formatDailyUrduSummary,
  getLocalDateAndTime,
  maskPhoneNumber,
  shouldGroupAlert,
  verifyWebhookSignature,
} from './alert-engine';

describe('alert-engine', () => {
  it('groups repeated open alerts within grouping window and respects cooldown after resolution', () => {
    const t0 = new Date('2026-05-01T10:00:00Z');
    const t15 = new Date('2026-05-01T10:15:00Z');
    const t90 = new Date('2026-05-01T11:30:00Z');

    expect(
      shouldGroupAlert('Open', t0, t15, DEFAULT_ALERT_POLICY).group,
    ).toBe(true);
    expect(
      shouldGroupAlert('Open', t0, t90, DEFAULT_ALERT_POLICY).group,
    ).toBe(false);
    expect(
      shouldGroupAlert('Resolved', t0, t15, DEFAULT_ALERT_POLICY).group,
    ).toBe(true);
    expect(
      shouldGroupAlert('Resolved', t0, t90, DEFAULT_ALERT_POLICY).group,
    ).toBe(false);
  });

  it('computes priority-based escalation timers only when a manager is assigned', () => {
    const now = new Date('2026-05-01T10:00:00Z');
    const critDue = computeEscalationDueAt('Critical', now, DEFAULT_ALERT_POLICY, true);
    const highDue = computeEscalationDueAt('High', now, DEFAULT_ALERT_POLICY, true);
    const lowDue = computeEscalationDueAt('Low', now, DEFAULT_ALERT_POLICY, true);
    const noMgr = computeEscalationDueAt('Critical', now, DEFAULT_ALERT_POLICY, false);

    expect(critDue?.getTime()).toBe(now.getTime() + 10 * 60_000);
    expect(highDue?.getTime()).toBe(now.getTime() + 20 * 60_000);
    expect(lowDue).toBeNull();
    expect(noMgr).toBeNull();
  });

  it('applies exponential backoff for delivery retries', () => {
    const now = new Date('2026-05-01T10:00:00Z');
    const r1 = computeNextRetryAt(1, now).getTime() - now.getTime();
    const r2 = computeNextRetryAt(2, now).getTime() - now.getTime();
    const r3 = computeNextRetryAt(3, now).getTime() - now.getTime();
    expect(r1).toBe(30_000);
    expect(r2).toBe(120_000);
    expect(r3).toBe(300_000);
    expect(r3).toBeGreaterThan(r2);
  });

  it('masks phone numbers and verifies HMAC-SHA256 webhook signatures', () => {
    expect(maskPhoneNumber('+923001234567')).toBe('+923****567');
    expect(maskPhoneNumber(null)).toBeNull();

    const payload = JSON.stringify({ providerMessageId: 'msg_1', status: 'delivered' });
    const secret = 'test-webhook-secret';
    const sig = computeWebhookSignature(payload, secret);

    expect(verifyWebhookSignature(payload, `sha256=${sig}`, secret)).toBe(true);
    expect(verifyWebhookSignature(payload, 'sha256=invalid', secret)).toBe(false);
  });

  it('formats local date and time in Asia/Karachi timezone', () => {
    // 2026-05-01T15:00:00Z is 20:00 in Asia/Karachi (UTC+5)
    const dt = new Date('2026-05-01T15:00:00Z');
    const local = getLocalDateAndTime(dt, 'Asia/Karachi');
    expect(local.date).toBe('2026-05-01');
    expect(local.time).toBe('20:00');
  });

  it('generates natural Urdu summary and explicitly labels unavailable values', () => {
    const urdu = formatDailyUrduSummary({
      farmName: 'Al-Rehman Poultry',
      reportDate: '2026-05-01',
      activeBatchCount: 1,
      liveBirds: 4920,
      dailyMortality: 12,
      dailyFeedKg: 310.5,
      dailyWaterLiters: 590.0,
      fcr: null,
      avgTemperatureC: 31.4,
      avgHumidityRh: null,
      environmentalRisk: 'High',
      unresolvedPriorityAlerts: 2,
      topAlertTitle: 'Shed 1: Heat-stress risk elevated',
      outageDurationMinutes: 45,
      generatorRuntimeMinutes: 40,
      recommendedActions: ['شیڈ کے پنکھے اور کولنگ پیڈز چیک کریں۔'],
      hasSimulatedData: true,
    });

    expect(urdu).toContain('سمارٹ فارمز — روزانہ فارم رپورٹ');
    expect(urdu).toContain('Al-Rehman Poultry');
    expect(urdu).toContain('دستیاب نہیں');
    expect(urdu).toContain('زیادہ (فوری معائنہ کریں)');
    expect(urdu).toContain('سمیولیٹڈ');
  });
});
