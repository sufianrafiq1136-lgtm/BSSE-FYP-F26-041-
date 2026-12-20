import {
  Controller,
  Get,
  INestApplication,
  Logger,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { AuthModule } from './../src/auth/auth.module';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER,
  CSRF_TOKEN_COOKIE,
  DEVICE_ID_HEADER,
  DEVICE_KEY_HEADER,
  REFRESH_TOKEN_COOKIE,
} from './../src/auth/auth.constants';
import { PasswordHasherService } from './../src/auth/crypto/password-hasher.service';
import {
  PlatformAdminOnly,
  RequirePermissions,
  RequireTestbed,
} from './../src/auth/decorators/auth.decorators';
import { CsrfGuard } from './../src/auth/guards/csrf.guard';
import { FarmScopeGuard } from './../src/auth/guards/farm-scope.guard';
import { RbacGuard } from './../src/auth/guards/rbac.guard';
import { Permission } from './../src/auth/rbac/permissions';
import { configureHttpApp } from './../src/common/app.config';
import { createDataSourceOptions } from './../src/database/database.config';
import {
  ControllerDeviceType,
  FarmEntity,
  FarmMembershipEntity,
  FarmRole,
  PlatformRole,
  UserEntity,
  UserStatus,
} from './../src/database/entities';

loadEnv({ path: resolve(process.cwd(), '.env'), quiet: true });

@Controller('__rbac-probe')
class TestRbacProbeController {
  @PlatformAdminOnly()
  @UseGuards(RbacGuard)
  @Get('platform')
  platformEndpoint() {
    return { scope: 'platform' };
  }

  @UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
  @RequirePermissions(Permission.LIGHTING_CONTROL)
  @Post('farms/:farmId/lighting')
  toggleLighting() {
    return { lighting: 'toggled' };
  }

  @UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
  @RequirePermissions(Permission.ENVIRONMENT_SETTINGS_MANAGE)
  @Post('farms/:farmId/environment-settings')
  updateEnvironmentSettings() {
    return { settings: 'updated' };
  }

  @UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
  @RequirePermissions(Permission.ENVIRONMENT_CLOSED_LOOP_CONTROL)
  @RequireTestbed()
  @Post('farms/:farmId/closed-loop')
  triggerClosedLoop() {
    return { closedLoop: 'active' };
  }

  @UseGuards(FarmScopeGuard, RbacGuard)
  @RequirePermissions(Permission.FARM_FINANCIALS_READ)
  @Get('farms/:farmId/financials')
  getFinancials() {
    return { report: 'owner-only' };
  }
}

interface ParsedCookies {
  header: string;
  map: Record<string, string>;
  rawSetCookie: string[];
}

function parseSetCookies(res: request.Response): ParsedCookies {
  const raw = res.headers['set-cookie'];
  const rawSetCookie = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? [raw]
      : [];
  const map: Record<string, string> = {};
  for (const cookie of rawSetCookie) {
    const firstPart = cookie.split(';')[0];
    const eqIndex = firstPart.indexOf('=');
    if (eqIndex > 0) {
      map[firstPart.slice(0, eqIndex).trim()] = firstPart
        .slice(eqIndex + 1)
        .trim();
    }
  }
  const header = Object.entries(map)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
  return { header, map, rawSetCookie };
}

