import {
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AlertPolicyConfig,
  AlertPriority,
  AlertStatus,
  DEFAULT_ALERT_POLICY,
  NotificationChannel,
  asText,
  asTextOrNull,
  computeEscalationDueAt,
  computeNextRetryAt,
  maskPhoneNumber,
  priorityMeetsMinimum,
  shouldGroupAlert,
  verifyWebhookSignature,
} from './alert-engine';
import {
  AlertActionDto,
  AlertFilterDto,
  AlertPolicyUpdateDto,
  CameraAlertContractDto,
  DeliveryWebhookDto,
  NotificationPreferenceUpdateDto,
} from './alerts.dto';
import { NotificationProviderService } from './notification-provider';

export interface AlertCandidate {
  farmId: string;
  shedId?: string | null;
  batchId?: string | null;
  category: string;
  priority: AlertPriority;
  title: string;
  description: string;
  recommendedAction: string;
  dedupKey: string;
  sourceModule: string;
  sourceRef?: string | null;
  isSimulated?: boolean;
  metadata?: Record<string, unknown>;
}

interface FarmMemberRecipient {
  userId: string;
  fullName: string;
  role: string;
  phoneE164: string | null;
  phoneVerified: boolean;
  inAppEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  minPriority: AlertPriority;
  consentGranted: boolean;
  optedOutAt: string | null;
}

