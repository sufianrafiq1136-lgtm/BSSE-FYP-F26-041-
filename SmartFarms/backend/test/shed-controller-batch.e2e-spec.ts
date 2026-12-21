import { INestApplication, Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { CSRF_HEADER, CSRF_TOKEN_COOKIE } from '../src/auth/auth.constants';
import { PasswordHasherService } from '../src/auth/crypto/password-hasher.service';
import { configureHttpApp } from '../src/common/app.config';
import {
  FarmEntity,
  FarmMembershipEntity,
  FarmRole,
  PlatformRole,
  ShedEntity,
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

describe('Shed, Controller, Connected Devices & Shed-First Batch Summary (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let ownerHeaders: Record<string, string>;
  let managerHeaders: Record<string, string>;
  let farmId: string;
  let shed1Id: string;
  let shed2Id: string;
  let otherShedId: string;
  const suffix = Date.now().toString(36);

  const loginHeaders = async (username: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: username, password: 'Password123!' })
      .expect(200);
    const map = parseCookies(res);
    return {
      Cookie: Object.entries(map)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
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

    const owner = await dataSource.manager.save(UserEntity, {
      username: `scb_owner_${suffix}`,
      fullName: 'Gujjar Owner',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    const manager = await dataSource.manager.save(UserEntity, {
      username: `scb_mgr_${suffix}`,
      fullName: 'Gujjar Manager',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });

    const farm = await dataSource.manager.save(FarmEntity, {
      name: `Gujjar Farm ${suffix}`,
      code: `GUJ_${suffix}`.toUpperCase(),
      isActive: true,
    });
    const otherFarm = await dataSource.manager.save(FarmEntity, {
      name: `Rival Farm ${suffix}`,
      code: `RIV_${suffix}`.toUpperCase(),
      isActive: true,
    });
    farmId = farm.id;

    await dataSource.manager.save(FarmMembershipEntity, [
      { farmId: farm.id, userId: owner.id, role: FarmRole.FARM_OWNER, isActive: true },
      { farmId: farm.id, userId: manager.id, role: FarmRole.FARM_MANAGER, isActive: true },
    ]);

    const s1 = await dataSource.manager.save(ShedEntity, {
      farmId: farm.id,
      name: 'Shed 01',
      isActive: true,
      capacity: 1000,
    });
    const s2 = await dataSource.manager.save(ShedEntity, {
      farmId: farm.id,
      name: 'Shed 02',
      isActive: true,
      capacity: 1000,
    });
    const otherShed = await dataSource.manager.save(ShedEntity, {
      farmId: otherFarm.id,
      name: 'Rival Shed',
      isActive: true,
      capacity: 1000,
    });
    shed1Id = s1.id;
    shed2Id = s2.id;
    otherShedId = otherShed.id;

    // Seed exact Section 8 verification scenario:
    // Shed 01: 1 active batch (500 chicks, 50k chick cost + 30k other = 80k) + 1 completed batch
    // Shed 02: 1 active batch (500 chicks, 50k chick cost + 40k other = 90k) + 1 completed batch
    const [b1Act] = await dataSource.query(
      `INSERT INTO flock_batches(farm_id, shed_id, code, breed, placement, expected, chicks, initial_weight, status)
       VALUES ($1, $2, $3, 'Cobb500', '2026-12-01', '2027-01-12', 500, 42, 'Active') RETURNING id`,
      [farm.id, s1.id, `S1-ACT-${suffix}`],
    );
    await dataSource.query(
      `INSERT INTO flock_batches(farm_id, shed_id, code, breed, placement, expected, ended, chicks, initial_weight, status)
       VALUES ($1, $2, $3, 'Cobb500', '2026-10-01', '2026-11-12', '2026-11-10', 500, 42, 'Completed')`,
      [farm.id, s1.id, `S1-OLD-${suffix}`],
    );

    const [b2Act] = await dataSource.query(
      `INSERT INTO flock_batches(farm_id, shed_id, code, breed, placement, expected, chicks, initial_weight, status)
       VALUES ($1, $2, $3, 'Cobb500', '2026-12-02', '2027-01-13', 500, 42, 'Active') RETURNING id`,
      [farm.id, s2.id, `S2-ACT-${suffix}`],
    );
    await dataSource.query(
      `INSERT INTO flock_batches(farm_id, shed_id, code, breed, placement, expected, ended, chicks, initial_weight, status)
       VALUES ($1, $2, $3, 'Cobb500', '2026-10-02', '2026-11-13', '2026-11-11', 500, 42, 'Completed')`,
      [farm.id, s2.id, `S2-OLD-${suffix}`],
    );

    // Expenses for active batches
    await dataSource.query(
      `INSERT INTO batch_finance_entries(farm_id, batch_id, kind, day, amount, category, notes, recorded_by)
       VALUES
         ($1, $2, 'expense', '2026-12-01', 50000, 'Chicks', 'Shed 01 chicks', $4),
         ($1, $2, 'expense', '2026-12-05', 30000, 'Feed', 'Shed 01 feed', $4),
         ($1, $3, 'expense', '2026-12-02', 50000, 'Chicks', 'Shed 02 chicks', $4),
         ($1, $3, 'expense', '2026-12-06', 40000, 'Feed', 'Shed 02 feed', $4)`,
      [farm.id, b1Act.id, b2Act.id, owner.id],
    );

    ownerHeaders = await loginHeaders(owner.username);
    managerHeaders = await loginHeaders(manager.username);
  });

  afterAll(async () => {
    if (app) await app.close();
    process.env.DB_NAME = prevDbName;
  });

  it('computes exact shed-first batch & financial summary with zero double-counting and enforces manager financial RBAC', async () => {
    // Owner sees full financial summary matching Section 8
    const ownerRes = await request(app.getHttpServer())
      .get(`/api/v1/overview/batches-summary?farmId=${farmId}`)
      .set(ownerHeaders)
      .expect(200);

    expect(ownerRes.body.canViewFinancials).toBe(true);
    expect(ownerRes.body.summary).toEqual({
      totalSheds: 2,
      activeBatches: 2,
      completedBatches: 2,
      totalHistoricalBatches: 4,
      totalCurrentChicks: 1000,
      totalChickPurchaseCostPkr: 100000,
      totalAdditionalExpensesPkr: 70000,
      totalInvestmentPkr: 170000,
    });

    const shed1 = ownerRes.body.sheds.find(
      (s: { shedId: string }) => s.shedId === shed1Id,
    );
    const shed2 = ownerRes.body.sheds.find(
      (s: { shedId: string }) => s.shedId === shed2Id,
    );
    expect(shed1.currentChicks).toBe(500);
    expect(shed1.chickPurchaseCostPkr).toBe(50000);
    expect(shed1.additionalExpensesPkr).toBe(30000);
    expect(shed1.totalInvestmentPkr).toBe(80000);
    expect(shed1.currentBatchCount).toBe(1);
    expect(shed1.recentBatchCount).toBe(1);

    expect(shed2.currentChicks).toBe(500);
    expect(shed2.chickPurchaseCostPkr).toBe(50000);
    expect(shed2.additionalExpensesPkr).toBe(40000);
    expect(shed2.totalInvestmentPkr).toBe(90000);

    // Manager sees operational batch/chick counts but NEVER owner-only financial values
    const mgrRes = await request(app.getHttpServer())
      .get(`/api/v1/overview/batches-summary?farmId=${farmId}`)
      .set(managerHeaders)
      .expect(200);

    expect(mgrRes.body.canViewFinancials).toBe(false);
    expect(mgrRes.body.summary.totalCurrentChicks).toBe(1000);
    expect(mgrRes.body.summary.totalInvestmentPkr).toBeNull();
    expect(mgrRes.body.summary.totalChickPurchaseCostPkr).toBeNull();
  });

  it('links controllers to sheds, auto-generates display name, prevents duplicate shed controllers, and manages connected devices', async () => {
    // Initially Shed 01 has no controller (no fake controller generated)
    const beforeShed = await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${shed1Id}`)
      .set(ownerHeaders)
      .expect(200);
    expect(beforeShed.body.controller).toBeNull();
    expect(beforeShed.body.currentBatches.length).toBe(1);
    expect(beforeShed.body.recentBatches.length).toBe(1);

    // Register controller by shedId -> auto-generates "Shed 01 Controller"
    const regRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({ shedId: shed1Id })
      .expect(201);
    expect(regRes.body.name).toBe('Shed 01 Controller');
    expect(regRes.body.shedId).toBe(shed1Id);
    const controllerId = regRes.body.id as string;

    // Duplicate controller for Shed 01 rejected (409 Conflict)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({ shedId: shed1Id })
      .expect(409);

    // Attach connected equipment devices (fan + light + heater)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${controllerId}/equipment`)
      .set(ownerHeaders)
      .send({ name: 'Exhaust Fan 1', deviceType: 'ventilation_fan', controlMode: 'automatic' })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${controllerId}/equipment`)
      .set(ownerHeaders)
      .send({ name: 'Main Shed Lights', deviceType: 'light', controlMode: 'manual' })
      .expect(201);

    // Controller details shows both connected devices
    const ctrlDetails = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/devices/${controllerId}/details`)
      .set(ownerHeaders)
      .expect(200);
    expect(ctrlDetails.body.controller.shedName).toBe('Shed 01');
    expect(ctrlDetails.body.equipmentDevices.length).toBe(2);

    // Shed 01 details now shows its assigned controller & connected devices, while Shed 02 remains independent!
    const afterShed1 = await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${shed1Id}`)
      .set(ownerHeaders)
      .expect(200);
    expect(afterShed1.body.controller.name).toBe('Shed 01 Controller');
    expect(afterShed1.body.equipmentDevices.length).toBe(2);

    const shed2Details = await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${shed2Id}`)
      .set(ownerHeaders)
      .expect(200);
    expect(shed2Details.body.controller).toBeNull();

    // Cross-farm shed access rejected (404)
    await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${otherShedId}`)
      .set(ownerHeaders)
      .expect(404);
  });
});
