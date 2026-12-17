import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  DailyUrduSummaryData,
  asText,
  asTextOrNull,
  formatDailyUrduSummary,
  getLocalDateAndTime,
  maskPhoneNumber,
} from './alert-engine';
import { UrduSummaryConfigUpdateDto } from './alerts.dto';
import { AlertsService } from './alerts.service';
import { NotificationProviderService } from './notification-provider';

@Injectable()
export class UrduSummaryService implements OnModuleInit, OnModuleDestroy {
  private scheduleTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly alertsService: AlertsService,
    private readonly provider: NotificationProviderService,
  ) {}

  onModuleInit() {
    if (process.env.NODE_ENV !== 'test') {
      this.scheduleTimer = setInterval(() => {
        void this.runScheduledSummaries();
      }, 60_000);
      this.scheduleTimer.unref();
    }
  }

  onModuleDestroy() {
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  async getConfig(farmId: string) {
    const rows = (await this.dataSource.query(
      `SELECT enabled, delivery_time_local, timezone, recipient_user_id,
              recipient_phone_e164, phone_verified, consent_granted,
              opted_out_at, whatsapp_template_name, updated_at
       FROM daily_urdu_summary_configs
       WHERE farm_id = $1`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      return {
        farmId,
        enabled: false,
        deliveryTimeLocal: '20:00',
        timezone: 'Asia/Karachi',
        recipientUserId: null,
        recipientPhoneMasked: null,
        hasRecipientPhone: false,
        phoneVerified: false,
        consentGranted: false,
        optedOutAt: null,
        whatsappTemplateName: 'smartfarms_daily_urdu_summary_v1',
        providerAvailability: this.provider.getAvailability(),
      };
    }

    const r = rows[0];
    const phone =
      typeof r.recipient_phone_e164 === 'string' ? r.recipient_phone_e164 : null;
    return {
      farmId,
      enabled: Boolean(r.enabled),
      deliveryTimeLocal: String(r.delivery_time_local),
      timezone: String(r.timezone),
      recipientUserId:
        typeof r.recipient_user_id === 'string' ? r.recipient_user_id : null,
      recipientPhoneMasked: maskPhoneNumber(phone),
      hasRecipientPhone: Boolean(phone),
      phoneVerified: Boolean(r.phone_verified),
      consentGranted: Boolean(r.consent_granted),
      optedOutAt: asTextOrNull(r.opted_out_at),
      whatsappTemplateName: asText(r.whatsapp_template_name),
      updatedAt: asTextOrNull(r.updated_at),
      providerAvailability: this.provider.getAvailability(),
    };
  }

  async updateConfig(
    farmId: string,
    actorUserId: string,
    dto: UrduSummaryConfigUpdateDto,
  ) {
    const existingRows = (await this.dataSource.query(
      `SELECT enabled, delivery_time_local, timezone, recipient_user_id,
              recipient_phone_e164, phone_verified, consent_granted,
              opted_out_at, whatsapp_template_name
       FROM daily_urdu_summary_configs
       WHERE farm_id = $1`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    const prev = existingRows[0];
    const nextEnabled =
      dto.optOut === true
        ? false
        : dto.enabled !== undefined
          ? dto.enabled
          : prev
            ? Boolean(prev.enabled)
            : false;
    const nextTime =
      dto.deliveryTimeLocal ??
      (prev && typeof prev.delivery_time_local === 'string'
        ? prev.delivery_time_local
        : '20:00');
    const nextTz =
      dto.timezone ??
      (prev && typeof prev.timezone === 'string'
        ? prev.timezone
        : 'Asia/Karachi');
    const nextPhone =
      dto.recipientPhoneE164 !== undefined
        ? dto.recipientPhoneE164
        : prev && typeof prev.recipient_phone_e164 === 'string'
          ? prev.recipient_phone_e164
          : null;
    const nextPhoneVerified =
      dto.phoneVerified !== undefined
        ? dto.phoneVerified
        : prev
          ? Boolean(prev.phone_verified)
          : false;
    const nextConsent =
      dto.optOut === true
        ? false
        : dto.consentGranted !== undefined
          ? dto.consentGranted
          : prev
            ? Boolean(prev.consent_granted)
            : false;
    const nextOptedOut =
      dto.optOut === true
        ? new Date().toISOString()
        : dto.optOut === false || dto.consentGranted === true
          ? null
          : prev && prev.opted_out_at
            ? asTextOrNull(prev.opted_out_at)
            : null;
    const nextTemplate =
      dto.whatsappTemplateName ??
      (prev && typeof prev.whatsapp_template_name === 'string'
        ? prev.whatsapp_template_name
        : 'smartfarms_daily_urdu_summary_v1');

    await this.dataSource.query(
      `INSERT INTO daily_urdu_summary_configs (
         farm_id, enabled, delivery_time_local, timezone, recipient_user_id,
         recipient_phone_e164, phone_verified, consent_granted, opted_out_at,
         whatsapp_template_name, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())
       ON CONFLICT (farm_id) DO UPDATE SET
         enabled = EXCLUDED.enabled,
         delivery_time_local = EXCLUDED.delivery_time_local,
         timezone = EXCLUDED.timezone,
         recipient_user_id = EXCLUDED.recipient_user_id,
         recipient_phone_e164 = EXCLUDED.recipient_phone_e164,
         phone_verified = EXCLUDED.phone_verified,
         consent_granted = EXCLUDED.consent_granted,
         opted_out_at = EXCLUDED.opted_out_at,
         whatsapp_template_name = EXCLUDED.whatsapp_template_name,
         updated_at = now()`,
      [
        farmId,
        nextEnabled,
        nextTime,
        nextTz,
        actorUserId,
        nextPhone,
        nextPhoneVerified,
        nextConsent,
        nextOptedOut,
        nextTemplate,
      ],
    );

    await this.alertsService.recordAuditLog(
      farmId,
      actorUserId,
      'daily_urdu_summary_config',
      prev
        ? {
            enabled: Boolean(prev.enabled),
            deliveryTimeLocal: prev.delivery_time_local,
            timezone: prev.timezone,
            phoneMasked: maskPhoneNumber(
              typeof prev.recipient_phone_e164 === 'string'
                ? prev.recipient_phone_e164
                : null,
            ),
            consentGranted: Boolean(prev.consent_granted),
          }
        : null,
      {
        enabled: nextEnabled,
        deliveryTimeLocal: nextTime,
        timezone: nextTz,
        phoneMasked: maskPhoneNumber(nextPhone),
        phoneVerified: nextPhoneVerified,
        consentGranted: nextConsent,
        optedOut: Boolean(nextOptedOut),
        whatsappTemplateName: nextTemplate,
      },
    );

    return this.getConfig(farmId);
  }

  async buildSummaryPreview(farmId: string, reportDateOverride?: string) {
    const cfg = await this.getConfig(farmId);
    const local = getLocalDateAndTime(new Date(), cfg.timezone);
    const reportDate = reportDateOverride || local.date;

    const farmRows = (await this.dataSource.query(
      `SELECT name FROM farms WHERE id = $1`,
      [farmId],
    )) as Array<{ name: string }>;
    const farmName = farmRows[0]?.name || 'SmartFarms';

    // Active batches & flock stats
    const batchRows = (await this.dataSource.query(
      `SELECT id, chicks FROM flock_batches
       WHERE farm_id = $1 AND status = 'Active'`,
      [farmId],
    )) as Array<{ id: string; chicks: number }>;

    let liveBirds: number | null = null;
    let dailyMortality: number | null = null;
    let dailyFeedKg: number | null = null;
    let dailyWaterLiters: number | null = null;
    let fcr: number | null = null;

    if (batchRows.length > 0) {
      const batchIds = batchRows.map((b) => b.id);
      const totalInitial = batchRows.reduce(
        (acc, b) => acc + Number(b.chicks ?? 0),
        0,
      );

      const totals = (await this.dataSource.query(
        `SELECT COALESCE(SUM(mortality), 0)::int AS deaths,
                COALESCE(SUM(culls), 0)::int AS culls,
                COALESCE(SUM(feed), 0)::float AS total_feed
         FROM flock_records
         WHERE batch_id = ANY($1::uuid[])`,
        [batchIds],
      )) as Array<Record<string, unknown>>;

      const soldRows = (await this.dataSource.query(
        `SELECT COALESCE(SUM(birds), 0)::int AS sold
         FROM batch_finance_entries
         WHERE batch_id = ANY($1::uuid[]) AND kind = 'sale'`,
        [batchIds],
      )) as Array<Record<string, unknown>>;

      const deaths = Number(totals[0]?.deaths ?? 0);
      const culls = Number(totals[0]?.culls ?? 0);
      const sold = Number(soldRows[0]?.sold ?? 0);
      const totalFeed = Number(totals[0]?.total_feed ?? 0);
      liveBirds = Math.max(0, totalInitial - deaths - culls - sold);

      const todayRows = (await this.dataSource.query(
        `SELECT COUNT(*)::int AS cnt,
                COALESCE(SUM(mortality), 0)::int AS mort,
                COALESCE(SUM(feed), 0)::float AS feed,
                COALESCE(SUM(water), 0)::float AS water,
                AVG(weight)::float AS avg_wt
         FROM flock_records
         WHERE batch_id = ANY($1::uuid[]) AND day = $2::date`,
        [batchIds, reportDate],
      )) as Array<Record<string, unknown>>;

      if (Number(todayRows[0]?.cnt ?? 0) > 0) {
        dailyMortality = Number(todayRows[0]?.mort ?? 0);
        dailyFeedKg = Number(todayRows[0]?.feed ?? 0);
        dailyWaterLiters = Number(todayRows[0]?.water ?? 0);
        const avgWt =
          todayRows[0]?.avg_wt !== null && todayRows[0]?.avg_wt !== undefined
            ? Number(todayRows[0].avg_wt)
            : null;
        if (avgWt !== null && avgWt > 0 && liveBirds > 0 && totalFeed > 0 && sold === 0) {
          const biomassKg = (liveBirds * avgWt) / 1000;
          if (biomassKg > 0) {
            fcr = totalFeed / biomassKg;
          }
        }
      }
    }

    // Latest environmental conditions & risk
    const envRows = (await this.dataSource.query(
      `SELECT DISTINCT ON (shed_id)
              temperature_c, humidity_rh, risk_level
       FROM shed_risk_assessments
       WHERE farm_id = $1 AND assessed_at >= now() - interval '24 hours'
       ORDER BY shed_id, assessed_at DESC`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    let avgTemperatureC: number | null = null;
    let avgHumidityRh: number | null = null;
    let environmentalRisk: DailyUrduSummaryData['environmentalRisk'] = 'Unknown';
    if (envRows.length > 0) {
      const temps = envRows
        .map((r) => (r.temperature_c !== null ? Number(r.temperature_c) : null))
        .filter((v): v is number => v !== null);
      const rhs = envRows
        .map((r) => (r.humidity_rh !== null ? Number(r.humidity_rh) : null))
        .filter((v): v is number => v !== null);
      if (temps.length > 0) {
        avgTemperatureC = temps.reduce((a, b) => a + b, 0) / temps.length;
      }
      if (rhs.length > 0) {
        avgHumidityRh = rhs.reduce((a, b) => a + b, 0) / rhs.length;
      }
      const riskOrder = { Unknown: 0, Low: 1, Medium: 2, High: 3 };
      for (const r of envRows) {
        const lvl = String(r.risk_level) as DailyUrduSummaryData['environmentalRisk'];
        if ((riskOrder[lvl] ?? 0) > riskOrder[environmentalRisk]) {
          environmentalRisk = lvl;
        }
      }
    }

    // Unresolved priority alerts
    const alertRows = (await this.dataSource.query(
      `SELECT title, is_simulated
       FROM alerts
       WHERE farm_id = $1
         AND status IN ('Open','Acknowledged')
         AND priority IN ('High','Critical')
       ORDER BY CASE priority WHEN 'Critical' THEN 0 ELSE 1 END, last_occurred_at DESC`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    const unresolvedPriorityAlerts = alertRows.length;
    const topAlertTitle =
      alertRows.length > 0 ? String(alertRows[0].title) : null;
    let hasSimulatedData = alertRows.some((a) => Boolean(a.is_simulated));

    // Electricity outages & generator runtime for reportDate
    const outageRows = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(ended_at, now()) - started_at)) / 60.0), 0)::float AS mins,
              BOOL_OR(source = 'simulator') AS sim
       FROM electricity_outages
       WHERE farm_id = $1 AND started_at::date = $2::date`,
      [farmId, reportDate],
    )) as Array<Record<string, unknown>>;

    const genRows = (await this.dataSource.query(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(SUM(EXTRACT(EPOCH FROM (COALESCE(ended_at, now()) - started_at)) / 60.0), 0)::float AS mins,
              BOOL_OR(source = 'simulator') AS sim
       FROM generator_sessions
       WHERE farm_id = $1 AND started_at::date = $2::date`,
      [farmId, reportDate],
    )) as Array<Record<string, unknown>>;

    const outageDurationMinutes =
      Number(outageRows[0]?.cnt ?? 0) > 0
        ? Math.round(Number(outageRows[0]?.mins ?? 0))
        : 0;
    const generatorRuntimeMinutes =
      Number(genRows[0]?.cnt ?? 0) > 0
        ? Math.round(Number(genRows[0]?.mins ?? 0))
        : 0;
    if (Boolean(outageRows[0]?.sim) || Boolean(genRows[0]?.sim)) {
      hasSimulatedData = true;
    }

    const recommendedActions: string[] = [];
    if (environmentalRisk === 'High' || environmentalRisk === 'Medium') {
      recommendedActions.push(
        'شیڈ کے پنکھے، کولنگ پیڈز اور تازہ ہوا کے نظام کا فوری معائنہ کریں۔',
      );
    }
    if (unresolvedPriorityAlerts > 0) {
      recommendedActions.push(
        'حل طلب اہم الرٹس کا جائزہ لیں اور فیلڈ عملے سے تصدیق کریں۔',
      );
    }
    if (outageDurationMinutes > 0 || generatorRuntimeMinutes > 0) {
      recommendedActions.push(
        'جنریٹر کے ڈیزل کی سطح اور بجلی کی بحالی کا ریکارڈ چیک کریں۔',
      );
    }

    const structuredData: DailyUrduSummaryData = {
      farmName,
      reportDate,
      activeBatchCount: batchRows.length,
      liveBirds,
      dailyMortality,
      dailyFeedKg,
      dailyWaterLiters,
      fcr,
      avgTemperatureC,
      avgHumidityRh,
      environmentalRisk,
      unresolvedPriorityAlerts,
      topAlertTitle,
      outageDurationMinutes,
      generatorRuntimeMinutes,
      recommendedActions,
      hasSimulatedData,
    };

    const urduText = formatDailyUrduSummary(structuredData);

    return {
      reportDate,
      timezone: cfg.timezone,
      whatsappTemplateName: cfg.whatsappTemplateName,
      urduText,
      structuredData,
      providerAvailability: this.provider.getAvailability(),
    };
  }

  async sendDailySummary(
    farmId: string,
    actorUserId: string | null,
    options: { isTest: boolean; reportDate?: string },
  ) {
    const cfgRows = (await this.dataSource.query(
      `SELECT enabled, delivery_time_local, timezone, recipient_user_id,
              recipient_phone_e164, phone_verified, consent_granted,
              opted_out_at, whatsapp_template_name
       FROM daily_urdu_summary_configs
       WHERE farm_id = $1`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    const cfg = cfgRows[0];
    const phone =
      cfg && typeof cfg.recipient_phone_e164 === 'string'
        ? cfg.recipient_phone_e164
        : null;
    const phoneVerified = Boolean(cfg?.phone_verified);
    const consentGranted = Boolean(cfg?.consent_granted);
    const optedOut = Boolean(cfg?.opted_out_at);

    if (!phone || !phoneVerified) {
      throw new BadRequestException(
        'A verified recipient WhatsApp phone number is required before sending the daily Urdu summary.',
      );
    }
    if (!consentGranted || optedOut) {
      throw new BadRequestException(
        'Recipient WhatsApp notification consent is required (or recipient has opted out).',
      );
    }

    const preview = await this.buildSummaryPreview(farmId, options.reportDate);
    const recipientUserId =
      (cfg && typeof cfg.recipient_user_id === 'string'
        ? cfg.recipient_user_id
        : null) ?? actorUserId;

    // Prevent duplicate scheduled summary for the same farm + report_date
    if (!options.isTest) {
      const existing = (await this.dataSource.query(
        `SELECT id FROM daily_urdu_summaries
         WHERE farm_id = $1 AND report_date = $2::date AND is_test = false`,
        [farmId, preview.reportDate],
      )) as Array<{ id: string }>;
      if (existing.length > 0) {
        throw new ConflictException(
          `Scheduled daily Urdu summary for ${preview.reportDate} was already generated.`,
        );
      }
    }

    const inserted = (await this.dataSource.query(
      `INSERT INTO daily_urdu_summaries (
         farm_id, report_date, recipient_user_id, urdu_text, structured_data, is_test
       ) VALUES ($1,$2::date,$3,$4,$5,$6)
       RETURNING id`,
      [
        farmId,
        preview.reportDate,
        recipientUserId,
        preview.urduText,
        JSON.stringify(preview.structuredData),
        options.isTest,
      ],
    )) as Array<{ id: string }>;

    const summaryId = inserted[0].id;
    const idempotencyKey = options.isTest
      ? `urdu_summary_test:${farmId}:${summaryId}`
      : `urdu_summary_daily:${farmId}:${preview.reportDate}`;

    const deliveryId = await this.alertsService.enqueueDelivery({
      farmId,
      summaryId,
      recipientUserId,
      recipientPhone: phone,
      channel: 'whatsapp',
      idempotencyKey,
      templateName: preview.whatsappTemplateName,
      messageText: preview.urduText,
      payload: {
        reportDate: preview.reportDate,
        isTest: options.isTest,
        language: 'ur',
      },
    });

    if (deliveryId) {
      await this.dataSource.query(
        `UPDATE daily_urdu_summaries SET delivery_id = $2 WHERE id = $1`,
        [summaryId, deliveryId],
      );
    }

    await this.alertsService.processPendingDeliveries();

    const deliveryRows = deliveryId
      ? ((await this.dataSource.query(
          `SELECT id, status, provider, provider_message_id, is_mock,
                  recipient_phone_masked, sent_at, delivered_at, read_at
           FROM notification_deliveries WHERE id = $1`,
          [deliveryId],
        )) as Array<Record<string, unknown>>)
      : [];

    const deliv = deliveryRows[0];
    return {
      summaryId,
      reportDate: preview.reportDate,
      isTest: options.isTest,
      urduText: preview.urduText,
      delivery: deliv
        ? {
            id: asText(deliv.id),
            status: asText(deliv.status),
            provider: asText(deliv.provider),
            providerMessageId: asTextOrNull(deliv.provider_message_id),
            isMock: Boolean(deliv.is_mock),
            recipientPhoneMasked: asTextOrNull(deliv.recipient_phone_masked),
            sentAt: asTextOrNull(deliv.sent_at),
            deliveredAt: asTextOrNull(deliv.delivered_at),
            readAt: asTextOrNull(deliv.read_at),
          }
        : null,
    };
  }

  async runScheduledSummaries(nowOverride?: Date): Promise<{
    checked: number;
    sent: number;
  }> {
    const now = nowOverride ?? new Date();
    const configs = (await this.dataSource.query(
      `SELECT farm_id, delivery_time_local, timezone, recipient_user_id
       FROM daily_urdu_summary_configs
       WHERE enabled = true
         AND phone_verified = true
         AND consent_granted = true
         AND opted_out_at IS NULL
         AND recipient_phone_e164 IS NOT NULL`,
    )) as Array<Record<string, unknown>>;

    let sent = 0;
    for (const c of configs) {
      const farmId = String(c.farm_id);
      const tz = asText(c.timezone, 'Asia/Karachi');
      const targetTime = asText(c.delivery_time_local, '20:00');
      const local = getLocalDateAndTime(now, tz);

      if (local.time < targetTime) continue;

      const already = (await this.dataSource.query(
        `SELECT 1 FROM daily_urdu_summaries
         WHERE farm_id = $1 AND report_date = $2::date AND is_test = false
         LIMIT 1`,
        [farmId, local.date],
      )) as Array<Record<string, unknown>>;
      if (already.length > 0) continue;

      try {
        await this.sendDailySummary(
          farmId,
          typeof c.recipient_user_id === 'string' ? c.recipient_user_id : null,
          { isTest: false, reportDate: local.date },
        );
        sent += 1;
      } catch {
        // Skip failed or conflicting scheduled run cleanly
      }
    }

    return { checked: configs.length, sent };
  }

  async listHistory(farmId: string, limit = 30) {
    const rows = (await this.dataSource.query(
      `SELECT s.id, s.report_date::text AS report_date, s.urdu_text, s.structured_data,
              s.is_test, s.created_at,
              d.id AS delivery_id, d.status AS delivery_status, d.provider,
              d.provider_message_id, d.is_mock, d.recipient_phone_masked,
              d.sent_at, d.delivered_at, d.read_at
       FROM daily_urdu_summaries s
       LEFT JOIN notification_deliveries d ON d.id = s.delivery_id
       WHERE s.farm_id = $1
       ORDER BY s.created_at DESC
       LIMIT $2`,
      [farmId, Math.min(Math.max(limit, 1), 100)],
    )) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: asText(r.id),
      reportDate: asText(r.report_date),
      urduText: asText(r.urdu_text),
      structuredData: r.structured_data,
      isTest: Boolean(r.is_test),
      createdAt: asText(r.created_at),
      delivery: r.delivery_id
        ? {
            id: asText(r.delivery_id),
            status: asText(r.delivery_status),
            provider: asText(r.provider),
            providerMessageId: asTextOrNull(r.provider_message_id),
            isMock: Boolean(r.is_mock),
            recipientPhoneMasked: asTextOrNull(r.recipient_phone_masked),
            sentAt: asTextOrNull(r.sent_at),
            deliveredAt: asTextOrNull(r.delivered_at),
            readAt: asTextOrNull(r.read_at),
          }
        : null,
    }));
  }
}
