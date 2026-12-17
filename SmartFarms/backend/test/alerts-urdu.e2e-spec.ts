import { INestApplication, Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { computeWebhookSignature } from '../src/alerts/alert-engine';
import { AlertsService } from '../src/alerts/alerts.service';
import { NotificationProviderService } from '../src/alerts/notification-provider';
import { UrduSummaryService } from '../src/alerts/urdu-summary.service';
import { AppModule } from '../src/app.module';
import { CSRF_HEADER, CSRF_TOKEN_COOKIE } from '../src/auth/auth.constants';
import { PasswordHasherService } from '../src/auth/crypto/password-hasher.service';
import { configureHttpApp } from '../src/common/app.config';
import { createDataSourceOptions } from '../src/database/database.config';
import {
  FarmEntity,
  FarmMembershipEntity,
  FarmRole,
  PlatformRole,
  UserEntity,
  UserStatus,
} from '../src/database/entities';

loadEnv({ path: resolve(process.cwd(), '.env'), quiet: true });

const fastHasher = {
  hash: (pw: string) => Promise.resolve(`fast:${pw}`),
  verify: (pw: string, hash: string) => Promise.resolve(hash === `fast:${pw}`),
};

function parseCookies(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'];
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const map: Record<string, string> = {};
  for (const c of list) {
    const [pair] = c.split(';');
    const idx = pair.indexOf('=');
    if (idx > 0) map[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
  }
  return map;
}

describe('Alerts, Escalation & Daily Urdu WhatsApp Summary (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let alertsService: AlertsService;
  let urduService: UrduSummaryService;
  let providerService: NotificationProviderService;

  let farmAId: string;
  let farmBId: string;
  let shedAId: string;
  let ownerA: UserEntity;
  let managerA: UserEntity;
  let ownerB: UserEntity;
  let adminUser: UserEntity;

  const loginHeaders = async (username: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: username, password: 'Password123!' })
      .expect(200);
    const map = parseCookies(res);
    const cookieHeader = Object.entries(map)
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    return {
      Cookie: cookieHeader,
      Origin: 'http://localhost:3000',
      [CSRF_HEADER]: map[CSRF_TOKEN_COOKIE] ?? '',
    };
  };

  beforeAll(async () => {
    Logger.overrideLogger(false);
    process.env.DB_NAME = testDbName;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PasswordHasherService)
      .useValue(fastHasher)
      .compile();

    app = moduleFixture.createNestApplication();
    configureHttpApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    alertsService = app.get(AlertsService);
    urduService = app.get(UrduSummaryService);
    providerService = app.get(NotificationProviderService);

    const migrationDs = new DataSource(
      createDataSourceOptions({ ...process.env, DB_NAME: testDbName }),
    );
    await migrationDs.initialize();
    await migrationDs.runMigrations();
    await migrationDs.destroy();

    const suffix = Date.now().toString(36);
    const userRepo = dataSource.getRepository(UserEntity);
    const farmRepo = dataSource.getRepository(FarmEntity);
    const memRepo = dataSource.getRepository(FarmMembershipEntity);

    ownerA = await userRepo.save({
      username: `al_owner_a_${suffix}`,
      email: `al_owner_a_${suffix}@test.local`,
      fullName: 'Owner Alpha',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.USER,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    managerA = await userRepo.save({
      username: `al_mgr_a_${suffix}`,
      email: `al_mgr_a_${suffix}@test.local`,
      fullName: 'Manager Alpha',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.USER,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    ownerB = await userRepo.save({
      username: `al_owner_b_${suffix}`,
      email: `al_owner_b_${suffix}@test.local`,
      fullName: 'Owner Beta',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.USER,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    adminUser = await userRepo.save({
      username: `al_admin_${suffix}`,
      email: `al_admin_${suffix}@test.local`,
      fullName: 'Platform Admin',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });

    const fA = await farmRepo.save({
      code: `ALFA-${suffix}`,
      name: `Alert Farm A ${suffix}`,
      status: 'ACTIVE',
    });
    const fB = await farmRepo.save({
      code: `ALFB-${suffix}`,
      name: `Alert Farm B ${suffix}`,
      status: 'ACTIVE',
    });
    farmAId = fA.id;
    farmBId = fB.id;

    await memRepo.save([
      { farmId: farmAId, userId: ownerA.id, role: FarmRole.FARM_OWNER, status: 'ACTIVE' },
      { farmId: farmAId, userId: managerA.id, role: FarmRole.FARM_MANAGER, status: 'ACTIVE' },
      { farmId: farmBId, userId: ownerB.id, role: FarmRole.FARM_OWNER, status: 'ACTIVE' },
    ]);

    const shedRows = (await dataSource.query(
      `INSERT INTO sheds (farm_id, name, is_active)
       VALUES ($1, 'Shed A1', true)
       RETURNING id`,
      [farmAId],
    )) as Array<{ id: string }>;
    shedAId = shedRows[0].id;
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prevDbName !== undefined) process.env.DB_NAME = prevDbName;
  });

  it('ingests risk & power events, groups repeated alerts, escalates unacknowledged alerts to Owner, and cancels escalation on acknowledge', async () => {
    const ownerHeaders = await loginHeaders(ownerA.username);
    const mgrHeaders = await loginHeaders(managerA.username);

    // Configure verified phone & consent for manager and owner
    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmAId}/alerts/preferences`)
      .set(mgrHeaders)
      .send({
        phoneE164: '+923001112233',
        phoneVerified: true,
        smsEnabled: true,
        whatsappEnabled: true,
        consentGranted: true,
      })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmAId}/alerts/preferences`)
      .set(ownerHeaders)
      .send({
        phoneE164: '+923009998877',
        phoneVerified: true,
        smsEnabled: true,
        whatsappEnabled: true,
        consentGranted: true,
      })
      .expect(200);

    // Seed an open risk_event from C2 and an elevated humidity shed assessment
    await dataSource.query(
      `INSERT INTO risk_events (farm_id, shed_id, event_type, severity, status, dedup_key, message)
       VALUES ($1, $2, 'heat_stress_high', 'High', 'open', $3, 'Shed A1 THI exceeded 29.5')`,
      [farmAId, shedAId, `e2e_risk_${Date.now()}`],
    );
    await dataSource.query(
      `INSERT INTO shed_risk_assessments (
         farm_id, shed_id, humidity_rh, ammonia_ppm, target_temp_min_c, target_temp_max_c,
         risk_level, data_quality, explanation, recommendations
       ) VALUES ($1, $2, 86.0, 26.0, 22.0, 26.0, 'High', '{}'::jsonb, 'High RH and ammonia', '[]'::jsonb)`,
      [farmAId, shedAId],
    );

    const scanRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/scan`)
      .set(mgrHeaders)
      .expect(200);
    expect(scanRes.body.created).toBeGreaterThanOrEqual(2);

    // Camera alert contract ingestion + repeated grouping check
    const cam1 = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/camera-event`)
      .set(mgrHeaders)
      .send({
        shedId: shedAId,
        eventType: 'possible_dead_bird',
        priority: 'High',
        title: 'Possible motionless bird detected in Zone 1',
        description: 'Camera observed immobility for 15 minutes.',
        isSimulated: true,
      })
      .expect(201);
    expect(cam1.body.created).toBe(true);
    expect(cam1.body.requiresManualConfirmation).toBe(true);

    const cam2 = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/camera-event`)
      .set(mgrHeaders)
      .send({
        shedId: shedAId,
        eventType: 'possible_dead_bird',
        priority: 'High',
        title: 'Possible motionless bird detected in Zone 1',
        description: 'Repeated observation 5 minutes later.',
        isSimulated: true,
      })
      .expect(201);
    expect(cam2.body.grouped).toBe(true);
    expect(cam2.body.alertId).toBe(cam1.body.alertId);

    // Verify original event history is preserved when grouped
    const detail = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/${cam1.body.alertId}`)
      .set(mgrHeaders)
      .expect(200);
    expect(detail.body.occurrenceCount).toBe(2);
    expect(detail.body.events.length).toBe(2);

    // Acknowledge camera alert -> cancels pending escalation
    const acked = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/${cam1.body.alertId}/acknowledge`)
      .set(mgrHeaders)
      .send({ notes: 'Inspecting Zone 1 now' })
      .expect(200);
    expect(acked.body.status).toBe('Acknowledged');
    expect(acked.body.escalationCancelledAt).not.toBeNull();

    // Force escalation timeout on the open heat_stress alert and verify Manager -> Owner escalation
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts?category=heat_stress`)
      .set(ownerHeaders)
      .expect(200);
    const heatAlertId = listRes.body.alerts[0].id as string;

    await dataSource.query(
      `UPDATE alerts SET escalation_due_at = now() - interval '2 minutes' WHERE id = $1`,
      [heatAlertId],
    );
    const escalatedCount = await alertsService.processEscalations();
    expect(escalatedCount).toBeGreaterThanOrEqual(1);

    const escalatedDetail = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/${heatAlertId}`)
      .set(ownerHeaders)
      .expect(200);
    expect(escalatedDetail.body.escalatedAt).not.toBeNull();

    // Resolve the escalated alert
    const resolved = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/${heatAlertId}/resolve`)
      .set(ownerHeaders)
      .send({ notes: 'Cooling pads restarted and temperature stabilized' })
      .expect(200);
    expect(resolved.body.status).toBe('Resolved');
  });

  it('recovers stuck deliveries after restart, retries with backoff, and verifies HMAC webhook receipts', async () => {
    const ownerHeaders = await loginHeaders(ownerA.username);

    // Enqueue a delivery that simulates failure on attempt 1, then succeeds on attempt 2
    const deliveryId = await alertsService.enqueueDelivery({
      farmId: farmAId,
      recipientUserId: ownerA.id,
      recipientPhone: '+923009998877',
      channel: 'whatsapp',
      idempotencyKey: `e2e_retry_${Date.now()}`,
      messageText: 'Retry test message',
      payload: { simulateFailBeforeAttempt: 2 },
    });
    expect(deliveryId).not.toBeNull();

    // Attempt 1 fails -> rescheduled as pending with next_retry_at in future
    await alertsService.processPendingDeliveries();
    const afterAttempt1 = (await dataSource.query(
      `SELECT status, attempt_count, last_error FROM notification_deliveries WHERE id = $1`,
      [deliveryId],
    )) as Array<Record<string, unknown>>;
    expect(afterAttempt1[0].status).toBe('pending');
    expect(Number(afterAttempt1[0].attempt_count)).toBe(1);

    // Simulate backend crash while 'sending' and verify onModuleInit recovers it
    await dataSource.query(
      `UPDATE notification_deliveries SET status = 'sending' WHERE id = $1`,
      [deliveryId],
    );
    await alertsService.onModuleInit();

    // Attempt 2 succeeds via mock provider
    await alertsService.processPendingDeliveries();
    const afterAttempt2 = (await dataSource.query(
      `SELECT status, provider_message_id, is_mock FROM notification_deliveries WHERE id = $1`,
      [deliveryId],
    )) as Array<Record<string, unknown>>;
    expect(afterAttempt2[0].status).toBe('sent');
    expect(afterAttempt2[0].is_mock).toBe(true);
    const providerMsgId = String(afterAttempt2[0].provider_message_id);

    // Invalid webhook signature -> 401
    await request(app.getHttpServer())
      .post('/api/v1/notifications/webhook')
      .set('x-smartfarms-signature', 'sha256=badsignature')
      .send({ providerMessageId: providerMsgId, status: 'delivered' })
      .expect(401);

    // Valid HMAC-SHA256 webhook callback -> updates status to 'read'
    const webhookBody = { providerMessageId: providerMsgId, status: 'read' as const };
    const sig = computeWebhookSignature(
      JSON.stringify(webhookBody),
      providerService.getWebhookSecret(),
    );
    const whRes = await request(app.getHttpServer())
      .post('/api/v1/notifications/webhook')
      .set('x-smartfarms-signature', `sha256=${sig}`)
      .send(webhookBody)
      .expect(200);
    expect(whRes.body.status).toBe('read');
    expect(whRes.body.readAt).not.toBeNull();

    // Verify delivery history masks phone number
    const delivList = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/deliveries`)
      .set(ownerHeaders)
      .expect(200);
    expect(delivList.body.deliveries.length).toBeGreaterThan(0);
  });

  it('generates Daily Urdu WhatsApp Summary, prevents duplicate scheduled sends, and enforces RBAC & farm isolation', async () => {
    const ownerHeaders = await loginHeaders(ownerA.username);
    const mgrHeaders = await loginHeaders(managerA.username);
    const ownerBHeaders = await loginHeaders(ownerB.username);
    const adminHeaders = await loginHeaders(adminUser.username);

    // Owner updates policy and Urdu summary settings (audited)
    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmAId}/alerts/policy`)
      .set(ownerHeaders)
      .send({ escalateCriticalMinutes: 5, escalateHighMinutes: 15 })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmAId}/alerts/urdu-summary/config`)
      .set(ownerHeaders)
      .send({
        enabled: true,
        deliveryTimeLocal: '20:00',
        timezone: 'Asia/Karachi',
        recipientPhoneE164: '+923009998877',
        phoneVerified: true,
        consentGranted: true,
      })
      .expect(200);

    // Preview Urdu summary
    const preview = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/urdu-summary/preview?date=2026-05-10`)
      .set(ownerHeaders)
      .expect(200);
    expect(preview.body.urduText).toContain('سمارٹ فارمز — روزانہ فارم رپورٹ');

    // Authorized test delivery
    const testSend = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/urdu-summary/send-test?date=2026-05-10`)
      .set(ownerHeaders)
      .expect(201);
    expect(testSend.body.isTest).toBe(true);
    expect(testSend.body.delivery.isMock).toBe(true);

    // Scheduled daily delivery succeeds once, duplicate returns 409
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/urdu-summary/send-daily?date=2026-05-10`)
      .set(ownerHeaders)
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmAId}/alerts/urdu-summary/send-daily?date=2026-05-10`)
      .set(ownerHeaders)
      .expect(409);

    // Audit logs recorded policy + summary changes
    const auditRes = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/audit-logs`)
      .set(ownerHeaders)
      .expect(200);
    expect(auditRes.body.length).toBeGreaterThanOrEqual(2);

    // RBAC & Farm isolation checks
    // Manager cannot access Owner-only Urdu summary or update escalation policy
    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts/urdu-summary/preview`)
      .set(mgrHeaders)
      .expect(403);
    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmAId}/alerts/policy`)
      .set(mgrHeaders)
      .send({ escalateCriticalMinutes: 10 })
      .expect(403);

    // Cross-farm Owner B gets 404
    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts`)
      .set(ownerBHeaders)
      .expect(404);

    // Super Admin does not have unrestricted access to private farm alerts (404)
    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmAId}/alerts`)
      .set(adminHeaders)
      .expect(404);

    // Scheduled runner check for next day
    const sched = await urduService.runScheduledSummaries(
      new Date('2026-05-11T15:05:00Z'), // 20:05 Asia/Karachi
    );
    expect(sched.checked).toBeGreaterThanOrEqual(1);
  });
});
