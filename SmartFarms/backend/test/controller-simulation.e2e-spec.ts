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

describe('Physical vs Simulated Controllers & 10s Telemetry Simulation (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let ownerHeaders: Record<string, string>;
  let farmId: string;
  let simShedId: string;
  let physShedId: string;
  let otherFarmId: string;
  const suffix = Date.now().toString(36);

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
      username: `sim_owner_${suffix}`,
      fullName: 'Sim Owner',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.NONE,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });

    const farm = await dataSource.manager.save(FarmEntity, {
      name: `Sim Farm ${suffix}`,
      code: `SIM_${suffix}`.toUpperCase(),
      isActive: true,
    });
    const otherFarm = await dataSource.manager.save(FarmEntity, {
      name: `Other Sim Farm ${suffix}`,
      code: `OSM_${suffix}`.toUpperCase(),
      isActive: true,
    });
    farmId = farm.id;
    otherFarmId = otherFarm.id;

    await dataSource.manager.save(FarmMembershipEntity, {
      farmId: farm.id,
      userId: owner.id,
      role: FarmRole.FARM_OWNER,
      isActive: true,
    });

    const simShed = await dataSource.manager.save(ShedEntity, {
      farmId: farm.id,
      name: 'Simulated Shed 01',
      isActive: true,
    });
    const physShed = await dataSource.manager.save(ShedEntity, {
      farmId: farm.id,
      name: 'Physical Shed 02',
      isActive: true,
    });
    simShedId = simShed.id;
    physShedId = physShed.id;

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: owner.username, password: 'Password123!' })
      .expect(200);
    const map = parseCookies(loginRes);
    ownerHeaders = {
      Cookie: Object.entries(map)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
      Origin: 'http://localhost:3000',
      [CSRF_HEADER]: map[CSRF_TOKEN_COOKIE] ?? '',
    };
  });

  afterAll(async () => {
    if (app) await app.close();
    process.env.DB_NAME = prevDbName;
  });

  it('auto-creates 4 virtual sensors for simulated controllers, rejects simulation on physical controllers, ingests into PostgreSQL, and isolates sheds', async () => {
    // 1. Register Physical controller -> 0 virtual sensors, simulation blocked (400)
    const physRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({ shedId: physShedId, controllerMode: 'physical' })
      .expect(201);
    expect(physRes.body.controllerMode).toBe('physical');
    expect(physRes.body.sensorNodeCount).toBe(0);
    expect(physRes.body.name).toBe('Physical Shed 02 Controller');

    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${physRes.body.id}/simulation/start`)
      .set(ownerHeaders)
      .expect(400);

    // 2. Register Simulated controller -> auto-creates 4 virtual sensors (temp, hum, nh3, co2)
    const simRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({ shedId: simShedId, controllerMode: 'simulated' })
      .expect(201);
    expect(simRes.body.controllerMode).toBe('simulated');
    expect(simRes.body.sensorNodeCount).toBe(4);
    expect(simRes.body.name).toBe('Simulated Shed 01 Controller');
    const simControllerId = simRes.body.id as string;

    // Duplicate controller on same shed rejected (409)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({ shedId: simShedId, controllerMode: 'simulated' })
      .expect(409);

    // 3. Start simulation -> ingests 4 readings via TelemetryService.ingest() into PostgreSQL
    const startRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${simControllerId}/simulation/start`)
      .set(ownerHeaders)
      .expect(200);
    expect(startRes.body.running).toBe(true);
    expect(startRes.body.intervalSeconds).toBe(10);
    expect(startRes.body.latestReadings.length).toBe(4);
    for (const r of startRes.body.latestReadings) {
      expect(r.source).toBe('simulator');
      expect(typeof r.value).toBe('number');
    }

    // Calling start again does NOT duplicate sensors or runners
    const startAgain = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${simControllerId}/simulation/start`)
      .set(ownerHeaders)
      .expect(200);
    expect(startAgain.body.running).toBe(true);
    expect(startAgain.body.latestReadings.length).toBe(4);

    // 4. Verify stored simulated telemetry appears on assigned shed's dashboard, NOT on physical shed
    const simShedDetails = await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${simShedId}`)
      .set(ownerHeaders)
      .expect(200);
    expect(typeof simShedDetails.body.environment.temperatureC).toBe('number');
    expect(typeof simShedDetails.body.environment.humidityRh).toBe('number');
    expect(typeof simShedDetails.body.environment.ammoniaPpm).toBe('number');
    expect(typeof simShedDetails.body.environment.co2Ppm).toBe('number');

    const physShedDetails = await request(app.getHttpServer())
      .get(`/api/v1/overview/sheds/${physShedId}`)
      .set(ownerHeaders)
      .expect(200);
    expect(physShedDetails.body.environment.temperatureC).toBeNull();

    // 5. Stop simulation -> cleanly sets running = false
    const stopRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices/${simControllerId}/simulation/stop`)
      .set(ownerHeaders)
      .expect(200);
    expect(stopRes.body.running).toBe(false);

    // 6. Cross-farm simulation access denied (404)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${otherFarmId}/devices/${simControllerId}/simulation/start`)
      .set(ownerHeaders)
      .expect(404);
  });
});
