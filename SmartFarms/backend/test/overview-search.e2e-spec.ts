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
  ControllerDeviceEntity,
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

describe('Overview Aggregation, Filtering & Global Search (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;

  let farm1Id: string;
  let farm2Id: string;
  let otherFarmId: string;
  let shed1ActiveId: string;
  let shed1InactiveId: string;
  let shed2ActiveId: string;
  let otherShedId: string;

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
    const suffix = Date.now().toString(36);

    const owner = await dataSource.manager.save(UserEntity, {
      username: `ov_owner_${suffix}`,
      fullName: 'Overview Owner',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    const sharedManager = await dataSource.manager.save(UserEntity, {
      username: `ov_mgr_${suffix}`,
      fullName: 'Shared Manager',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    const otherOwner = await dataSource.manager.save(UserEntity, {
      username: `ov_other_${suffix}`,
      fullName: 'Other Owner',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });
    const admin = await dataSource.manager.save(UserEntity, {
      username: `ov_admin_${suffix}`,
      fullName: 'Platform Admin',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });

    const farm1 = await dataSource.manager.save(FarmEntity, {
      name: `Alpha Poultry ${suffix}`,
      code: `ALP_${suffix}`.toUpperCase(),
      isActive: true,
    });
    const farm2 = await dataSource.manager.save(FarmEntity, {
      name: `Beta Poultry ${suffix}`,
      code: `BET_${suffix}`.toUpperCase(),
      isActive: true,
    });
    const otherFarm = await dataSource.manager.save(FarmEntity, {
      name: `Secret Rival ${suffix}`,
      code: `SEC_${suffix}`.toUpperCase(),
      isActive: true,
    });
    farm1Id = farm1.id;
    farm2Id = farm2.id;
    otherFarmId = otherFarm.id;

    // Owner owns both farm1 and farm2; sharedManager manages BOTH farm1 and farm2
    // (verifying distinct user counting without double counting)
    await dataSource.manager.save(FarmMembershipEntity, [
      { farmId: farm1.id, userId: owner.id, role: FarmRole.FARM_OWNER, isActive: true },
      { farmId: farm2.id, userId: owner.id, role: FarmRole.FARM_OWNER, isActive: true },
      { farmId: farm1.id, userId: sharedManager.id, role: FarmRole.FARM_MANAGER, isActive: true },
      { farmId: farm2.id, userId: sharedManager.id, role: FarmRole.FARM_MANAGER, isActive: true },
      { farmId: otherFarm.id, userId: otherOwner.id, role: FarmRole.FARM_OWNER, isActive: true },
    ]);

    const s1a = await dataSource.manager.save(ShedEntity, {
      farmId: farm1.id,
      name: `Alpha Shed 1 ${suffix}`,
      isActive: true,
      capacity: 5000,
    });
    const s1b = await dataSource.manager.save(ShedEntity, {
      farmId: farm1.id,
      name: `Alpha Shed 2 Inactive ${suffix}`,
      isActive: false,
      capacity: 3000,
    });
    const s2a = await dataSource.manager.save(ShedEntity, {
      farmId: farm2.id,
      name: `Beta Shed 1 ${suffix}`,
      isActive: true,
      capacity: 4000,
    });
    const so = await dataSource.manager.save(ShedEntity, {
      farmId: otherFarm.id,
      name: `Secret Shed ${suffix}`,
      isActive: true,
      capacity: 6000,
    });
    shed1ActiveId = s1a.id;
    shed1InactiveId = s1b.id;
    shed2ActiveId = s2a.id;
    otherShedId = so.id;

    // Active batch in farm1 shed1
    await dataSource.query(
      `INSERT INTO flock_batches(farm_id, shed_id, code, breed, placement, expected, chicks, initial_weight, status)
       VALUES ($1, $2, $3, 'Cobb500', '2026-12-01', '2027-01-12', 4200, 42.0, 'Active')`,
      [farm1.id, s1a.id, `OV-B1-${suffix}`],
    );

    // Connected controller (seen 1 minute ago) + offline controller (never seen)
    const connectedCtrl = await dataSource.manager.save(ControllerDeviceEntity, {
      farmId: farm1.id,
      deviceIdentifier: `ov-ctrl-on-${suffix}`,
      name: `Online Controller ${suffix}`,
      secretHash: 'hash1',
      isActive: true,
      lastSeenAt: new Date(Date.now() - 60_000),
    });
    await dataSource.manager.save(ControllerDeviceEntity, {
      farmId: farm1.id,
      deviceIdentifier: `ov-ctrl-off-${suffix}`,
      name: `Offline Controller ${suffix}`,
      secretHash: 'hash2',
      isActive: true,
      lastSeenAt: null,
    });

    // Connected sensor node attached to shed1ActiveId
    await dataSource.query(
      `INSERT INTO sensor_nodes(identifier, name, farm_id, shed_id, controller_id, type, source, installed_at, interval_seconds, enabled, policy, last_communication_at)
       VALUES ($1, $2, $3, $4, $5, 'temperature', 'simulator', now() - interval '1 hour', 60, true, '{"silentIntervals":3,"clockSeconds":120}'::jsonb, now() - interval '20 seconds')`,
      [`ov-sn-on-${suffix}`, `Temp Sensor ${suffix}`, farm1.id, s1a.id, connectedCtrl.id],
    );

    // Store usernames on global for tests
    (global as Record<string, unknown>).__ovUsers = {
      owner: owner.username,
      manager: sharedManager.username,
      admin: admin.username,
      suffix,
    };
  });

  afterAll(async () => {
    if (app) await app.close();
    process.env.DB_NAME = prevDbName;
  });

  it('supports all 4 Farm/Shed filter scenarios with accurate distinct counts and connected device rules', async () => {
    const { owner } = (global as Record<string, unknown>).__ovUsers as {
      owner: string;
    };
    const headers = await loginHeaders(owner);

    // Scenario 1: All Farms + All Sheds
    const s1 = await request(app.getHttpServer())
      .get('/api/v1/overview/summary')
      .set(headers)
      .expect(200);
    expect(s1.body.scope.isAllFarms).toBe(true);
    expect(s1.body.scope.isAllSheds).toBe(true);
    expect(s1.body.kpis.totalFarms).toBe(2);
    expect(s1.body.kpis.totalSheds).toBe(3);
    expect(s1.body.kpis.activeSheds).toBe(2);
    expect(s1.body.kpis.activeBatches).toBe(1);
    // Owner + Shared Manager across 2 farms = 2 distinct users (NOT 4!)
    expect(s1.body.kpis.teamMembers).toBe(2);
    // 1 connected controller + 1 connected sensor = 2 connected (out of 3 registered; offline controller excluded!)
    expect(s1.body.kpis.connectedControllers).toBe(1);
    expect(s1.body.kpis.totalControllers).toBe(2);
    expect(s1.body.kpis.connectedSensors).toBe(1);
    expect(s1.body.kpis.connectedDevices).toBe(2);
    expect(s1.body.kpis.totalDevices).toBe(3);

    // Scenario 2: Selected Farm (farm1) + All Sheds
    const s2 = await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?farmId=${farm1Id}`)
      .set(headers)
      .expect(200);
    expect(s2.body.kpis.totalFarms).toBe(1);
    expect(s2.body.kpis.totalSheds).toBe(2);
    expect(s2.body.kpis.activeSheds).toBe(1);
    expect(s2.body.kpis.activeBatches).toBe(1);

    // Scenario 3: Selected Farm (farm1) + Selected Shed (shed1InactiveId)
    const s3 = await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?farmId=${farm1Id}&shedId=${shed1InactiveId}`)
      .set(headers)
      .expect(200);
    expect(s3.body.kpis.totalFarms).toBe(1);
    expect(s3.body.kpis.totalSheds).toBe(1);
    expect(s3.body.kpis.activeSheds).toBe(0);
    expect(s3.body.kpis.activeBatches).toBe(0);
    expect(s3.body.kpis.connectedDevices).toBe(0);

    // Scenario 4: All Farms + Selected Shed (shed2ActiveId from farm2)
    const s4 = await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?shedId=${shed2ActiveId}`)
      .set(headers)
      .expect(200);
    expect(s4.body.scope.isAllFarms).toBe(true);
    expect(s4.body.scope.resolvedFarmId).toBe(farm2Id);
    expect(s4.body.kpis.totalFarms).toBe(1);
    expect(s4.body.kpis.totalSheds).toBe(1);
    expect(s4.body.kpis.activeSheds).toBe(1);
    expect(s4.body.kpis.activeBatches).toBe(0);
  });

  it('enforces RBAC and blocks cross-farm, mismatched shed, and Super Admin operational access', async () => {
    const { owner, manager, admin, suffix } = (
      global as Record<string, unknown>
    ).__ovUsers as {
      owner: string;
      manager: string;
      admin: string;
      suffix: string;
    };
    const ownerHeaders = await loginHeaders(owner);
    const mgrHeaders = await loginHeaders(manager);
    const adminHeaders = await loginHeaders(admin);

    // Unauthorized farm -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?farmId=${otherFarmId}`)
      .set(ownerHeaders)
      .expect(404);

    // Unauthorized shed -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?shedId=${otherShedId}`)
      .set(ownerHeaders)
      .expect(404);

    // Mismatched farm + shed -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?farmId=${farm1Id}&shedId=${shed2ActiveId}`)
      .set(ownerHeaders)
      .expect(404);

    // Super Admin cannot access private farm operational overview -> 403
    await request(app.getHttpServer())
      .get('/api/v1/overview/summary')
      .set(adminHeaders)
      .expect(403);

    // Manager can access overview, but controller counts are excluded (Owner-only)
    const mgrRes = await request(app.getHttpServer())
      .get(`/api/v1/overview/summary?farmId=${farm1Id}`)
      .set(mgrHeaders)
      .expect(200);
    expect(mgrRes.body.kpis.totalControllers).toBe(0);
    expect(mgrRes.body.kpis.connectedSensors).toBe(1);

    // Global search for Owner returns authorized records and excludes Secret Rival
    const ownerSearch = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${suffix}`)
      .set(ownerHeaders)
      .expect(200);
    const titles = ownerSearch.body.results.map(
      (r: { title: string }) => r.title,
    );
    expect(titles.some((t: string) => t.includes('Alpha Poultry'))).toBe(true);
    expect(titles.some((t: string) => t.includes('Secret Rival'))).toBe(false);
    expect(titles.some((t: string) => t.includes('Secret Shed'))).toBe(false);

    // Global search for Super Admin returns ONLY farms/owners (no sheds/batches/devices/alerts)
    const adminSearch = await request(app.getHttpServer())
      .get(`/api/v1/search?q=${suffix}`)
      .set(adminHeaders)
      .expect(200);
    const categories = new Set(
      adminSearch.body.results.map((r: { category: string }) => r.category),
    );
    expect(categories.has('shed')).toBe(false);
    expect(categories.has('batch')).toBe(false);
    expect(categories.has('device')).toBe(false);
    expect(categories.has('alert')).toBe(false);
    expect(categories.has('farm')).toBe(true);
  });
});