@Injectable()
export class AlertsService implements OnModuleInit, OnModuleDestroy {
  private workerTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly provider: NotificationProviderService,
  ) {}

  async onModuleInit() {
    // Crash/restart recovery: reset any deliveries stuck in 'sending' back to 'pending'
    try {
      await this.dataSource.query(
        `UPDATE notification_deliveries
         SET status = 'pending', next_retry_at = now(), updated_at = now()
         WHERE status = 'sending'`,
      );
    } catch {
      // Ignore if table doesn't exist yet during early migration bootstrap
    }

    if (process.env.NODE_ENV !== 'test') {
      this.workerTimer = setInterval(() => {
        void this.runBackgroundCycle();
      }, 30_000);
      this.workerTimer.unref();
    }
  }

  onModuleDestroy() {
    if (this.workerTimer) {
      clearInterval(this.workerTimer);
      this.workerTimer = null;
    }
  }

  async runBackgroundCycle(): Promise<{
    scannedFarms: number;
    generatedOrGrouped: number;
    escalated: number;
    deliveriesProcessed: number;
  }> {
    if (this.isProcessing) {
      return {
        scannedFarms: 0,
        generatedOrGrouped: 0,
        escalated: 0,
        deliveriesProcessed: 0,
      };
    }
    this.isProcessing = true;
    try {
      const farms = (await this.dataSource.query(
        `SELECT id FROM farms WHERE is_active = true`,
      )) as Array<{ id: string }>;

      let generatedOrGrouped = 0;
      for (const f of farms) {
        const res = await this.scanFarmEvents(f.id);
        generatedOrGrouped += res.processed;
      }
      const escalated = await this.processEscalations();
      const deliveriesProcessed = await this.processPendingDeliveries();
      return {
        scannedFarms: farms.length,
        generatedOrGrouped,
        escalated,
        deliveriesProcessed,
      };
    } finally {
      this.isProcessing = false;
    }
  }

  async getPolicy(farmId: string): Promise<AlertPolicyConfig> {
    const rows = (await this.dataSource.query(
      `SELECT grouping_window_minutes, cooldown_minutes,
              escalate_critical_minutes, escalate_high_minutes,
              escalate_medium_minutes, escalate_low_enabled,
              auto_escalate_if_no_manager
       FROM alert_policies WHERE farm_id = $1`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) return { ...DEFAULT_ALERT_POLICY };
    const r = rows[0];
    return {
      groupingWindowMinutes: Number(r.grouping_window_minutes),
      cooldownMinutes: Number(r.cooldown_minutes),
      escalateCriticalMinutes: Number(r.escalate_critical_minutes),
      escalateHighMinutes: Number(r.escalate_high_minutes),
      escalateMediumMinutes:
        r.escalate_medium_minutes === null
          ? null
          : Number(r.escalate_medium_minutes),
      escalateLowEnabled: Boolean(r.escalate_low_enabled),
      autoEscalateIfNoManager: Boolean(r.auto_escalate_if_no_manager),
    };
  }

  async updatePolicy(
    farmId: string,
    actorUserId: string,
    dto: AlertPolicyUpdateDto,
  ): Promise<AlertPolicyConfig> {
    const before = await this.getPolicy(farmId);
    const next: AlertPolicyConfig = {
      groupingWindowMinutes:
        dto.groupingWindowMinutes ?? before.groupingWindowMinutes,
      cooldownMinutes: dto.cooldownMinutes ?? before.cooldownMinutes,
      escalateCriticalMinutes:
        dto.escalateCriticalMinutes ?? before.escalateCriticalMinutes,
      escalateHighMinutes:
        dto.escalateHighMinutes ?? before.escalateHighMinutes,
      escalateMediumMinutes:
        dto.escalateMediumMinutes !== undefined
          ? dto.escalateMediumMinutes
          : before.escalateMediumMinutes,
      escalateLowEnabled: dto.escalateLowEnabled ?? before.escalateLowEnabled,
      autoEscalateIfNoManager:
        dto.autoEscalateIfNoManager ?? before.autoEscalateIfNoManager,
    };

    await this.dataSource.query(
      `INSERT INTO alert_policies (
         farm_id, grouping_window_minutes, cooldown_minutes,
         escalate_critical_minutes, escalate_high_minutes,
         escalate_medium_minutes, escalate_low_enabled,
         auto_escalate_if_no_manager, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now())
       ON CONFLICT (farm_id) DO UPDATE SET
         grouping_window_minutes = EXCLUDED.grouping_window_minutes,
         cooldown_minutes = EXCLUDED.cooldown_minutes,
         escalate_critical_minutes = EXCLUDED.escalate_critical_minutes,
         escalate_high_minutes = EXCLUDED.escalate_high_minutes,
         escalate_medium_minutes = EXCLUDED.escalate_medium_minutes,
         escalate_low_enabled = EXCLUDED.escalate_low_enabled,
         auto_escalate_if_no_manager = EXCLUDED.auto_escalate_if_no_manager,
         updated_at = now()`,
      [
        farmId,
        next.groupingWindowMinutes,
        next.cooldownMinutes,
        next.escalateCriticalMinutes,
        next.escalateHighMinutes,
        next.escalateMediumMinutes,
        next.escalateLowEnabled,
        next.autoEscalateIfNoManager,
      ],
    );

    await this.recordAuditLog(farmId, actorUserId, 'alert_policy', before, next);
    return next;
  }

  async getMyPreferences(farmId: string, userId: string) {
    const rows = (await this.dataSource.query(
      `SELECT phone_e164, phone_verified, in_app_enabled, sms_enabled,
              whatsapp_enabled, min_priority, consent_granted, opted_out_at, updated_at
       FROM notification_preferences
       WHERE farm_id = $1 AND user_id = $2`,
      [farmId, userId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      return {
        farmId,
        userId,
        phoneMasked: null,
        hasPhone: false,
        phoneVerified: false,
        inAppEnabled: true,
        smsEnabled: false,
        whatsappEnabled: false,
        minPriority: 'Medium' as AlertPriority,
        consentGranted: false,
        optedOutAt: null,
        providerAvailability: this.provider.getAvailability(),
      };
    }

    const r = rows[0];
    const phone = typeof r.phone_e164 === 'string' ? r.phone_e164 : null;
    return {
      farmId,
      userId,
      phoneMasked: maskPhoneNumber(phone),
      hasPhone: Boolean(phone),
      phoneVerified: Boolean(r.phone_verified),
      inAppEnabled: Boolean(r.in_app_enabled),
      smsEnabled: Boolean(r.sms_enabled),
      whatsappEnabled: Boolean(r.whatsapp_enabled),
      minPriority: String(r.min_priority) as AlertPriority,
      consentGranted: Boolean(r.consent_granted),
      optedOutAt: asTextOrNull(r.opted_out_at),
      updatedAt: asTextOrNull(r.updated_at),
      providerAvailability: this.provider.getAvailability(),
    };
  }

  async updateMyPreferences(
    farmId: string,
    userId: string,
    dto: NotificationPreferenceUpdateDto,
  ) {
    const existingRows = (await this.dataSource.query(
      `SELECT phone_e164, phone_verified, in_app_enabled, sms_enabled,
              whatsapp_enabled, min_priority, consent_granted, opted_out_at
       FROM notification_preferences
       WHERE farm_id = $1 AND user_id = $2`,
      [farmId, userId],
    )) as Array<Record<string, unknown>>;

    const prev = existingRows[0];
    const nextPhone =
      dto.phoneE164 !== undefined
        ? dto.phoneE164
        : prev && typeof prev.phone_e164 === 'string'
          ? prev.phone_e164
          : null;
    const nextPhoneVerified =
      dto.phoneVerified !== undefined
        ? dto.phoneVerified
        : prev
          ? Boolean(prev.phone_verified)
          : false;
    const nextInApp =
      dto.inAppEnabled !== undefined
        ? dto.inAppEnabled
        : prev
          ? Boolean(prev.in_app_enabled)
          : true;
    const nextSms =
      dto.smsEnabled !== undefined
        ? dto.smsEnabled
        : prev
          ? Boolean(prev.sms_enabled)
          : false;
    const nextWhatsapp =
      dto.whatsappEnabled !== undefined
        ? dto.whatsappEnabled
        : prev
          ? Boolean(prev.whatsapp_enabled)
          : false;
    const nextMinPriority =
      dto.minPriority ??
      (prev && typeof prev.min_priority === 'string'
        ? (prev.min_priority as AlertPriority)
        : 'Medium');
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

    await this.dataSource.query(
      `INSERT INTO notification_preferences (
         farm_id, user_id, phone_e164, phone_verified, in_app_enabled,
         sms_enabled, whatsapp_enabled, min_priority, consent_granted,
         opted_out_at, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())
       ON CONFLICT (farm_id, user_id) DO UPDATE SET
         phone_e164 = EXCLUDED.phone_e164,
         phone_verified = EXCLUDED.phone_verified,
         in_app_enabled = EXCLUDED.in_app_enabled,
         sms_enabled = EXCLUDED.sms_enabled,
         whatsapp_enabled = EXCLUDED.whatsapp_enabled,
         min_priority = EXCLUDED.min_priority,
         consent_granted = EXCLUDED.consent_granted,
         opted_out_at = EXCLUDED.opted_out_at,
         updated_at = now()`,
      [
        farmId,
        userId,
        nextPhone,
        nextPhoneVerified,
        nextInApp,
        nextSms,
        nextWhatsapp,
        nextMinPriority,
        nextConsent,
        nextOptedOut,
      ],
    );

    await this.recordAuditLog(
      farmId,
      userId,
      'notification_preferences',
      prev
        ? {
            phoneMasked: maskPhoneNumber(
              typeof prev.phone_e164 === 'string' ? prev.phone_e164 : null,
            ),
            inAppEnabled: Boolean(prev.in_app_enabled),
            smsEnabled: Boolean(prev.sms_enabled),
            whatsappEnabled: Boolean(prev.whatsapp_enabled),
            minPriority: prev.min_priority,
            consentGranted: Boolean(prev.consent_granted),
          }
        : null,
      {
        phoneMasked: maskPhoneNumber(nextPhone),
        inAppEnabled: nextInApp,
        smsEnabled: nextSms,
        whatsappEnabled: nextWhatsapp,
        minPriority: nextMinPriority,
        consentGranted: nextConsent,
        optedOut: Boolean(nextOptedOut),
      },
    );

    return this.getMyPreferences(farmId, userId);
  }

  async ingestAlert(
    candidate: AlertCandidate,
  ): Promise<{ alertId: string; created: boolean; grouped: boolean }> {
    const now = new Date();
    const policy = await this.getPolicy(candidate.farmId);

    // Check if an alert with the same dedup_key exists recently
    const existingRows = (await this.dataSource.query(
      `SELECT id, status, last_occurred_at, occurrence_count, priority
       FROM alerts
       WHERE farm_id = $1 AND dedup_key = $2
       ORDER BY last_occurred_at DESC
       LIMIT 1`,
      [candidate.farmId, candidate.dedupKey],
    )) as Array<Record<string, unknown>>;

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      const existingStatus = asText(existing.status) as AlertStatus;
      const lastOccurred = new Date(asText(existing.last_occurred_at));
      const decision = shouldGroupAlert(existingStatus, lastOccurred, now, policy);

      if (decision.group) {
        const alertId = asText(existing.id);
        await this.dataSource.query(
          `UPDATE alerts
           SET occurrence_count = occurrence_count + 1,
               last_occurred_at = $2,
               updated_at = now()
           WHERE id = $1`,
          [alertId, now.toISOString()],
        );
        await this.dataSource.query(
          `INSERT INTO alert_events (
             alert_id, farm_id, source_module, source_ref, occurred_at, summary, payload
           ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            alertId,
            candidate.farmId,
            candidate.sourceModule,
            candidate.sourceRef ?? null,
            now.toISOString(),
            candidate.description,
            JSON.stringify({
              groupingReason: decision.reason,
              ...candidate.metadata,
            }),
          ],
        );
        await this.dataSource.query(
          `INSERT INTO alert_actions (alert_id, farm_id, action_type, notes)
           VALUES ($1,$2,'grouped',$3)`,
          [alertId, candidate.farmId, `Grouped repeated event (${decision.reason})`],
        );
        return { alertId, created: false, grouped: true };
      }
    }

    // Determine primary recipient (Farm Manager first, Owner directly if no eligible Manager)
    const recipients = await this.getFarmRecipients(candidate.farmId);
    const manager = recipients.find((r) => r.role === 'FARM_MANAGER') ?? null;
    const owner = recipients.find((r) => r.role === 'FARM_OWNER') ?? null;

    const assignedRecipient = manager ?? (policy.autoEscalateIfNoManager ? owner : null);
    const escalationTarget = manager && owner ? owner : null;
    const escalationDueAt = computeEscalationDueAt(
      candidate.priority,
      now,
      policy,
      Boolean(manager && escalationTarget),
    );

    const inserted = (await this.dataSource.query(
      `INSERT INTO alerts (
         farm_id, shed_id, batch_id, category, priority, title, description,
         recommended_action, status, dedup_key, occurrence_count,
         first_occurred_at, last_occurred_at, assigned_user_id,
         escalation_target_user_id, escalation_due_at,
         source_module, source_ref, is_simulated, metadata
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'Open',$9,1,$10,$10,$11,$12,$13,$14,$15,$16,$17)
       RETURNING id`,
      [
        candidate.farmId,
        candidate.shedId ?? null,
        candidate.batchId ?? null,
        candidate.category,
        candidate.priority,
        candidate.title,
        candidate.description,
        candidate.recommendedAction,
        candidate.dedupKey,
        now.toISOString(),
        assignedRecipient?.userId ?? null,
        escalationTarget?.userId ?? null,
        escalationDueAt ? escalationDueAt.toISOString() : null,
        candidate.sourceModule,
        candidate.sourceRef ?? null,
        Boolean(candidate.isSimulated),
        JSON.stringify(candidate.metadata ?? {}),
      ],
    )) as Array<{ id: string }>;

    const alertId = inserted[0].id;

    await this.dataSource.query(
      `INSERT INTO alert_events (
         alert_id, farm_id, source_module, source_ref, occurred_at, summary, payload
       ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        alertId,
        candidate.farmId,
        candidate.sourceModule,
        candidate.sourceRef ?? null,
        now.toISOString(),
        candidate.description,
        JSON.stringify(candidate.metadata ?? {}),
      ],
    );

    await this.dataSource.query(
      `INSERT INTO alert_actions (alert_id, farm_id, action_type, notes)
       VALUES ($1,$2,'created',$3)`,
      [
        alertId,
        candidate.farmId,
        assignedRecipient
          ? `Assigned to ${assignedRecipient.role} (${assignedRecipient.fullName})`
          : 'Alert created (no active manager or owner recipient)',
      ],
    );

    if (assignedRecipient) {
      await this.enqueueAlertNotifications(
        alertId,
        candidate.farmId,
        candidate.priority,
        candidate.title,
        candidate.description,
        candidate.recommendedAction,
        assignedRecipient,
        'initial',
        candidate.metadata,
      );
    }

    await this.processPendingDeliveries();

    return { alertId, created: true, grouped: false };
  }

  async scanFarmEvents(farmId: string): Promise<{ processed: number; created: number; grouped: number }> {
    let processed = 0;
    let created = 0;
    let grouped = 0;

    const recordResult = (r: { created: boolean; grouped: boolean }) => {
      processed += 1;
      if (r.created) created += 1;
      if (r.grouped) grouped += 1;
    };

    // 1. Heat-stress & temperature forecast risk events (from C2)
    const riskEvents = (await this.dataSource.query(
      `SELECT re.id, re.shed_id, re.event_type, re.severity, re.message, re.dedup_key,
              s.name AS shed_name
       FROM risk_events re
       LEFT JOIN sheds s ON s.id = re.shed_id
       WHERE re.farm_id = $1 AND re.status = 'open'
       ORDER BY re.triggered_at DESC
       LIMIT 30`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const re of riskEvents) {
      const ref = `risk_event:${String(re.id)}`;
      if (await this.hasProcessedSourceRef(farmId, 'heat_stress', ref)) continue;
      const isHigh = String(re.severity) === 'High';
      const shedLabel = typeof re.shed_name === 'string' ? re.shed_name : 'Shed';
      const eventType = String(re.event_type);
      const res = await this.ingestAlert({
        farmId,
        shedId: typeof re.shed_id === 'string' ? re.shed_id : null,
        category: eventType.includes('forecast')
          ? 'temperature_forecast'
          : 'heat_stress',
        priority: isHigh ? 'Critical' : 'High',
        title: `${shedLabel}: ${eventType.includes('forecast') ? 'Predicted temperature breach' : 'Heat-stress risk elevated'}`,
        description: String(re.message),
        recommendedAction:
          'Inspect shed ventilation fans, cooling pads, and drinker line availability immediately.',
        dedupKey: `heat:${asText(re.shed_id, 'farm')}:${eventType}`,
        sourceModule: 'heat_stress',
        sourceRef: ref,
      });
      recordResult(res);
    }

    // 2. Excess humidity, ammonia, and CO2 from latest shed_risk_assessments
    const latestEnv = (await this.dataSource.query(
      `SELECT DISTINCT ON (sra.shed_id)
              sra.id, sra.shed_id, sra.humidity_rh, sra.ammonia_ppm, sra.co2_ppm,
              s.name AS shed_name
       FROM shed_risk_assessments sra
       LEFT JOIN sheds s ON s.id = sra.shed_id
       WHERE sra.farm_id = $1 AND sra.assessed_at >= now() - interval '2 hours'
       ORDER BY sra.shed_id, sra.assessed_at DESC`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const row of latestEnv) {
      const shedName = typeof row.shed_name === 'string' ? row.shed_name : 'Shed';
      const shedId = typeof row.shed_id === 'string' ? row.shed_id : null;
      const rh = row.humidity_rh !== null ? Number(row.humidity_rh) : null;
      const nh3 = row.ammonia_ppm !== null ? Number(row.ammonia_ppm) : null;
      const co2 = row.co2_ppm !== null ? Number(row.co2_ppm) : null;

      if (rh !== null && rh >= 75) {
        const ref = `env_rh:${String(row.id)}`;
        if (!(await this.hasProcessedSourceRef(farmId, 'environment', ref))) {
          recordResult(
            await this.ingestAlert({
              farmId,
              shedId,
              category: 'humidity',
              priority: rh >= 85 ? 'High' : 'Medium',
              title: `${shedName}: Excess humidity (${rh.toFixed(1)}% RH)`,
              description: `Relative humidity reached ${rh.toFixed(1)}% RH, increasing litter moisture and heat-stress risk.`,
              recommendedAction:
                'Check minimum ventilation airflow, drinker leaks, and litter condition.',
              dedupKey: `humidity:${shedId ?? 'farm'}`,
              sourceModule: 'environment',
              sourceRef: ref,
            }),
          );
        }
      }
      if (nh3 !== null && nh3 >= 20) {
        const ref = `env_nh3:${String(row.id)}`;
        if (!(await this.hasProcessedSourceRef(farmId, 'environment', ref))) {
          recordResult(
            await this.ingestAlert({
              farmId,
              shedId,
              category: 'ammonia',
              priority: nh3 >= 25 ? 'High' : 'Medium',
              title: `${shedName}: Elevated ammonia (${nh3.toFixed(1)} ppm)`,
              description: `Ammonia concentration reached ${nh3.toFixed(1)} ppm.`,
              recommendedAction:
                'Increase fresh air exchange and inspect wet litter zones.',
              dedupKey: `ammonia:${shedId ?? 'farm'}`,
              sourceModule: 'environment',
              sourceRef: ref,
            }),
          );
        }
      }
      if (co2 !== null && co2 >= 2500) {
        const ref = `env_co2:${String(row.id)}`;
        if (!(await this.hasProcessedSourceRef(farmId, 'environment', ref))) {
          recordResult(
            await this.ingestAlert({
              farmId,
              shedId,
              category: 'co2',
              priority: co2 >= 3000 ? 'High' : 'Medium',
              title: `${shedName}: Elevated CO2 (${Math.round(co2)} ppm)`,
              description: `Carbon dioxide reached ${Math.round(co2)} ppm, indicating insufficient ventilation.`,
              recommendedAction:
                'Inspect air inlets, exhaust fans, and heater combustion.',
              dedupKey: `co2:${shedId ?? 'farm'}`,
              sourceModule: 'environment',
              sourceRef: ref,
            }),
          );
        }
      }
    }

    // 3. Sensor faults (from C1)
    const faults = (await this.dataSource.query(
      `SELECT sf.id, sf.kind, sf.detail, sn.shed_id, sn.identifier, sn.source
       FROM sensor_faults sf
       JOIN sensor_nodes sn ON sn.id = sf.node_id
       WHERE sn.farm_id = $1 AND sf.resolved_at IS NULL
       ORDER BY sf.detected_at DESC
       LIMIT 20`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const f of faults) {
      const ref = `sensor_fault:${asText(f.id)}`;
      if (await this.hasProcessedSourceRef(farmId, 'telemetry', ref)) continue;
      recordResult(
        await this.ingestAlert({
          farmId,
          shedId: typeof f.shed_id === 'string' ? f.shed_id : null,
          category: 'sensor_fault',
          priority: asText(f.kind) === 'silent' ? 'High' : 'Medium',
          title: `Sensor ${asText(f.identifier)} fault: ${asText(f.kind)}`,
          description:
            typeof f.detail === 'string' && f.detail
              ? f.detail
              : `Fault detected on sensor node ${asText(f.identifier)}.`,
          recommendedAction:
            'Inspect sensor wiring, power supply, and calibration status.',
          dedupKey: `sensor_fault:${asText(f.identifier)}:${asText(f.kind)}`,
          sourceModule: 'telemetry',
          sourceRef: ref,
          isSimulated: asText(f.source) === 'simulator',
        }),
      );
    }

    // 4. Open electricity outages (from P4)
    const outages = (await this.dataSource.query(
      `SELECT id, started_at, source
       FROM electricity_outages
       WHERE farm_id = $1 AND ended_at IS NULL
       ORDER BY started_at DESC
       LIMIT 5`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const o of outages) {
      const ref = `power_outage:${asText(o.id)}`;
      if (await this.hasProcessedSourceRef(farmId, 'power', ref)) continue;
      recordResult(
        await this.ingestAlert({
          farmId,
          category: 'power_outage',
          priority: 'Critical',
          title: 'Main electricity outage detected',
          description: `Confirmed main supply outage started at ${asText(o.started_at)}.`,
          recommendedAction:
            'Verify backup generator startup and ventilation power transfer immediately.',
          dedupKey: `power_outage:${farmId}`,
          sourceModule: 'power',
          sourceRef: ref,
          isSimulated: asText(o.source) === 'simulator',
        }),
      );
    }

    // 5. Running generator sessions (from P4)
    const gens = (await this.dataSource.query(
      `SELECT id, started_at, source
       FROM generator_sessions
       WHERE farm_id = $1 AND ended_at IS NULL
       ORDER BY started_at DESC
       LIMIT 5`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const g of gens) {
      const ref = `gen_session:${asText(g.id)}`;
      if (await this.hasProcessedSourceRef(farmId, 'power', ref)) continue;
      recordResult(
        await this.ingestAlert({
          farmId,
          category: 'generator_status',
          priority: 'Medium',
          title: 'Backup generator is running',
          description: `Generator session active since ${asText(g.started_at)}.`,
          recommendedAction:
            'Check diesel fuel level, load stability, and generator oil pressure.',
          dedupKey: `generator_running:${farmId}`,
          sourceModule: 'power',
          sourceRef: ref,
          isSimulated: asText(g.source) === 'simulator',
        }),
      );
    }

    // 6. Abnormal water consumption & elevated mortality from recent flock records (from C4)
    const flockAnomalies = (await this.dataSource.query(
      `SELECT fr.id, fr.batch_id, fr.day::text AS day, fr.mortality,
              fr.feed, fr.water, fb.shed_id, fb.code,
              fb.chicks, fb.water_min, fb.water_max
       FROM flock_records fr
       JOIN flock_batches fb ON fb.id = fr.batch_id
       WHERE fb.farm_id = $1 AND fb.status = 'Active'
         AND fr.day >= current_date - interval '2 days'
       ORDER BY fr.day DESC
       LIMIT 20`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    for (const fr of flockAnomalies) {
      const feed = Number(fr.feed ?? 0);
      const water = Number(fr.water ?? 0);
      const mort = Number(fr.mortality ?? 0);
      const chicks = Math.max(1, Number(fr.chicks ?? 1));
      const ratio = feed > 0 ? water / feed : null;
      const wMin = fr.water_min !== null ? Number(fr.water_min) : 1.5;
      const wMax = fr.water_max !== null ? Number(fr.water_max) : 2.5;

      if (ratio !== null && (ratio < wMin || ratio > wMax)) {
        const ref = `water_abn:${asText(fr.id)}`;
        if (!(await this.hasProcessedSourceRef(farmId, 'production', ref))) {
          recordResult(
            await this.ingestAlert({
              farmId,
              shedId: typeof fr.shed_id === 'string' ? fr.shed_id : null,
              batchId: asText(fr.batch_id),
              category: 'water_abnormal',
              priority: 'High',
              title: `Batch ${asText(fr.code)}: Abnormal water-to-feed ratio (${ratio.toFixed(2)})`,
              description: `Water-to-feed ratio on ${asText(fr.day)} was ${ratio.toFixed(2)} (expected ${wMin}–${wMax}).`,
              recommendedAction:
                'Inspect drinker lines for blockages or leaks and check shed temperature.',
              dedupKey: `water_abnormal:${asText(fr.batch_id)}`,
              sourceModule: 'production',
              sourceRef: ref,
            }),
          );
        }
      }

      const dailyMortPct = (mort * 100) / chicks;
      if (dailyMortPct >= 1.0) {
        const ref = `mort_abn:${asText(fr.id)}`;
        if (!(await this.hasProcessedSourceRef(farmId, 'production', ref))) {
          recordResult(
            await this.ingestAlert({
              farmId,
              shedId: typeof fr.shed_id === 'string' ? fr.shed_id : null,
              batchId: asText(fr.batch_id),
              category: 'mortality_abnormal',
              priority: dailyMortPct >= 2.0 ? 'Critical' : 'High',
              title: `Batch ${asText(fr.code)}: Elevated daily mortality (${mort} birds, ${dailyMortPct.toFixed(2)}%)`,
              description: `Recorded ${mort} mortalities on ${asText(fr.day)}.`,
              recommendedAction:
                'Conduct immediate flock health inspection and consult a poultry veterinarian.',
              dedupKey: `mortality_abnormal:${asText(fr.batch_id)}`,
              sourceModule: 'production',
              sourceRef: ref,
            }),
          );
        }
      }
    }

    return { processed, created, grouped };
  }

  async ingestCameraAlert(farmId: string, dto: CameraAlertContractDto) {
    const res = await this.ingestAlert({
      farmId,
      shedId: dto.shedId ?? null,
      category: 'camera_alert',
      priority: dto.priority,
      title: dto.title,
      description: dto.description,
      recommendedAction:
        dto.recommendedAction ||
        'Perform a manual shed inspection to confirm the camera observation.',
      dedupKey: `camera:${dto.shedId ?? 'farm'}:${dto.eventType}`,
      sourceModule: 'camera_contract',
      sourceRef: `camera:${dto.eventType}:${Date.now()}`,
      isSimulated: dto.isSimulated ?? false,
      metadata: {
        cameraEventType: dto.eventType,
        requiresManualConfirmation: true,
      },
    });
    return {
      ...res,
      contractVersion: 'c5-camera-alert-v1',
      requiresManualConfirmation: true,
    };
  }

  async processEscalations(nowOverride?: Date): Promise<number> {
    const now = nowOverride ?? new Date();
    const dueAlerts = (await this.dataSource.query(
      `SELECT id, farm_id, priority, title, description, recommended_action,
              escalation_target_user_id
       FROM alerts
       WHERE status = 'Open'
         AND escalated_at IS NULL
         AND escalation_cancelled_at IS NULL
         AND escalation_due_at IS NOT NULL
         AND escalation_due_at <= $1
         AND escalation_target_user_id IS NOT NULL`,
      [now.toISOString()],
    )) as Array<Record<string, unknown>>;

    let count = 0;
    for (const a of dueAlerts) {
      const alertId = String(a.id);
      const farmId = String(a.farm_id);
      const ownerId = String(a.escalation_target_user_id);

      const updated = (await this.dataSource.query(
        `UPDATE alerts
         SET escalated_at = $2, updated_at = now()
         WHERE id = $1 AND status = 'Open' AND escalated_at IS NULL
         RETURNING id`,
        [alertId, now.toISOString()],
      )) as Array<{ id: string }>;

      if (updated.length === 0) continue;

      await this.dataSource.query(
        `INSERT INTO alert_actions (alert_id, farm_id, action_type, notes)
         VALUES ($1,$2,'escalated','Escalated to Farm Owner after acknowledgement timeout')`,
        [alertId, farmId],
      );

      const recipients = await this.getFarmRecipients(farmId);
      const owner = recipients.find((r) => r.userId === ownerId);
      if (owner) {
        await this.enqueueAlertNotifications(
          alertId,
          farmId,
          String(a.priority) as AlertPriority,
          `[ESCALATED] ${String(a.title)}`,
          `Unacknowledged farm alert escalated to Owner: ${String(a.description)}`,
          String(a.recommended_action),
          owner,
          'escalation',
        );
      }
      count += 1;
    }

    if (count > 0) {
      await this.processPendingDeliveries();
    }
    return count;
  }

  async acknowledgeAlert(
    farmId: string,
    alertId: string,
    actorUserId: string,
    dto: AlertActionDto,
  ) {
    const rows = (await this.dataSource.query(
      `UPDATE alerts
       SET status = CASE WHEN status = 'Open' THEN 'Acknowledged' ELSE status END,
           acknowledged_by_user_id = COALESCE(acknowledged_by_user_id, $3),
           acknowledged_at = COALESCE(acknowledged_at, now()),
           escalation_cancelled_at = COALESCE(escalation_cancelled_at, now()),
           updated_at = now()
       WHERE id = $1 AND farm_id = $2
       RETURNING id, status, acknowledged_at, escalation_cancelled_at`,
      [alertId, farmId, actorUserId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      throw new NotFoundException('Alert not found.');
    }

    await this.dataSource.query(
      `INSERT INTO alert_actions (alert_id, farm_id, actor_user_id, action_type, notes)
       VALUES ($1,$2,$3,'acknowledged',$4)`,
      [alertId, farmId, actorUserId, dto.notes?.trim() || 'Alert acknowledged'],
    );

    return this.getAlertDetail(farmId, alertId);
  }

  async resolveAlert(
    farmId: string,
    alertId: string,
    actorUserId: string,
    dto: AlertActionDto,
  ) {
    const rows = (await this.dataSource.query(
      `UPDATE alerts
       SET status = 'Resolved',
           resolved_by_user_id = $3,
           resolved_at = now(),
           escalation_cancelled_at = COALESCE(escalation_cancelled_at, now()),
           updated_at = now()
       WHERE id = $1 AND farm_id = $2
       RETURNING id`,
      [alertId, farmId, actorUserId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      throw new NotFoundException('Alert not found.');
    }

    await this.dataSource.query(
      `INSERT INTO alert_actions (alert_id, farm_id, actor_user_id, action_type, notes)
       VALUES ($1,$2,$3,'resolved',$4)`,
      [alertId, farmId, actorUserId, dto.notes?.trim() || 'Alert resolved'],
    );

    return this.getAlertDetail(farmId, alertId);
  }

  async listAlerts(farmId: string, filter: AlertFilterDto) {
    const params: unknown[] = [farmId];
    const where: string[] = ['a.farm_id = $1'];

    if (filter.status) {
      params.push(filter.status);
      where.push(`a.status = $${params.length}`);
    }
    if (filter.priority) {
      params.push(filter.priority);
      where.push(`a.priority = $${params.length}`);
    }
    if (filter.priorityOnly === 'true') {
      where.push(`a.priority IN ('High','Critical')`);
    }
    if (filter.category) {
      params.push(filter.category);
      where.push(`a.category = $${params.length}`);
    }
    if (filter.shedId) {
      params.push(filter.shedId);
      where.push(`a.shed_id = $${params.length}`);
    }

    const limit = filter.limit ?? 50;
    params.push(limit);

    const rows = (await this.dataSource.query(
      `SELECT a.id, a.farm_id, a.shed_id, s.name AS shed_name, a.batch_id,
              a.category, a.priority, a.title, a.description, a.recommended_action,
              a.status, a.occurrence_count, a.first_occurred_at, a.last_occurred_at,
              a.assigned_user_id, u_asg.full_name AS assigned_user_name,
              a.escalation_due_at, a.escalated_at, a.escalation_cancelled_at,
              a.acknowledged_at, a.resolved_at, a.source_module, a.is_simulated,
              a.created_at, a.updated_at
       FROM alerts a
       LEFT JOIN sheds s ON s.id = a.shed_id
       LEFT JOIN users u_asg ON u_asg.id = a.assigned_user_id
       WHERE ${where.join(' AND ')}
       ORDER BY
         CASE a.status WHEN 'Open' THEN 0 WHEN 'Acknowledged' THEN 1 ELSE 2 END,
         CASE a.priority WHEN 'Critical' THEN 0 WHEN 'High' THEN 1 WHEN 'Medium' THEN 2 ELSE 3 END,
         a.last_occurred_at DESC
       LIMIT $${params.length}`,
      params,
    )) as Array<Record<string, unknown>>;

    const countsRows = (await this.dataSource.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'Open')::int AS open_count,
         COUNT(*) FILTER (WHERE status = 'Open' AND priority IN ('High','Critical'))::int AS open_priority_count,
         COUNT(*) FILTER (WHERE status = 'Acknowledged')::int AS acknowledged_count,
         COUNT(*) FILTER (WHERE status = 'Resolved')::int AS resolved_count,
         COUNT(*) FILTER (WHERE escalated_at IS NOT NULL)::int AS escalated_count
       FROM alerts WHERE farm_id = $1`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    const c = countsRows[0] ?? {};
    return {
      summary: {
        openCount: Number(c.open_count ?? 0),
        openPriorityCount: Number(c.open_priority_count ?? 0),
        acknowledgedCount: Number(c.acknowledged_count ?? 0),
        resolvedCount: Number(c.resolved_count ?? 0),
        escalatedCount: Number(c.escalated_count ?? 0),
      },
      alerts: rows.map((r) => this.mapAlertRow(r)),
    };
  }

  async getAlertDetail(farmId: string, alertId: string) {
    const rows = (await this.dataSource.query(
      `SELECT a.*, s.name AS shed_name,
              u_asg.full_name AS assigned_user_name,
              u_esc.full_name AS escalation_target_name,
              u_ack.full_name AS acknowledged_by_name,
              u_res.full_name AS resolved_by_name
       FROM alerts a
       LEFT JOIN sheds s ON s.id = a.shed_id
       LEFT JOIN users u_asg ON u_asg.id = a.assigned_user_id
       LEFT JOIN users u_esc ON u_esc.id = a.escalation_target_user_id
       LEFT JOIN users u_ack ON u_ack.id = a.acknowledged_by_user_id
       LEFT JOIN users u_res ON u_res.id = a.resolved_by_user_id
       WHERE a.id = $1 AND a.farm_id = $2`,
      [alertId, farmId],
    )) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      throw new NotFoundException('Alert not found.');
    }

    const events = (await this.dataSource.query(
      `SELECT id, source_module, source_ref, occurred_at, summary, payload
       FROM alert_events
       WHERE alert_id = $1
       ORDER BY occurred_at DESC
       LIMIT 50`,
      [alertId],
    )) as Array<Record<string, unknown>>;

    const actions = (await this.dataSource.query(
      `SELECT aa.id, aa.action_type, aa.notes, aa.created_at, u.full_name AS actor_name
       FROM alert_actions aa
       LEFT JOIN users u ON u.id = aa.actor_user_id
       WHERE aa.alert_id = $1
       ORDER BY aa.created_at DESC`,
      [alertId],
    )) as Array<Record<string, unknown>>;

    const deliveries = (await this.dataSource.query(
      `SELECT id, channel, provider, status, attempt_count, provider_message_id,
              recipient_phone_masked, is_mock, last_error, created_at, sent_at,
              delivered_at, read_at
       FROM notification_deliveries
       WHERE alert_id = $1
       ORDER BY created_at DESC`,
      [alertId],
    )) as Array<Record<string, unknown>>;

    const base = this.mapAlertRow(rows[0]);
    return {
      ...base,
      escalationTargetName:
        typeof rows[0].escalation_target_name === 'string'
          ? rows[0].escalation_target_name
          : null,
      acknowledgedByName:
        typeof rows[0].acknowledged_by_name === 'string'
          ? rows[0].acknowledged_by_name
          : null,
      resolvedByName:
        typeof rows[0].resolved_by_name === 'string'
          ? rows[0].resolved_by_name
          : null,
      events: events.map((e) => ({
        id: asText(e.id),
        sourceModule: asText(e.source_module),
        sourceRef: asTextOrNull(e.source_ref),
        occurredAt: asText(e.occurred_at),
        summary: asText(e.summary),
        payload: e.payload ?? {},
      })),
      actions: actions.map((a) => ({
        id: asText(a.id),
        actionType: asText(a.action_type),
        notes: asText(a.notes),
        actorName: typeof a.actor_name === 'string' ? a.actor_name : 'System',
        createdAt: asText(a.created_at),
      })),
      deliveries: deliveries.map((d) => this.mapDeliveryRow(d)),
    };
  }

  async listDeliveries(farmId: string, limit = 50) {
    const rows = (await this.dataSource.query(
      `SELECT d.id, d.alert_id, d.summary_id, d.channel, d.provider, d.status,
              d.attempt_count, d.max_attempts, d.provider_message_id,
              d.recipient_phone_masked, d.template_name, d.is_mock, d.last_error,
              d.created_at, d.sent_at, d.delivered_at, d.read_at,
              u.full_name AS recipient_name
       FROM notification_deliveries d
       LEFT JOIN users u ON u.id = d.recipient_user_id
       WHERE d.farm_id = $1
       ORDER BY d.created_at DESC
       LIMIT $2`,
      [farmId, Math.min(Math.max(limit, 1), 200)],
    )) as Array<Record<string, unknown>>;

    return {
      providerAvailability: this.provider.getAvailability(),
      deliveries: rows.map((r) => ({
        ...this.mapDeliveryRow(r),
        alertId: asTextOrNull(r.alert_id),
        summaryId: asTextOrNull(r.summary_id),
        recipientName:
          typeof r.recipient_name === 'string' ? r.recipient_name : null,
        templateName:
          typeof r.template_name === 'string' ? r.template_name : null,
      })),
    };
  }

  async enqueueDelivery(params: {
    farmId: string;
    alertId?: string | null;
    summaryId?: string | null;
    recipientUserId?: string | null;
    recipientPhone?: string | null;
    channel: NotificationChannel;
    idempotencyKey: string;
    templateName?: string | null;
    messageText: string;
    payload?: Record<string, unknown>;
  }): Promise<string | null> {
    const avail = this.provider.getAvailability();
    const providerName =
      params.channel === 'in_app'
        ? 'in_app'
        : params.channel === 'sms'
          ? avail.sms.provider
          : avail.whatsapp.provider;
    const isMock =
      params.channel === 'in_app'
        ? false
        : params.channel === 'sms'
          ? !avail.sms.configured
          : !avail.whatsapp.configured;

    const inserted = (await this.dataSource.query(
      `INSERT INTO notification_deliveries (
         farm_id, alert_id, summary_id, recipient_user_id, recipient_phone_masked,
         channel, provider, idempotency_key, template_name, message_text,
         payload, status, is_mock
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id`,
      [
        params.farmId,
        params.alertId ?? null,
        params.summaryId ?? null,
        params.recipientUserId ?? null,
        maskPhoneNumber(params.recipientPhone),
        params.channel,
        providerName,
        params.idempotencyKey,
        params.templateName ?? null,
        params.messageText,
        JSON.stringify({
          ...params.payload,
        }),
        isMock,
      ],
    )) as Array<{ id: string }>;

    return inserted[0]?.id ?? null;
  }

  async processPendingDeliveries(nowOverride?: Date): Promise<number> {
    const now = nowOverride ?? new Date();
    const pending = (await this.dataSource.query(
      `SELECT d.id, d.farm_id, d.recipient_user_id, d.channel, d.template_name,
              d.message_text, d.payload, d.attempt_count, d.max_attempts,
              d.failure_history,
              np.phone_e164 AS pref_phone,
              sc.recipient_phone_e164 AS summary_phone
       FROM notification_deliveries d
       LEFT JOIN notification_preferences np
         ON np.farm_id = d.farm_id AND np.user_id = d.recipient_user_id
       LEFT JOIN daily_urdu_summary_configs sc
         ON sc.farm_id = d.farm_id AND d.summary_id IS NOT NULL
       WHERE d.status = 'pending'
         AND d.next_retry_at <= COALESCE($1::timestamptz, now())
       ORDER BY d.created_at ASC
       LIMIT 30`,
      [nowOverride ? nowOverride.toISOString() : null],
    )) as Array<Record<string, unknown>>;

    let processed = 0;
    for (const row of pending) {
      const id = String(row.id);
      const attempt = Number(row.attempt_count) + 1;
      const maxAttempts = Number(row.max_attempts);

      await this.dataSource.query(
        `UPDATE notification_deliveries
         SET status = 'sending', attempt_count = $2, updated_at = now()
         WHERE id = $1`,
        [id, attempt],
      );

      const recipientPhone =
        typeof row.summary_phone === 'string'
          ? row.summary_phone
          : typeof row.pref_phone === 'string'
            ? row.pref_phone
            : null;
      const payload =
        row.payload && typeof row.payload === 'object'
          ? (row.payload as Record<string, unknown>)
          : {};

      const result = await this.provider.send({
        deliveryId: id,
        channel: String(row.channel) as NotificationChannel,
        recipientPhone,
        messageText: String(row.message_text),
        templateName:
          typeof row.template_name === 'string' ? row.template_name : null,
        payload,
        attemptNumber: attempt,
      });

      if (result.ok) {
        await this.dataSource.query(
          `UPDATE notification_deliveries
           SET status = $2::text,
               provider = $3,
               provider_message_id = $4,
               is_mock = $5,
               last_error = NULL,
               sent_at = COALESCE(sent_at, now()),
               delivered_at = CASE WHEN $2::text = 'delivered' THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
               updated_at = now()
           WHERE id = $1`,
          [
            id,
            result.status,
            result.provider,
            result.providerMessageId,
            result.isMock,
          ],
        );
      } else {
        const history = Array.isArray(row.failure_history)
          ? [...row.failure_history]
          : [];
        history.push({
          attempt,
          at: now.toISOString(),
          error: result.error || 'Delivery failed',
        });

        const exhausted = attempt >= maxAttempts;
        const nextRetry = computeNextRetryAt(attempt, now);

        await this.dataSource.query(
          `UPDATE notification_deliveries
           SET status = $2,
               last_error = $3,
               failure_history = $4,
               next_retry_at = $5,
               updated_at = now()
           WHERE id = $1`,
          [
            id,
            exhausted ? 'failed' : 'pending',
            result.error || 'Delivery failed',
            JSON.stringify(history),
            nextRetry.toISOString(),
          ],
        );
      }
      processed += 1;
    }

    return processed;
  }

  async handleWebhookCallback(
    rawPayload: string,
    signatureHeader: string | undefined,
    dto: DeliveryWebhookDto,
  ) {
    const secret = this.provider.getWebhookSecret();
    if (!verifyWebhookSignature(rawPayload, signatureHeader, secret)) {
      throw new UnauthorizedException('Invalid webhook signature.');
    }

    const raw = (await this.dataSource.query(
      `UPDATE notification_deliveries
       SET status = $2::text,
           last_error = CASE WHEN $2::text = 'failed' THEN COALESCE($3, last_error) ELSE NULL END,
           delivered_at = CASE WHEN $2::text IN ('delivered','read') THEN COALESCE(delivered_at, now()) ELSE delivered_at END,
           read_at = CASE WHEN $2::text = 'read' THEN COALESCE(read_at, now()) ELSE read_at END,
           updated_at = now()
       WHERE provider_message_id = $1
       RETURNING id, status, delivered_at, read_at`,
      [dto.providerMessageId, dto.status, dto.error ?? null],
    )) as unknown[];
    const rows = (Array.isArray(raw[0]) ? raw[0] : raw) as Array<Record<string, unknown>>;

    if (rows.length === 0) {
      throw new NotFoundException('Delivery record not found for provider message ID.');
    }

    return {
      updated: true,
      deliveryId: asText(rows[0].id),
      status: asText(rows[0].status),
      deliveredAt: asTextOrNull(rows[0].delivered_at),
      readAt: asTextOrNull(rows[0].read_at),
    };
  }

  async getAuditLogs(farmId: string, limit = 30) {
    const rows = (await this.dataSource.query(
      `SELECT l.id, l.setting_type, l.before_value, l.after_value, l.created_at,
              u.full_name AS actor_name
       FROM notification_audit_logs l
       LEFT JOIN users u ON u.id = l.actor_user_id
       WHERE l.farm_id = $1
       ORDER BY l.created_at DESC
       LIMIT $2`,
      [farmId, limit],
    )) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      id: asText(r.id),
      settingType: asText(r.setting_type),
      beforeValue: r.before_value,
      afterValue: r.after_value,
      actorName: typeof r.actor_name === 'string' ? r.actor_name : 'System',
      createdAt: asText(r.created_at),
    }));
  }

  async recordAuditLog(
    farmId: string,
    actorUserId: string,
    settingType: string,
    beforeValue: unknown,
    afterValue: unknown,
  ) {
    await this.dataSource.query(
      `INSERT INTO notification_audit_logs (
         farm_id, actor_user_id, setting_type, before_value, after_value
       ) VALUES ($1,$2,$3,$4,$5)`,
      [
        farmId,
        actorUserId,
        settingType,
        beforeValue !== null && beforeValue !== undefined
          ? JSON.stringify(beforeValue)
          : null,
        JSON.stringify(afterValue),
      ],
    );
  }

  private async enqueueAlertNotifications(
    alertId: string,
    farmId: string,
    priority: AlertPriority,
    title: string,
    description: string,
    recommendedAction: string,
    recipient: FarmMemberRecipient,
    stage: 'initial' | 'escalation',
    metadata?: Record<string, unknown>,
  ) {
    if (!priorityMeetsMinimum(priority, recipient.minPriority) && stage !== 'escalation') {
      // Always still deliver Critical/High in-app so nothing urgent is hidden
      if (priority !== 'Critical' && priority !== 'High') return;
    }

    const messageText = `[${priority}] ${title}\n${description}\nAction: ${recommendedAction}`;

    if (recipient.inAppEnabled) {
      await this.enqueueDelivery({
        farmId,
        alertId,
        recipientUserId: recipient.userId,
        channel: 'in_app',
        idempotencyKey: `alert:${alertId}:${stage}:${recipient.userId}:in_app`,
        messageText,
        payload: metadata,
      });
    }

    const canExternal =
      recipient.consentGranted &&
      !recipient.optedOutAt &&
      recipient.phoneVerified &&
      Boolean(recipient.phoneE164);

    if (canExternal && recipient.smsEnabled) {
      await this.enqueueDelivery({
        farmId,
        alertId,
        recipientUserId: recipient.userId,
        recipientPhone: recipient.phoneE164,
        channel: 'sms',
        idempotencyKey: `alert:${alertId}:${stage}:${recipient.userId}:sms`,
        messageText,
        payload: metadata,
      });
    }

    if (canExternal && recipient.whatsappEnabled) {
      await this.enqueueDelivery({
        farmId,
        alertId,
        recipientUserId: recipient.userId,
        recipientPhone: recipient.phoneE164,
        channel: 'whatsapp',
        idempotencyKey: `alert:${alertId}:${stage}:${recipient.userId}:whatsapp`,
        templateName: 'smartfarms_priority_alert_v1',
        messageText,
        payload: metadata,
      });
    }
  }

  private async getFarmRecipients(farmId: string): Promise<FarmMemberRecipient[]> {
    const rows = (await this.dataSource.query(
      `SELECT fm.user_id, u.full_name, fm.role,
              np.phone_e164, np.phone_verified, np.in_app_enabled,
              np.sms_enabled, np.whatsapp_enabled, np.min_priority,
              np.consent_granted, np.opted_out_at
       FROM farm_memberships fm
       JOIN users u ON u.id = fm.user_id
       LEFT JOIN notification_preferences np
         ON np.farm_id = fm.farm_id AND np.user_id = fm.user_id
       WHERE fm.farm_id = $1
         AND fm.is_active = true
         AND u.status = 'ACTIVE'
         AND fm.role IN ('FARM_MANAGER','FARM_OWNER')
       ORDER BY fm.created_at ASC`,
      [farmId],
    )) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      userId: asText(r.user_id),
      fullName: asText(r.full_name, 'Member'),
      role: asText(r.role),
      phoneE164: typeof r.phone_e164 === 'string' ? r.phone_e164 : null,
      phoneVerified: Boolean(r.phone_verified),
      inAppEnabled: r.in_app_enabled === null ? true : Boolean(r.in_app_enabled),
      smsEnabled: Boolean(r.sms_enabled),
      whatsappEnabled: Boolean(r.whatsapp_enabled),
      minPriority:
        typeof r.min_priority === 'string'
          ? (r.min_priority as AlertPriority)
          : 'Medium',
      consentGranted: Boolean(r.consent_granted),
      optedOutAt: asTextOrNull(r.opted_out_at),
    }));
  }

  private async hasProcessedSourceRef(
    farmId: string,
    sourceModule: string,
    sourceRef: string,
  ): Promise<boolean> {
    const rows = (await this.dataSource.query(
      `SELECT 1 FROM alert_events
       WHERE farm_id = $1 AND source_module = $2 AND source_ref = $3
       LIMIT 1`,
      [farmId, sourceModule, sourceRef],
    )) as Array<Record<string, unknown>>;
    return rows.length > 0;
  }

  private mapAlertRow(r: Record<string, unknown>) {
    return {
      id: asText(r.id),
      farmId: asText(r.farm_id),
      shedId: typeof r.shed_id === 'string' ? r.shed_id : null,
      shedName: typeof r.shed_name === 'string' ? r.shed_name : null,
      batchId: typeof r.batch_id === 'string' ? r.batch_id : null,
      category: asText(r.category),
      priority: asText(r.priority) as AlertPriority,
      title: asText(r.title),
      description: asText(r.description),
      recommendedAction: asText(r.recommended_action),
      status: asText(r.status) as AlertStatus,
      occurrenceCount: Number(r.occurrence_count ?? 1),
      firstOccurredAt: asText(r.first_occurred_at),
      lastOccurredAt: asText(r.last_occurred_at),
      assignedUserId:
        typeof r.assigned_user_id === 'string' ? r.assigned_user_id : null,
      assignedUserName:
        typeof r.assigned_user_name === 'string' ? r.assigned_user_name : null,
      escalationDueAt: asTextOrNull(r.escalation_due_at),
      escalatedAt: asTextOrNull(r.escalated_at),
      escalationCancelledAt: asTextOrNull(r.escalation_cancelled_at),
      acknowledgedAt: asTextOrNull(r.acknowledged_at),
      resolvedAt: asTextOrNull(r.resolved_at),
      sourceModule: asText(r.source_module),
      isSimulated: Boolean(r.is_simulated),
      createdAt: asText(r.created_at),
      updatedAt: asText(r.updated_at),
    };
  }

  private mapDeliveryRow(r: Record<string, unknown>) {
    return {
      id: asText(r.id),
      channel: asText(r.channel) as NotificationChannel,
      provider: asText(r.provider),
      status: asText(r.status),
      attemptCount: Number(r.attempt_count ?? 0),
      providerMessageId:
        typeof r.provider_message_id === 'string' ? r.provider_message_id : null,
      recipientPhoneMasked:
        typeof r.recipient_phone_masked === 'string'
          ? r.recipient_phone_masked
          : null,
      isMock: Boolean(r.is_mock),
      lastError: typeof r.last_error === 'string' ? r.last_error : null,
      createdAt: asText(r.created_at),
      sentAt: asTextOrNull(r.sent_at),
      deliveredAt: asTextOrNull(r.delivered_at),
      readAt: asTextOrNull(r.read_at),
    };
  }
}