describe('Authentication, Controller Auth & RBAC (e2e against SmartFarms_test_db)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let jwtService: JwtService;
  let configService: ConfigService;
  const fastHasher = new PasswordHasherService({ N: 1024 });

  let farmA: FarmEntity;
  let farmB: FarmEntity;
  let testbedFarm: FarmEntity;

  let superAdminUser: UserEntity;
  let ownerAUser: UserEntity;
  let managerAUser: UserEntity;
  let workerAUser: UserEntity;
  let ownerBUser: UserEntity;
  let suspendedUser: UserEntity;
  let tempPasswordUser: UserEntity;

  const devDbName = process.env.DB_NAME ?? 'SmartFarms_db';
  const testDbName = process.env.TEST_DB_NAME ?? 'SmartFarms_test_db';

  beforeAll(async () => {
    if (testDbName === devDbName) {
      throw new Error(
        'Refusing to execute integration tests against the development database.',
      );
    }

    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const migrationDataSource = new DataSource(
      createDataSourceOptions({
        ...process.env,
        DB_NAME: testDbName,
      }),
    );
    await migrationDataSource.initialize();
    await migrationDataSource.runMigrations();
    await migrationDataSource.destroy();

    const originalDbName = process.env.DB_NAME;
    const originalThrottleLimit = process.env.AUTH_THROTTLE_LIMIT;
    process.env.DB_NAME = testDbName;
    process.env.AUTH_THROTTLE_LIMIT = '100';

    try {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule, AuthModule],
        controllers: [TestRbacProbeController],
      })
        .overrideProvider(PasswordHasherService)
        .useValue(fastHasher)
        .compile();

      app = moduleFixture.createNestApplication();
      configureHttpApp(app);
      await app.init();

      dataSource = app.get(DataSource);
      if (dataSource.options.database !== testDbName) {
        throw new Error(
          `Expected test DataSource to target "${testDbName}", got "${String(dataSource.options.database)}"`,
        );
      }
      jwtService = app.get(JwtService);
      configService = app.get(ConfigService);
    } finally {
      if (originalDbName !== undefined) {
        process.env.DB_NAME = originalDbName;
      }
      if (originalThrottleLimit !== undefined) {
        process.env.AUTH_THROTTLE_LIMIT = originalThrottleLimit;
      } else {
        delete process.env.AUTH_THROTTLE_LIMIT;
      }
    }
  });

  beforeEach(async () => {
    await dataSource.query(
      'TRUNCATE TABLE "auth_sessions", "controller_devices", "farm_memberships", "farms", "users" CASCADE',
    );

    const userRepo = dataSource.getRepository(UserEntity);
    const farmRepo = dataSource.getRepository(FarmEntity);
    const membershipRepo = dataSource.getRepository(FarmMembershipEntity);

    const passwordHash = await fastHasher.hash('ValidPassword123!');

    farmA = await farmRepo.save(
      farmRepo.create({
        name: 'Alpha Production Farm',
        code: 'FARM-ALPHA',
        isExperimentalTestbed: false,
        isActive: true,
      }),
    );

    farmB = await farmRepo.save(
      farmRepo.create({
        name: 'Beta Production Farm',
        code: 'FARM-BETA',
        isExperimentalTestbed: false,
        isActive: true,
        maxOwners: 2,
      }),
    );

    testbedFarm = await farmRepo.save(
      farmRepo.create({
        name: 'Experimental Bench Testbed',
        code: 'FARM-TESTBED',
        isExperimentalTestbed: true,
        isActive: true,
      }),
    );

    superAdminUser = await userRepo.save(
      userRepo.create({
        email: 'admin@smartfarms.test',
        username: 'superadmin',
        fullName: 'Platform Super Admin',
        passwordHash,
        platformRole: PlatformRole.SUPER_ADMIN,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    );

    ownerAUser = await userRepo.save(
      userRepo.create({
        email: 'owner.a@smartfarms.test',
        username: 'owner_a',
        fullName: 'Farm A Owner',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    );

    managerAUser = await userRepo.save(
      userRepo.create({
        email: 'manager.a@smartfarms.test',
        username: 'manager_a',
        fullName: 'Farm A Manager',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    );

    workerAUser = await userRepo.save(
      userRepo.create({
        email: null,
        username: 'worker_a',
        fullName: 'Farm A Worker',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    );

    ownerBUser = await userRepo.save(
      userRepo.create({
        email: 'owner.b@smartfarms.test',
        username: 'owner_b',
        fullName: 'Farm B Owner',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    );

    suspendedUser = await userRepo.save(
      userRepo.create({
        email: 'suspended@smartfarms.test',
        username: 'suspended_owner',
        fullName: 'Suspended Owner',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.SUSPENDED,
        mustChangePassword: false,
      }),
    );

    tempPasswordUser = await userRepo.save(
      userRepo.create({
        email: 'temp@smartfarms.test',
        username: 'temp_owner',
        fullName: 'Temporary Credential Owner',
        passwordHash,
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: true,
      }),
    );

    await membershipRepo.save([
      membershipRepo.create({
        userId: ownerAUser.id,
        farmId: farmA.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: ownerAUser.id,
        farmId: testbedFarm.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: managerAUser.id,
        farmId: farmA.id,
        role: FarmRole.FARM_MANAGER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: workerAUser.id,
        farmId: farmA.id,
        role: FarmRole.FARM_WORKER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: ownerBUser.id,
        farmId: farmB.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: suspendedUser.id,
        farmId: farmA.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: tempPasswordUser.id,
        farmId: farmA.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
    ]);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    jest.restoreAllMocks();
  });

  async function loginBrowser(
    identifier: string,
    password = 'ValidPassword123!',
  ) {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier, password });
    return { res, cookies: parseSetCookies(res) };
  }

  async function provisionDeviceAsOwnerA(
    farmId: string,
    deviceType = ControllerDeviceType.ON_SITE_CONTROLLER,
    name = 'Main Shed Controller',
  ) {
    const { cookies } = await loginBrowser(ownerAUser.username);
    const res = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set('Cookie', cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, cookies.map[CSRF_TOKEN_COOKIE])
      .send({ name, deviceType })
      .expect(201);
    return res.body as {
      id: string;
      deviceIdentifier: string;
      deviceKey: string;
      secretHash?: string;
    };
  }

  it('evaluates shed heat-stress risk, hysteresis, forecasts with graceful baseline fallback, weather, and deduplicated risk events', async () => {
    const server = request(app.getHttpServer());
    const session = async (name: string) => {
      const { cookies } = await loginBrowser(name);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    };
    const owner = await session(ownerAUser.username);
    const manager = await session(managerAUser.username);
    const other = await session(ownerBUser.username);
    const admin = await session(superAdminUser.username);

    const prefix = `/api/v1/farms/${farmA.id}`;
    const hsBase = `${prefix}/heat-stress`;
    const envBase = `${prefix}/environment`;
    const device = await provisionDeviceAsOwnerA(farmA.id);
    const deviceHeaders = {
      [DEVICE_ID_HEADER]: device.deviceIdentifier,
      [DEVICE_KEY_HEADER]: device.deviceKey,
    };

    // Farm isolation & Super Admin isolation (404)
    await server.get(`${hsBase}/overview`).set(other).expect(404);
    await server.get(`${hsBase}/overview`).set(admin).expect(404);

    // Worker controller token rejected with 403
    const workerSession = await server
      .post('/api/v1/auth/controller/login')
      .set(deviceHeaders)
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(200);
    await server
      .get(`${hsBase}/overview`)
      .set(deviceHeaders)
      .set('Authorization', 'Bearer ' + workerSession.body.accessToken)
      .expect(403);

    // Create shed + active finisher batch (placed 30 days ago => target 19-22 C)
    const shed = await server
      .post(`${prefix}/sheds`)
      .set(owner)
      .send({ name: 'Heat stress shed' })
      .expect(201);
    await server
      .patch(`${prefix}/sheds/${shed.body.id}/capacity`)
      .set(owner)
      .send({ capacity: 5000 })
      .expect(200);
    const placed = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const expected = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    await server
      .post(`${prefix}/batches`)
      .set(owner)
      .send({
        shedId: shed.body.id,
        code: 'HS-FINISHER',
        breed: 'Cobb500',
        placement: placed,
        expected,
        chicks: 2000,
        initialWeight: 42,
        status: 'Active',
      })
      .expect(201);

    // Evaluate before any sensors => Unknown risk, no fabricated forecasts
    const unknownRes = await server
      .post(`${hsBase}/sheds/${shed.body.id}/evaluate`)
      .set(manager)
      .expect(201);
    expect(unknownRes.body.assessment.risk_level).toBe('Unknown');
    expect(unknownRes.body.forecasts).toHaveLength(0);

    // Weather service disabled by default => graceful unavailable
    const weatherUnavail = await server
      .get(`${hsBase}/weather`)
      .set(owner)
      .expect(200);
    expect(weatherUnavail.body.source).toBe('unavailable');

    // Record simulated weather for testing
    await server
      .post(`${hsBase}/weather/simulated`)
      .set(owner)
      .send({ outsideTempC: 38.5, outsideHumidity: 45 })
      .expect(201);
    const weatherSim = await server
      .get(`${hsBase}/weather`)
      .set(owner)
      .expect(200);
    expect(weatherSim.body.source).toBe('simulated');
    expect(weatherSim.body.outsideTempC).toBe(38.5);

    // Register temperature + humidity simulator sensors and ingest high-heat readings
    const installedAt = new Date(Date.now() - 4 * 3600_000).toISOString();
    const tempNode = await server
      .post(`${envBase}/nodes`)
      .set(owner)
      .send({
        identifier: 'hs-temp-1',
        name: 'Shed Temp 1',
        shedId: shed.body.id,
        controllerId: device.id,
        type: 'temperature',
        source: 'simulator',
        installedAt,
        intervalSeconds: 60,
      })
      .expect(201);
    const humNode = await server
      .post(`${envBase}/nodes`)
      .set(owner)
      .send({
        identifier: 'hs-hum-1',
        name: 'Shed Humidity 1',
        shedId: shed.body.id,
        controllerId: device.id,
        type: 'humidity',
        source: 'simulator',
        installedAt,
        intervalSeconds: 60,
      })
      .expect(201);

    const now = Date.now();
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({
        source: 'simulator',
        sentAt: new Date(now).toISOString(),
        readings: [
          {
            id: randomUUID(),
            nodeId: tempNode.body.id,
            sequence: 0,
            measuredAt: new Date(now - 3 * 3600_000).toISOString(),
            value: 25.0,
          },
          {
            id: randomUUID(),
            nodeId: tempNode.body.id,
            sequence: 1,
            measuredAt: new Date(now - 2 * 3600_000).toISOString(),
            value: 26.5,
          },
          {
            id: randomUUID(),
            nodeId: tempNode.body.id,
            sequence: 2,
            measuredAt: new Date(now - 3600_000).toISOString(),
            value: 27.5,
          },
          {
            id: randomUUID(),
            nodeId: tempNode.body.id,
            sequence: 3,
            measuredAt: new Date(now - 30_000).toISOString(),
            value: 29.0,
          },
          {
            id: randomUUID(),
            nodeId: humNode.body.id,
            sequence: 0,
            measuredAt: new Date(now - 30_000).toISOString(),
            value: 72.0,
          },
        ],
      })
      .expect(201);

    // Evaluate shed => High risk + 3 horizons (1h, 2h, 3h); graceful baseline when AI service offline
    const eval1 = await server
      .post(`${hsBase}/sheds/${shed.body.id}/evaluate`)
      .set(owner)
      .expect(201);
    expect(eval1.body.assessment.risk_level).toBe('High');
    expect(eval1.body.assessment.thi).toBeGreaterThan(26);
    expect(eval1.body.forecasts).toHaveLength(3);
    expect(
      eval1.body.forecasts.map((f: { horizon_hours: number }) => f.horizon_hours),
    ).toEqual([1, 2, 3]);
    expect(['trained_ai', 'persistence_baseline']).toContain(
      eval1.body.forecasts[0].model_type,
    );

    // Re-evaluating immediately must NOT create duplicate risk events
    await server
      .post(`${hsBase}/sheds/${shed.body.id}/evaluate`)
      .set(manager)
      .expect(201);
    const history = await server
      .get(`${hsBase}/history?shedId=${shed.body.id}`)
      .set(owner)
      .expect(200);
    const heatEvents = history.body.events.filter(
      (e: { event_type: string }) => e.event_type === 'heat_stress_risk',
    );
    expect(heatEvents).toHaveLength(1);

    // Overview & forecasts endpoints return stored records
    const overview = await server
      .get(`${hsBase}/overview`)
      .set(manager)
      .expect(200);
    expect(overview.body.counts.High).toBe(1);
    const fcList = await server
      .get(`${hsBase}/forecasts?shedId=${shed.body.id}`)
      .set(owner)
      .expect(200);
    expect(fcList.body.total).toBe(6);
  });

  it('monitors main supply outages, generator runtime, hour-meters and owner-only diesel batch allocation', async () => {
    const server = request(app.getHttpServer());
    const session = async (name: string) => {
      const { cookies } = await loginBrowser(name);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    };
    const owner = await session(ownerAUser.username);
    const manager = await session(managerAUser.username);
    const other = await session(ownerBUser.username);
    const admin = await session(superAdminUser.username);

    const prefix = `/api/v1/farms/${farmA.id}`;
    const envBase = `${prefix}/environment`;
    const powerBase = `${prefix}/power`;
    const device = await provisionDeviceAsOwnerA(farmA.id);
    const deviceHeaders = {
      [DEVICE_ID_HEADER]: device.deviceIdentifier,
      [DEVICE_KEY_HEADER]: device.deviceKey,
    };

    const shed = await server
      .post(`${prefix}/sheds`)
      .set(owner)
      .send({ name: 'Power house shed' })
      .expect(201);
    await server
      .patch(`${prefix}/sheds/${shed.body.id}/capacity`)
      .set(owner)
      .send({ capacity: 5000 })
      .expect(200);

    const shed2 = await server
      .post(`${prefix}/sheds`)
      .set(owner)
      .send({ name: 'Power house shed 2' })
      .expect(201);
    await server
      .patch(`${prefix}/sheds/${shed2.body.id}/capacity`)
      .set(owner)
      .send({ capacity: 5000 })
      .expect(200);

    const today = new Date().toISOString().slice(0, 10);
    const expected = new Date(Date.now() + 35 * 86400000)
      .toISOString()
      .slice(0, 10);
    const batch1 = await server
      .post(`${prefix}/batches`)
      .set(owner)
      .send({
        shedId: shed.body.id,
        code: 'PWR-B1',
        breed: 'Cobb500',
        placement: today,
        expected,
        chicks: 3000,
        initialWeight: 42,
        status: 'Active',
      })
      .expect(201);
    const batch2 = await server
      .post(`${prefix}/batches`)
      .set(owner)
      .send({
        shedId: shed2.body.id,
        code: 'PWR-B2',
        breed: 'Cobb500',
        placement: today,
        expected,
        chicks: 1000,
        initialWeight: 42,
        status: 'Active',
      })
      .expect(201);

    // Cross-farm and Super Admin isolation (404)
    await server.get(`${powerBase}/overview`).set(other).expect(404);
    await server.get(`${powerBase}/overview`).set(admin).expect(404);

    // Register main_current and generator_current simulator nodes
    const installedAt = new Date(Date.now() - 3600_000).toISOString();
    const mainNode = await server
      .post(`${envBase}/nodes`)
      .set(owner)
      .send({
        identifier: 'pwr-main-1',
        name: 'Main Supply Clamp',
        shedId: shed.body.id,
        controllerId: device.id,
        type: 'main_current',
        source: 'simulator',
        installedAt,
        intervalSeconds: 60,
      })
      .expect(201);
    const genNode = await server
      .post(`${envBase}/nodes`)
      .set(owner)
      .send({
        identifier: 'pwr-gen-1',
        name: 'Standby Generator Clamp',
        shedId: shed.body.id,
        controllerId: device.id,
        type: 'generator_current',
        source: 'simulator',
        installedAt,
        intervalSeconds: 60,
      })
      .expect(201);

    // Before readings: status must be 'unknown' (not 'outage')
    const emptyOverview = await server
      .get(`${powerBase}/overview`)
      .set(owner)
      .expect(200);
    expect(emptyOverview.body.mainSupply.status).toBe('unknown');
    expect(emptyOverview.body.generator.status).toBe('unknown');

    // Ingest main supply outage (10 minutes) + generator session (10 minutes)
    const t0 = Date.now() - 18 * 60_000;
    const mainReadings = [
      18, 18, 0.1, 18, // single dip must be debounced (no outage)
      0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, // 10-min confirmed outage
      18, 18, // restored
    ].map((value, i) => ({
      id: randomUUID(),
      nodeId: mainNode.body.id,
      sequence: i,
      measuredAt: new Date(t0 + i * 60_000).toISOString(),
      value,
    }));
    const genReadings = [
      0, 0, 0, 0,
      14, 14, 14, 14, 14, 14, 14, 14, 14, 14, // 10-min generator run
      0, 0,
    ].map((value, i) => ({
      id: randomUUID(),
      nodeId: genNode.body.id,
      sequence: i,
      measuredAt: new Date(t0 + i * 60_000).toISOString(),
      value,
    }));

    const upload = {
      source: 'simulator',
      sentAt: new Date().toISOString(),
      readings: [...mainReadings, ...genReadings],
    };
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(upload)
      .expect(201);

    // Replay identical bulk upload -> idempotent duplicates, no duplicate outages/sessions
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(upload)
      .expect(201);

    const outages = await server
      .get(`${powerBase}/outages`)
      .set(owner)
      .expect(200);
    expect(outages.body.total).toBe(1);
    expect(outages.body.rows[0].duration_seconds).toBe(600);

    const sessions = await server
      .get(`${powerBase}/sessions`)
      .set(owner)
      .expect(200);
    expect(sessions.body.total).toBe(1);
    expect(sessions.body.rows[0].durationSeconds).toBe(600);
    expect(sessions.body.rows[0].estimatedCostPkr).not.toBeNull();

    // Manager can read overview/sessions (without PKR financials) and record hour-meters,
    // but is forbidden (403) from diesel cost endpoints
    const mgrOverview = await server
      .get(`${powerBase}/overview`)
      .set(manager)
      .expect(200);
    expect(mgrOverview.body.financials).toBeNull();
    const mgrSessions = await server
      .get(`${powerBase}/sessions`)
      .set(manager)
      .expect(200);
    expect(mgrSessions.body.rows[0].estimatedCostPkr).toBeNull();
    await server.get(`${powerBase}/diesel`).set(manager).expect(403);

    // Manual hour-meter readings & measured-vs-calculated comparison
    await server
      .post(`${powerBase}/hour-meters`)
      .set(manager)
      .send({
        requestId: randomUUID(),
        nodeId: genNode.body.id,
        recordedAt: new Date(t0).toISOString(),
        meterHours: 100.0,
        notes: 'Start meter',
      })
      .expect(201);
    await server
      .post(`${powerBase}/hour-meters`)
      .set(manager)
      .send({
        requestId: randomUUID(),
        nodeId: genNode.body.id,
        recordedAt: new Date(t0 + 16 * 60_000).toISOString(),
        meterHours: 100.18,
        notes: 'End meter',
      })
      .expect(201);

    const genView = await server
      .get(`${powerBase}/generator`)
      .set(owner)
      .expect(200);
    expect(genView.body.comparisons[0].measuredDeltaHours).toBe(0.18);
    expect(genView.body.comparisons[0].calculatedRuntimeHours).toBe(0.17);

    // Owner records actual diesel consumption and allocates bird-count-weighted across 2 batches
    const dieselReq = randomUUID();
    const dieselLog = await server
      .post(`${powerBase}/diesel`)
      .set(owner)
      .send({
        requestId: dieselReq,
        nodeId: genNode.body.id,
        day: today,
        actualLiters: 20,
        unitPricePkr: 280,
        totalCostPkr: 5600,
        notes: 'Fuel refill receipt #42',
      })
      .expect(201);

    // Idempotent retry returns same log
    await server
      .post(`${powerBase}/diesel`)
      .set(owner)
      .send({
        requestId: dieselReq,
        nodeId: genNode.body.id,
        day: today,
        actualLiters: 20,
        unitPricePkr: 280,
        totalCostPkr: 5600,
        notes: 'Fuel refill receipt #42',
      })
      .expect(201);

    const alloc = await server
      .post(`${powerBase}/diesel/${dieselLog.body.id}/allocate`)
      .set(owner)
      .send({
        requestId: randomUUID(),
        method: 'bird_count_weighted',
        batches: [{ batchId: batch1.body.id }, { batchId: batch2.body.id }],
      })
      .expect(200);
    expect(alloc.body.allocations).toHaveLength(2);
    expect(alloc.body.allocations[0].allocatedCostPkr).toBe(4200);
    expect(alloc.body.allocations[1].allocatedCostPkr).toBe(1400);

    // Duplicate allocation is rejected with 409 Conflict
    await server
      .post(`${powerBase}/diesel/${dieselLog.body.id}/allocate`)
      .set(owner)
      .send({
        requestId: randomUUID(),
        method: 'single_batch',
        batches: [{ batchId: batch1.body.id }],
      })
      .expect(409);

    // Verify batch costing module reflects the allocated diesel expenses
    const costing = await server
      .get(`${prefix}/costing`)
      .set(owner)
      .expect(200);
    const b1Cost = costing.body.find(
      (b: { id: string }) => b.id === batch1.body.id,
    );
    const b2Cost = costing.body.find(
      (b: { id: string }) => b.id === batch2.body.id,
    );
    expect(Number(b1Cost.diesel)).toBe(4200);
    expect(Number(b2Cost.diesel)).toBe(1400);

    // Analytics endpoint returns completeness & daily series
    const analytics = await server
      .get(`${powerBase}/analytics`)
      .set(owner)
      .expect(200);
    expect(analytics.body.telemetryReliability).toHaveLength(2);
    expect(analytics.body.dailySeries.length).toBeGreaterThanOrEqual(1);
    expect(analytics.body.dieselAccuracy.actualLiters).toBe(20);
  });

  it('ingests scoped telemetry, detects faults, preserves schedules and reconciles duplicate and late readings', async () => {
    const server = request(app.getHttpServer());
    const session = async (name: string) => {
      const { cookies } = await loginBrowser(name);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    };
    const owner = await session(ownerAUser.username),
      manager = await session(managerAUser.username),
      other = await session(ownerBUser.username),
      admin = await session(superAdminUser.username);
    const prefix = '/api/v1/farms/' + farmA.id,
      base = prefix + '/environment';
    const device = await provisionDeviceAsOwnerA(farmA.id);
    const deviceHeaders = {
      [DEVICE_ID_HEADER]: device.deviceIdentifier,
      [DEVICE_KEY_HEADER]: device.deviceKey,
    };
    const shed = await server
      .post(prefix + '/sheds')
      .set(owner)
      .send({ name: 'Telemetry house' })
      .expect(201);
    const start = new Date(Date.now() - 3600000);
    const setup = {
      identifier: 'test-temperature',
      name: 'Temperature east',
      shedId: shed.body.id,
      controllerId: device.id,
      type: 'temperature',
      source: 'simulator',
      installedAt: start.toISOString(),
      intervalSeconds: 60,
    };
    await server
      .post(base + '/nodes')
      .set(manager)
      .send(setup)
      .expect(403);
    const created = await server
      .post(base + '/nodes')
      .set(owner)
      .send(setup)
      .expect(201);
    const id = created.body.id;
    await server.get(base + '/nodes').expect(401);
    await server
      .get(base + '/nodes')
      .set(other)
      .expect(404);
    await server
      .get(base + '/nodes')
      .set(admin)
      .expect(404);
    await server
      .get(base + '/nodes')
      .set(manager)
      .expect(200);
    await server.get('/api/v1/telemetry/time').expect(401);
    await server.get('/api/v1/telemetry/time').set(deviceHeaders).expect(200);
    const readings = Array.from({ length: 10 }, (_, sequence) => ({
      id: randomUUID(),
      nodeId: id,
      sequence,
      measuredAt: new Date(+start + sequence * 60000).toISOString(),
      value: 25,
    }));
    const payload = {
      source: 'simulator',
      sentAt: new Date().toISOString(),
      readings,
    };
    await server.post('/api/v1/telemetry/bulk').send(payload).expect(401);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({ ...payload, source: 'physical' })
      .expect(400);
    await server
      .post('/api/v1/telemetry/readings')
      .set(deviceHeaders)
      .send({ source: 'simulator', sentAt: payload.sentAt, ...readings[9] })
      .expect(201);
    const uploaded = await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(payload)
      .expect(201);
    expect(
      uploaded.body.acknowledged.filter(
        (r: { duplicate: boolean }) => r.duplicate,
      ),
    ).toHaveLength(1);
    const replay = await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(payload)
      .expect(201);
    expect(
      replay.body.acknowledged.every(
        (r: { duplicate: boolean }) => r.duplicate,
      ),
    ).toBe(true);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({ ...payload, readings: [{ ...readings[0], value: 99 }] })
      .expect(409);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({ ...payload, readings: [{ ...readings[0], id: randomUUID() }] })
      .expect(409);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({
        ...payload,
        readings: [{ ...readings[0], nodeId: randomUUID() }],
      })
      .expect(404);
    const range =
      '?from=' +
      encodeURIComponent(start.toISOString()) +
      '&to=' +
      encodeURIComponent(new Date(+start + 600000).toISOString());
    const stats = await server
      .get(base + '/reliability' + range)
      .set(owner)
      .expect(200);
    expect(stats.body[0]).toMatchObject({
      expected: 10,
      received_slots: 10,
      missing: 0,
      completeness: 100,
      duplicate_count: '11',
    });
    const history = await server
      .get(base + '/readings' + range + '&limit=3&page=2')
      .set(owner)
      .expect(200);
    expect(history.body.total).toBe(10);
    expect(history.body.rows).toHaveLength(3);
    await server
      .get(base + '/trends' + range)
      .set(manager)
      .expect(200);
    const faults = await server
      .get(base + '/faults')
      .set(owner)
      .expect(200);
    expect(
      faults.body.rows.some((f: { kind: string }) => f.kind === 'stuck'),
    ).toBe(true);
    const stuck = faults.body.rows.find(
      (f: { kind: string }) => f.kind === 'stuck',
    );
    await server
      .patch(base + '/faults/' + stuck.id)
      .set(manager)
      .send({
        assessment: 'confirmed',
        resolved: false,
        notes: 'Controlled test case',
      })
      .expect(200);
    const conditions = await server
      .get(base + '/conditions')
      .set(owner)
      .expect(200);
    expect(conditions.body[0].status).toBe('faulty');
    expect(conditions.body[0].stale).toBe(true);
    const bad = {
      id: randomUUID(),
      nodeId: id,
      sequence: 10,
      measuredAt: new Date(+start + 600000).toISOString(),
      value: 200,
    };
    await server
      .post('/api/v1/telemetry/readings')
      .set(deviceHeaders)
      .send({
        ...bad,
        source: 'simulator',
        sentAt: new Date(Date.now() - 300000).toISOString(),
      })
      .expect(201);
    const flags = await server
      .get(base + '/faults')
      .set(owner)
      .expect(200);
    expect(flags.body.rows.map((f: { kind: string }) => f.kind)).toEqual(
      expect.arrayContaining(['range', 'jump', 'clock']),
    );
    await dataSource.query(
      "UPDATE sensor_nodes SET last_communication_at=now()-interval '1 hour' WHERE id=$1",
      [id],
    );
    expect(
      (
        await server
          .get(base + '/conditions')
          .set(owner)
          .expect(200)
      ).body[0].status,
    ).toBe('offline');
    expect(
      (
        await server
          .get(base + '/outages')
          .set(owner)
          .expect(200)
      ).body.rows.filter(
        (r: { ended_at: string | null }) => r.ended_at === null,
      ),
    ).toHaveLength(1);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(payload)
      .expect(201);
    expect(
      (
        await server
          .get(base + '/outages')
          .set(owner)
          .expect(200)
      ).body.rows[0].ended_at,
    ).not.toBeNull();
    await server
      .patch(base + '/nodes/' + id)
      .set(manager)
      .send({
        intervalSeconds: 120,
        enabled: true,
        policy: created.body.policy,
      })
      .expect(200);
    const [schedule] = await dataSource.query(
      'SELECT count(*)::int AS count FROM sensor_schedules WHERE node_id=$1',
      [id],
    );
    expect(schedule.count).toBe(2);
    expect(
      (
        await server
          .get(base + '/reliability' + range)
          .set(owner)
          .expect(200)
      ).body[0].expected,
    ).toBe(10);
    const calibration = {
      requestId: randomUUID(),
      measuredAt: start.toISOString(),
      referenceInstrument: 'Test reference',
      sensorValue: 25,
      referenceValue: 24.8,
      notes: 'Synthetic pair',
    };
    await server
      .post(base + '/nodes/' + id + '/calibrations')
      .set(manager)
      .send(calibration)
      .expect(201);
    await server
      .post(base + '/nodes/' + id + '/calibrations')
      .set(manager)
      .send(calibration)
      .expect(201);
    expect(
      (
        await server
          .get(base + '/calibrations')
          .set(owner)
          .expect(200)
      ).body.total,
    ).toBe(1);
    const neighbors: string[] = [];
    for (let i = 0; i < 2; i++) {
      const n = await server
        .post(base + '/nodes')
        .set(owner)
        .send({ ...setup, identifier: 'neighbor-' + i, name: 'Neighbor ' + i })
        .expect(201);
      neighbors.push(n.body.id);
    }
    const measuredAt = new Date().toISOString();
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send({
        source: 'simulator',
        sentAt: new Date().toISOString(),
        readings: neighbors.map((nodeId, i) => ({
          id: randomUUID(),
          nodeId,
          sequence: 0,
          measuredAt,
          value: 25 + i,
        })),
      })
      .expect(201);
    await server
      .post('/api/v1/telemetry/readings')
      .set(deviceHeaders)
      .send({
        id: randomUUID(),
        nodeId: id,
        sequence: 11,
        measuredAt,
        value: 40,
        source: 'simulator',
        sentAt: new Date().toISOString(),
      })
      .expect(201);
    expect(
      (
        await server
          .get(base + '/faults')
          .set(owner)
          .expect(200)
      ).body.rows.some((r: { kind: string }) => r.kind === 'drift'),
    ).toBe(true);
    const secondDevice = await provisionDeviceAsOwnerA(farmA.id);
    await server
      .post('/api/v1/telemetry/bulk')
      .set({
        [DEVICE_ID_HEADER]: secondDevice.deviceIdentifier,
        [DEVICE_KEY_HEADER]: secondDevice.deviceKey,
      })
      .send(payload)
      .expect(404);
    const workerSession = await server
      .post('/api/v1/auth/controller/login')
      .set(deviceHeaders)
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(200);
    await server
      .get(base + '/nodes')
      .set(deviceHeaders)
      .set('Authorization', 'Bearer ' + workerSession.body.accessToken)
      .expect(403);
    await dataSource.query(
      "UPDATE sensor_nodes SET last_communication_at=now()-interval '1 hour' WHERE id=$1",
      [id],
    );
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(payload)
      .expect(201);
    const [recovered] = await dataSource.query(
      'SELECT count(*)::int AS count FROM sensor_outages WHERE node_id=$1 AND ended_at IS NOT NULL',
      [id],
    );
    expect(recovered.count).toBeGreaterThanOrEqual(2);
    await server
      .patch(prefix + '/devices/' + device.id + '/revoke')
      .set(owner)
      .expect(200);
    await server
      .post('/api/v1/telemetry/bulk')
      .set(deviceHeaders)
      .send(payload)
      .expect(401);
  });

  it('keeps costing owner-only and reconciles decimal amounts, sales, corrections and finalization', async () => {
    const server = request(app.getHttpServer());
    async function session(name: string) {
      const { cookies } = await loginBrowser(name);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    }
    const owner = await session(ownerAUser.username),
      manager = await session(managerAUser.username);
    const other = await session(ownerBUser.username),
      admin = await session(superAdminUser.username);
    const prefix = '/api/v1/farms/' + farmA.id;
    const shed = await server
      .post(prefix + '/sheds')
      .set(owner)
      .send({ name: 'Costing shed' })
      .expect(201);
    await server
      .patch(prefix + '/sheds/' + shed.body.id + '/capacity')
      .set(owner)
      .send({ capacity: 100 })
      .expect(200);
    const day = '2026-01-01';
    const b = await server
      .post(prefix + '/batches')
      .set(manager)
      .send({
        code: 'C01',
        shedId: shed.body.id,
        placement: day,
        expected: '2026-02-12',
        breed: 'Cobb500',
        chicks: 10,
        initialWeight: 42,
        status: 'Active',
      })
      .expect(201);
    const overview = prefix + '/costing',
      path = overview + '/' + b.body.id;
    for (const [h, status] of [
      [other, 404],
      [admin, 404],
      [manager, 403],
    ] as const)
      await server.get(path).set(h).expect(status);
    await server
      .get('/api/v1/farms/' + farmB.id + '/costing/' + b.body.id)
      .set(other)
      .expect(404);
    expect((await server.get(overview).set(owner)).body[0]).toMatchObject({
      net: null,
      margin: null,
      costPerKg: null,
      costPerBird: null,
    });
    const invalidExpense = {
      requestKey: randomUUID(),
      day,
      category: 'Feed',
      notes: 'Receipt',
      amount: '-1.00',
    };
    await server
      .post(path + '/expenses')
      .set(owner)
      .send(invalidExpense)
      .expect(400);
    await server
      .post(path + '/expenses')
      .set(manager)
      .send({ ...invalidExpense, amount: '1.00' })
      .expect(403);
    await server
      .post(path + '/expenses')
      .set(owner)
      .send({ ...invalidExpense, amount: '1.00', category: 'Utilities' })
      .expect(400);
    let feedId = '';
    for (const [category, amount] of [
      ['Chicks', '100.10'],
      ['Feed', '20.20'],
      ['Medicine', '3.35'],
      ['Diesel', '5.45'],
    ]) {
      const dto = {
        day,
        amount,
        category,
        notes: 'Receipt',
        requestKey: randomUUID(),
        ...(category === 'Diesel' ? { dieselRef: 'meter-7' } : {}),
      };
      const saved = await server
        .post(path + '/expenses')
        .set(owner)
        .send(dto)
        .expect(201);
      const replay = await server
        .post(path + '/expenses')
        .set(owner)
        .send(dto)
        .expect(201);
      expect(replay.body.id).toBe(saved.body.id);
      if (category === 'Feed') feedId = saved.body.id;
      if (category === 'Diesel')
        await server
          .post(path + '/expenses')
          .set(owner)
          .send({ ...dto, requestKey: randomUUID() })
          .expect(409);
    }
    const edit = {
      day,
      amount: '21.20',
      category: 'Feed',
      notes: 'Corrected receipt',
      version: 1,
      requestKey: randomUUID(),
    };
    await server
      .patch(path + '/expenses/' + feedId)
      .set(owner)
      .send(edit)
      .expect(200);
    await server
      .patch(path + '/expenses/' + feedId)
      .set(owner)
      .send({ ...edit, requestKey: randomUUID() })
      .expect(409);
    const record = {
      accountId: managerAUser.id,
      requestKey: randomUUID(),
      day,
      mortality: 1,
      culls: 1,
      feed: 2,
      water: 3,
      sample: 1,
      weight: 50,
      notes: '',
    };
    const daily = await server
      .post(prefix + '/batches/' + b.body.id + '/records')
      .set(manager)
      .send(record)
      .expect(201);
    expect((await server.get(overview).set(owner)).body[0]).toMatchObject({
      net: '-130.10',
      margin: null,
      costPerKg: null,
      costPerBird: null,
    });
    const sale = {
      day,
      birds: 5,
      weightKg: '9.250',
      unitCost: '40.00',
      amount: '370.00',
      requestKey: randomUUID(),
    };
    await server
      .post(path + '/sales')
      .set(owner)
      .send({ ...sale, weightKg: '0' })
      .expect(400);
    const saved = await server
      .post(path + '/sales')
      .set(owner)
      .send(sale)
      .expect(201);
    await server
      .post(path + '/sales')
      .set(owner)
      .send(sale)
      .expect(201);
    await server
      .post(path + '/sales')
      .set(owner)
      .send({ ...sale, birds: 4, requestKey: randomUUID() })
      .expect(400);
    await server
      .patch(path + '/sales/' + saved.body.id)
      .set(owner)
      .send({
        ...sale,
        version: 1,
        birds: 4,
        weightKg: '8.000',
        amount: '320.00',
        requestKey: randomUUID(),
      })
      .expect(200);
    await server
      .patch(prefix + '/batches/' + b.body.id + '/records/' + daily.body.id)
      .set(manager)
      .send({ ...record, mortality: 6, version: 1, requestKey: randomUUID() })
      .expect(400);
    expect(
      (await server.get(prefix + '/batches').set(manager)).body[0].live,
    ).toBe(4);
    const detail = (
      await server.get(prefix + '/batches/' + b.body.id).set(manager)
    ).body;
    expect(detail.trend[0]).toMatchObject({
      live: 4,
      livability: 80,
      fcr: null,
    });
    expect(JSON.stringify(detail)).not.toContain('320.00');
    expect((await server.get(overview).set(owner)).body[0]).toMatchObject({
      chicks: '100.10',
      feed: '21.20',
      medicine: '3.35',
      diesel: '5.45',
      expenses: '130.10',
      revenue: '320.00',
      net: '189.90',
      margin: '59.34',
      costPerKg: '16.26',
      costPerBird: '32.53',
      finalizedAt: null,
    });
    await server
      .post(path + '/sales')
      .set(owner)
      .send({ ...sale, birds: 1 })
      .expect(409);
    const history = (await server.get(path).set(owner)).body.history;
    expect(
      history.find((h: { event: string }) => h.event === 'sale corrected'),
    ).toMatchObject({ before: { birds: 5 }, after: { birds: 4, version: 2 } });
    const finalize = { finalized: true, requestKey: randomUUID() };
    await server
      .patch(path + '/status')
      .set(owner)
      .send(finalize)
      .expect(409);
    await server
      .patch(prefix + '/batches/' + b.body.id + '/status')
      .set(manager)
      .send({ status: 'Completed' })
      .expect(200);
    await server
      .patch(path + '/status')
      .set(owner)
      .send(finalize)
      .expect(200);
    await server
      .patch(path + '/expenses/' + feedId)
      .set(owner)
      .send({ ...edit, version: 2, requestKey: randomUUID() })
      .expect(409);
    await server
      .patch(path + '/status')
      .set(owner)
      .send({ finalized: false, requestKey: randomUUID() })
      .expect(200);
  });

  it('isolates batch history and validates placement, idempotent entry and versioned corrections', async () => {
    const server = request(app.getHttpServer());
    async function headers(username: string) {
      const { cookies } = await loginBrowser(username);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    }
    const owner = await headers(ownerAUser.username),
      manager = await headers(managerAUser.username);
    const other = await headers(ownerBUser.username),
      admin = await headers(superAdminUser.username);
    const prefix = '/api/v1/farms/' + farmA.id,
      batches = prefix + '/batches';
    const shed = await server
      .post(prefix + '/sheds')
      .set(owner)
      .send({ name: 'Placement shed' })
      .expect(201);
    const dto = {
      code: 'F01',
      shedId: shed.body.id,
      placement: '2026-01-01',
      expected: '2026-02-12',
      breed: 'Cobb500',
      chicks: 100,
      initialWeight: 42,
      status: 'Planned',
    };
    await server.post(batches).set(manager).send(dto).expect(400);
    await server
      .patch(prefix + '/sheds/' + dto.shedId + '/capacity')
      .set(manager)
      .send({ capacity: 100 })
      .expect(403);
    await server
      .patch(prefix + '/sheds/' + dto.shedId + '/capacity')
      .set(owner)
      .send({ capacity: 100 })
      .expect(200);
    await server
      .post(batches)
      .set(manager)
      .send({ ...dto, chicks: 101 })
      .expect(400);
    const batch = await server.post(batches).set(manager).send(dto).expect(201);
    const path = batches + '/' + batch.body.id;
    await server
      .patch(path + '/status')
      .set(owner)
      .send({ status: 'Active' })
      .expect(200);
    await server
      .post(batches)
      .set(owner)
      .send({ ...dto, code: 'F02', status: 'Active' })
      .expect(409);
    for (const denied of [other, admin])
      await server.get(path).set(denied).expect(404);
    const row = {
      accountId: managerAUser.id,
      requestKey: randomUUID(),
      day: dto.placement,
      mortality: 2,
      culls: 1,
      feed: 4,
      water: 8,
      sample: 3,
      weight: 50,
      notes: 'Register check',
    };
    await server
      .post(path + '/records')
      .set(owner)
      .send(row)
      .expect(403);
    await server
      .post(path + '/records')
      .set(manager)
      .send({ ...row, feed: -1 })
      .expect(400);
    const saved = await server
      .post(path + '/records')
      .set(manager)
      .send(row)
      .expect(201);
    const replay = await server
      .post(path + '/records')
      .set(manager)
      .send(row)
      .expect(201);
    expect(replay.body.id).toBe(saved.body.id);
    await server
      .post(path + '/records')
      .set(manager)
      .send({ ...row, requestKey: randomUUID() })
      .expect(409);
    const correction = {
      ...row,
      requestKey: randomUUID(),
      mortality: 100,
      version: 1,
    };
    const target = path + '/records/' + saved.body.id;
    await server.patch(target).set(manager).send(correction).expect(400);
    await server
      .patch(target)
      .set(manager)
      .send({ ...correction, mortality: 3 })
      .expect(200);
    await server
      .patch(target)
      .set(manager)
      .send({ ...correction, requestKey: randomUUID(), mortality: 4 })
      .expect(409);
    await server
      .patch(path + '/status')
      .set(owner)
      .send({ status: 'Completed' })
      .expect(200);
    const details = await server.get(path).set(owner).expect(200);
    expect(details.body.records).toHaveLength(1);
    expect(details.body.history).toHaveLength(5);
    expect(details.body.trend[0]).toMatchObject({ live: 96, target: 42 });
    const planned = await server
      .post(batches)
      .set(manager)
      .send({ ...dto, code: 'F03' })
      .expect(201);
    const cancelled = await server
      .patch(batches + '/' + planned.body.id + '/status')
      .set(manager)
      .send({ status: 'Cancelled' })
      .expect(200);
    expect(cancelled.body.status).toBe('Cancelled');
    await server
      .patch(path + '/status')
      .set(owner)
      .send({ status: 'Active' })
      .expect(409);
  });

  it('registers farms and owners while keeping shed and staffing changes within the assigned farm', async () => {
    const server = request(app.getHttpServer());
    const headers = async (username: string) => {
      const { cookies } = await loginBrowser(username);
      return {
        Cookie: cookies.header,
        Origin: 'http://localhost:3000',
        [CSRF_HEADER]: cookies.map[CSRF_TOKEN_COOKIE],
      };
    };
    const admin = await headers(superAdminUser.username);
    const owner = await headers(ownerAUser.username);
    const manager = await headers(managerAUser.username);
    const other = await headers(ownerBUser.username);
    const platform = '/api/v1/platform/farms';
    const scope = '/api/v1/farms/' + farmA.id;
    const registration = await server
      .post(platform)
      .set(admin)
      .send({ name: 'Hill Farm', code: 'HILLS' })
      .expect(201);
    const credentials = {
      fullName: 'Farm Account',
      username: 'hill_owner',
      password: randomUUID(),
    };
    await server
      .post(platform + '/' + registration.body.id + '/owners')
      .set(admin)
      .send(credentials)
      .expect(201);
    const ownerDirectory = await server
      .get('/api/v1/platform/owners')
      .set(admin)
      .expect(200);
    const registered = ownerDirectory.body.find(
      (o: { username: string }) => o.username === credentials.username,
    );
    expect(registered.farmId).toBe(registration.body.id);
    await server
      .post(platform + '/' + farmB.id + '/assign-owner')
      .set(admin)
      .send({ userId: registered.id })
      .expect(201);
    await server
      .patch(platform + '/' + farmB.id + '/owners/' + registered.id)
      .set(admin)
      .send({ isActive: false })
      .expect(200);
    await server
      .patch('/api/v1/platform/owners/' + registered.id + '/status')
      .set(admin)
      .send({ status: 'SUSPENDED' })
      .expect(200);
    expect(
      (await loginBrowser(credentials.username, credentials.password)).res
        .status,
    ).toBe(403);
    await server.get(platform).set(manager).expect(403);
    const shed = await server
      .post(scope + '/sheds')
      .set(owner)
      .send({ name: 'North shed' })
      .expect(201);
    await server
      .patch(scope + '/sheds/' + shed.body.id)
      .set(owner)
      .send({ name: 'South shed', isActive: false })
      .expect(200);
    await server
      .get(scope + '/sheds')
      .set(other)
      .expect(404);
    await server
      .patch('/api/v1/farms/' + farmB.id + '/sheds/' + shed.body.id)
      .set(other)
      .send({ name: 'Other shed', isActive: true })
      .expect(404);
    await server
      .post(scope + '/sheds')
      .set(manager)
      .send({ name: 'Restricted' })
      .expect(403);
    const member = await server
      .post(scope + '/members')
      .set(manager)
      .send({ ...credentials, username: 'hill_staff', role: 'FARM_WORKER' })
      .expect(201);
    await server
      .patch(scope + '/members/' + member.body.id)
      .set(manager)
      .send({ role: 'FARM_MANAGER', isActive: true })
      .expect(403);
    await server
      .patch(scope + '/members/' + member.body.id)
      .set(owner)
      .send({ role: 'FARM_MANAGER', isActive: true })
      .expect(200);
    await server
      .patch(scope + '/members/' + member.body.id)
      .set(manager)
      .send({ role: 'FARM_WORKER', isActive: false })
      .expect(403);
    await server
      .get(scope + '/members')
      .set(other)
      .expect(404);
  });

  it('preserves public GET /health at root path with live database verification', async () => {
    await request(app.getHttpServer())
      .get('/health')
      .expect(200, { status: 'ok', database: 'up' });
  });

  it('authenticates smartphone users with HttpOnly cookies, CSRF cookie, and no token or hash leakage', async () => {
    const { res, cookies } = await loginBrowser(ownerAUser.email!);
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeUndefined();
    expect(res.body.refreshToken).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(cookies.map[ACCESS_TOKEN_COOKIE]).toBeDefined();
    expect(cookies.map[REFRESH_TOKEN_COOKIE]).toBeDefined();
    expect(cookies.map[CSRF_TOKEN_COOKIE]).toBeDefined();

    const accessCookieHeader = cookies.rawSetCookie.find((c) =>
      c.startsWith(`${ACCESS_TOKEN_COOKIE}=`),
    );
    const refreshCookieHeader = cookies.rawSetCookie.find((c) =>
      c.startsWith(`${REFRESH_TOKEN_COOKIE}=`),
    );
    expect(accessCookieHeader).toContain('HttpOnly');
    expect(refreshCookieHeader).toContain('HttpOnly');

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies.header)
      .expect(200);
    expect(meRes.body.username).toBe('owner_a');
    expect(meRes.body.channel).toBe('SMARTPHONE');
    expect(meRes.body.passwordHash).toBeUndefined();
  });

  it('rejects unsuccessful login credentials and suspended accounts', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: ownerAUser.username, password: 'WrongPassword123!' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: 'unknown_user', password: 'ValidPassword123!' })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: suspendedUser.username,
        password: 'ValidPassword123!',
      })
      .expect(403);
  });

  it('rejects Farm Worker login on the smartphone channel', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: workerAUser.username, password: 'ValidPassword123!' })
      .expect(403);

    expect(res.body.message).toContain('on-site controller');
  });

  it('enforces CSRF protection on cookie-authenticated state-changing endpoints', async () => {
    const { cookies } = await loginBrowser(ownerAUser.username);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies.header)
      .set('Origin', 'http://localhost:3000')
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, cookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);
  });

  it('enforces password change for temporary credentials and revokes old sessions', async () => {
    const { cookies } = await loginBrowser(tempPasswordUser.username);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies.header)
      .expect(200);

    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', cookies.header)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/api/v1/auth/password')
      .set('Cookie', cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, cookies.map[CSRF_TOKEN_COOKIE])
      .send({
        currentPassword: 'ValidPassword123!',
        newPassword: 'BrandNewStrongPassword123!',
      })
      .expect(200);

    // Old session token must be immediately invalidated.
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', cookies.header)
      .expect(401);

    const relogin = await loginBrowser(
      tempPasswordUser.username,
      'BrandNewStrongPassword123!',
    );
    expect(relogin.res.status).toBe(200);
    expect(relogin.res.body.user.mustChangePassword).toBe(false);

    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', relogin.cookies.header)
      .expect(200);
  });

  it('provisions, rotates, and revokes controller devices (owner-only) and enforces cryptographic controller auth', async () => {
    const managerLogin = await loginBrowser(managerAUser.username);
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', managerLogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, managerLogin.cookies.map[CSRF_TOKEN_COOKIE])
      .send({ name: 'Unauthorized Manager Controller' })
      .expect(403);

    const provisioned = await provisionDeviceAsOwnerA(farmA.id);
    expect(provisioned.deviceKey).toBeDefined();
    expect(provisioned.secretHash).toBeUndefined();

    // Listing devices must never expose deviceKey or secretHash.
    const ownerLogin = await loginBrowser(ownerAUser.username);
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', ownerLogin.cookies.header)
      .expect(200);
    expect(listRes.body[0].secretHash).toBeUndefined();
    expect(listRes.body[0].deviceKey).toBeUndefined();

    // Invalid controller key is rejected.
    await request(app.getHttpServer())
      .post('/api/v1/auth/controller/login')
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, 'wrong-device-key')
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(401);

    // Valid controller authentication succeeds for Farm Worker.
    const workerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/controller/login')
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(200);

    const workerToken = workerLogin.body.accessToken as string;
    expect(workerToken).toBeDefined();
    expect(workerLogin.body.refreshToken).toBeDefined();

    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmA.id}/batches`)
      .set('Authorization', `Bearer ${workerToken}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/farms/' + farmA.id + '/costing')
      .set('Authorization', 'Bearer ' + workerToken)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(403);

    // Worker can toggle lights via verified controller, but cannot change critical settings or read financials.
    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${farmA.id}/lighting`)
      .set('Authorization', `Bearer ${workerToken}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(201, { lighting: 'toggled' });

    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${farmA.id}/environment-settings`)
      .set('Authorization', `Bearer ${workerToken}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/__rbac-probe/farms/${farmA.id}/financials`)
      .set('Authorization', `Bearer ${workerToken}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(403);

    // Bearer token without cryptographic controller headers is rejected.
    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${farmA.id}/lighting`)
      .set('Authorization', `Bearer ${workerToken}`)
      .expect(401);

    // Rotating device key immediately invalidates existing controller session & old key.
    const rotated = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmA.id}/devices/${provisioned.id}/rotate-key`)
      .set('Cookie', ownerLogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, ownerLogin.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${workerToken}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, provisioned.deviceKey)
      .expect(401);

    // Login with rotated key works until device is revoked.
    const relogin = await request(app.getHttpServer())
      .post('/api/v1/auth/controller/login')
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, rotated.body.deviceKey as string)
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmA.id}/devices/${provisioned.id}/revoke`)
      .set('Cookie', ownerLogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, ownerLogin.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${relogin.body.accessToken as string}`)
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, rotated.body.deviceKey as string)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/controller/login')
      .set(DEVICE_ID_HEADER, provisioned.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, rotated.body.deviceKey as string)
      .send({ username: workerAUser.username, password: 'ValidPassword123!' })
      .expect(401);
  });

  it('rejects expired, tampered, wrong-issuer, and wrong-audience JWT tokens', async () => {
    const secret = configService.getOrThrow<string>('JWT_ACCESS_SECRET');
    const issuer = configService.get<string>('JWT_ISSUER', 'smartfarms-api');
    const audience = configService.get<string>(
      'JWT_AUDIENCE',
      'smartfarms-clients',
    );

    const expiredJwt = await jwtService.signAsync(
      {
        sub: ownerAUser.id,
        sid: '00000000-0000-4000-8000-000000000001',
        sv: 1,
        ch: 'SMARTPHONE',
      },
      { secret, issuer, audience, expiresIn: '-10s' },
    );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${expiredJwt}`)
      .expect(401);

    const wrongIssuerJwt = await jwtService.signAsync(
      {
        sub: ownerAUser.id,
        sid: '00000000-0000-4000-8000-000000000001',
        sv: 1,
        ch: 'SMARTPHONE',
      },
      { secret, issuer: 'wrong-issuer', audience, expiresIn: '15m' },
    );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${wrongIssuerJwt}`)
      .expect(401);

    const wrongAudienceJwt = await jwtService.signAsync(
      {
        sub: ownerAUser.id,
        sid: '00000000-0000-4000-8000-000000000001',
        sv: 1,
        ch: 'SMARTPHONE',
      },
      { secret, issuer, audience: 'wrong-audience', expiresIn: '15m' },
    );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=${wrongAudienceJwt}`)
      .expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', `${ACCESS_TOKEN_COOKIE}=not.a.valid.jwt`)
      .expect(401);
  });

  it('rotates refresh tokens and revokes the entire session family on reuse detection', async () => {
    const initial = await loginBrowser(ownerAUser.username);
    const oldCookies = initial.cookies;

    const refreshedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldCookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, oldCookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);
    const newCookies = parseSetCookies(refreshedRes);
    expect(newCookies.map[REFRESH_TOKEN_COOKIE]).not.toBe(
      oldCookies.map[REFRESH_TOKEN_COOKIE],
    );

    // New rotated session works.
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', newCookies.header)
      .expect(200);

    // Reusing the already-rotated refresh token triggers reuse detection & revokes the whole family.
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', oldCookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, oldCookies.map[CSRF_TOKEN_COOKIE])
      .expect(401);

    // Even the newest session in the compromised family is now rejected!
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', newCookies.header)
      .expect(401);
  });

  it('revokes sessions on logout, logout-all, and live account suspension', async () => {
    const sessionOne = await loginBrowser(ownerAUser.username);
    const sessionTwo = await loginBrowser(ownerAUser.username);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', sessionOne.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, sessionOne.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', sessionOne.cookies.header)
      .expect(401);

    // Session two is still active until logout-all.
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', sessionTwo.cookies.header)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Cookie', sessionTwo.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, sessionTwo.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', sessionTwo.cookies.header)
      .expect(401);

    // Live account suspension invalidates an already-issued token immediately.
    const activeSession = await loginBrowser(managerAUser.username);
    await dataSource
      .getRepository(UserEntity)
      .update({ id: managerAUser.id }, { status: UserStatus.SUSPENDED });

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', activeSession.cookies.header)
      .expect(401);
  });

  it('enforces cross-farm 404 isolation, role boundaries, Super Admin isolation, and bench testbed restriction', async () => {
    const adminLogin = await loginBrowser(superAdminUser.username);
    const ownerALogin = await loginBrowser(ownerAUser.username);
    const managerALogin = await loginBrowser(managerAUser.username);
    const ownerBLogin = await loginBrowser(ownerBUser.username);

    // Super Admin can access platform endpoints, but non-admins receive 403.
    await request(app.getHttpServer())
      .get('/api/v1/__rbac-probe/platform')
      .set('Cookie', adminLogin.cookies.header)
      .expect(200, { scope: 'platform' });

    await request(app.getHttpServer())
      .get('/api/v1/__rbac-probe/platform')
      .set('Cookie', ownerALogin.cookies.header)
      .expect(403);

    // Super Admin has NO unrestricted access to private farm operational/financial routes -> 404.
    await request(app.getHttpServer())
      .get(`/api/v1/__rbac-probe/farms/${farmA.id}/financials`)
      .set('Cookie', adminLogin.cookies.header)
      .expect(404);

    // Cross-farm access returns 404 (not 403) so farm IDs cannot be enumerated.
    await request(app.getHttpServer())
      .get(`/api/v1/__rbac-probe/farms/${farmA.id}/financials`)
      .set('Cookie', ownerBLogin.cookies.header)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', ownerBLogin.cookies.header)
      .expect(404);

    // Farm Owner vs Farm Manager permissions on Farm A.
    await request(app.getHttpServer())
      .get(`/api/v1/__rbac-probe/farms/${farmA.id}/financials`)
      .set('Cookie', ownerALogin.cookies.header)
      .expect(200, { report: 'owner-only' });

    await request(app.getHttpServer())
      .get(`/api/v1/__rbac-probe/farms/${farmA.id}/financials`)
      .set('Cookie', managerALogin.cookies.header)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${farmA.id}/environment-settings`)
      .set('Cookie', managerALogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, managerALogin.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(201, { settings: 'updated' });

    // Closed-loop control is DENIED on standard production Farm A even for Farm Owner.
    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${farmA.id}/closed-loop`)
      .set('Cookie', ownerALogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, ownerALogin.cookies.map[CSRF_TOKEN_COOKIE])
      .expect(403);

    // Registering a BENCH_TESTBED_CONTROLLER on non-testbed Farm A is DENIED.
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmA.id}/devices`)
      .set('Cookie', ownerALogin.cookies.header)
      .set('Origin', 'http://localhost:3000')
      .set(CSRF_HEADER, ownerALogin.cookies.map[CSRF_TOKEN_COOKIE])
      .send({
        name: 'Forbidden Testbed Ctrl',
        deviceType: ControllerDeviceType.BENCH_TESTBED_CONTROLLER,
      })
      .expect(403);

    // Closed-loop control is ALLOWED on the experimental bench testbed farm.
    const testbedDevice = await provisionDeviceAsOwnerA(
      testbedFarm.id,
      ControllerDeviceType.BENCH_TESTBED_CONTROLLER,
      'Bench Testbed Controller',
    );
    const testbedLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/controller/login')
      .set(DEVICE_ID_HEADER, testbedDevice.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, testbedDevice.deviceKey)
      .send({ username: ownerAUser.username, password: 'ValidPassword123!' })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/__rbac-probe/farms/${testbedFarm.id}/closed-loop`)
      .set('Authorization', `Bearer ${testbedLogin.body.accessToken as string}`)
      .set(DEVICE_ID_HEADER, testbedDevice.deviceIdentifier)
      .set(DEVICE_KEY_HEADER, testbedDevice.deviceKey)
      .expect(201, { closedLoop: 'active' });
  });

  it('serializes concurrent refresh requests atomically and revokes the family on replay', async () => {
    const initial = await loginBrowser(ownerAUser.username);
    const initialCookies = initial.cookies;

    const [first, second] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', initialCookies.header)
        .set('Origin', 'http://localhost:3000')
        .set(CSRF_HEADER, initialCookies.map[CSRF_TOKEN_COOKIE]),
      request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', initialCookies.header)
        .set('Origin', 'http://localhost:3000')
        .set(CSRF_HEADER, initialCookies.map[CSRF_TOKEN_COOKIE]),
    ]);

    const statuses = [first.status, second.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);

    // Because the concurrent replay triggered family revocation, even the winner's
    // newly issued session must now be invalidated.
    const winner = first.status === 200 ? first : second;
    const winnerCookies = parseSetCookies(winner);
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', winnerCookies.header)
      .expect(401);
  });

  it('disables X-Powered-By header on responses', async () => {
    const res = await request(app.getHttpServer()).get('/health').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('rate-limits excessive authentication attempts with 429 Too Many Requests', async () => {
    const prevDb = process.env.DB_NAME;
    const prevLimit = process.env.AUTH_THROTTLE_LIMIT;
    process.env.DB_NAME = testDbName;
    process.env.AUTH_THROTTLE_LIMIT = '2';

    let throttledApp: INestApplication<App> | null = null;
    try {
      const moduleFixture: TestingModule = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(PasswordHasherService)
        .useValue(fastHasher)
        .compile();

      throttledApp = moduleFixture.createNestApplication();
      configureHttpApp(throttledApp);
      await throttledApp.init();

      await request(throttledApp.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: ownerAUser.username, password: 'WrongPassword1!' })
        .expect(401);

      await request(throttledApp.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: ownerAUser.username, password: 'WrongPassword2!' })
        .expect(401);

      await request(throttledApp.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: ownerAUser.username, password: 'WrongPassword3!' })
        .expect(429);
    } finally {
      if (throttledApp) {
        await throttledApp.close();
      }
      if (prevDb !== undefined) {
        process.env.DB_NAME = prevDb;
      }
      if (prevLimit !== undefined) {
        process.env.AUTH_THROTTLE_LIMIT = prevLimit;
      } else {
        delete process.env.AUTH_THROTTLE_LIMIT;
      }
    }
  });
});
