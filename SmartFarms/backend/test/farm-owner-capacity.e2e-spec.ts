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

describe('Farm Owner Capacity, Assignment & Validation (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let adminHeaders: Record<string, string>;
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

    const admin = await dataSource.manager.save(UserEntity, {
      username: `cap_admin_${suffix}`,
      fullName: 'Capacity Admin',
      passwordHash: 'fast:Password123!',
      platformRole: PlatformRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      mustChangePassword: false,
    });

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ identifier: admin.username, password: 'Password123!' })
      .expect(200);
    const cookies = parseCookies(loginRes);
    adminHeaders = {
      Cookie: Object.entries(cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; '),
      Origin: 'http://localhost:3000',
      [CSRF_HEADER]: cookies[CSRF_TOKEN_COOKIE] ?? '',
    };
  });

  afterAll(async () => {
    if (app) await app.close();
    process.env.DB_NAME = prevDbName;
  });

  it('enforces maxOwners capacity, duplicate code validation, leading zeros, shed preservation, reassignment, and edit rules', async () => {
    const leadingZeroCode = `001${suffix.slice(-4)}`.toUpperCase();

    // 1. Create farm with maxOwners = 2 and leading zeros in code
    const createFarmRes = await request(app.getHttpServer())
      .post('/api/v1/platform/farms')
      .set(adminHeaders)
      .send({
        name: `Chaudhry Farm ${suffix}`,
        code: leadingZeroCode,
        maxOwners: 2,
        isActive: true,
      })
      .expect(201);

    const farmId = createFarmRes.body.id as string;
    expect(createFarmRes.body.code).toBe(leadingZeroCode);
    expect(createFarmRes.body.maxOwners).toBe(2);
    expect(createFarmRes.body.assignedOwnersCount).toBe(0);
    expect(createFarmRes.body.availableOwnerSlots).toBe(2);

    // 2. Duplicate farm code rejected with clear message
    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/platform/farms')
      .set(adminHeaders)
      .send({
        name: `Gujjar Farm ${suffix}`,
        code: leadingZeroCode,
        maxOwners: 1,
      })
      .expect(409);
    expect(dupRes.body.message).toContain(
      `Farm code "${leadingZeroCode}" already exists. Please enter a unique farm code.`,
    );

    // Add 2 sheds to verify Farm -> Multiple Sheds preservation across farm edits
    await dataSource.manager.save(ShedEntity, [
      { farmId, name: `Shed A ${suffix}`, isActive: true },
      { farmId, name: `Shed B ${suffix}`, isActive: true },
    ]);

    // 3. Assign first owner -> 1/2 assigned
    const o1Res = await request(app.getHttpServer())
      .post(`/api/v1/platform/farms/${farmId}/owners`)
      .set(adminHeaders)
      .send({
        fullName: 'Owner One',
        username: `cap_o1_${suffix}`,
        password: 'ValidPassword123!',
      })
      .expect(201);
    const owner1UserId = o1Res.body.userId as string;

    // 4. Assign second owner -> 2/2 assigned (full)
    await request(app.getHttpServer())
      .post(`/api/v1/platform/farms/${farmId}/owners`)
      .set(adminHeaders)
      .send({
        fullName: 'Owner Two',
        username: `cap_o2_${suffix}`,
        password: 'ValidPassword123!',
      })
      .expect(201);

    // Verify farm list reflects 2 of 2 assigned, 0 available slots, 2 sheds
    const farmsList1 = await request(app.getHttpServer())
      .get('/api/v1/platform/farms')
      .set(adminHeaders)
      .expect(200);
    const f1 = farmsList1.body.find((f: { id: string }) => f.id === farmId);
    expect(f1.assignedOwnersCount).toBe(2);
    expect(f1.availableOwnerSlots).toBe(0);
    expect(f1.shedCount).toBe(2);

    // 5. Third owner rejected (capacity full)
    await request(app.getHttpServer())
      .post(`/api/v1/platform/farms/${farmId}/owners`)
      .set(adminHeaders)
      .send({
        fullName: 'Owner Three',
        username: `cap_o3_${suffix}`,
        password: 'ValidPassword123!',
      })
      .expect(409);

    // 6. Duplicate owner-farm assignment rejected
    await request(app.getHttpServer())
      .post(`/api/v1/platform/farms/${farmId}/assign-owner`)
      .set(adminHeaders)
      .send({ userId: owner1UserId })
      .expect(409);

    // 7. Attempt to reduce maxOwners below assigned count (2 -> 1) -> rejected (400)
    await request(app.getHttpServer())
      .patch(`/api/v1/platform/farms/${farmId}`)
      .set(adminHeaders)
      .send({
        name: `Chaudhry Farm Updated ${suffix}`,
        code: leadingZeroCode,
        maxOwners: 1,
        isActive: true,
      })
      .expect(400);

    // 8. Editing existing active owner on same farm does NOT consume an extra slot
    await request(app.getHttpServer())
      .patch(`/api/v1/platform/farms/${farmId}/owners/${owner1UserId}`)
      .set(adminHeaders)
      .send({ isActive: true, targetFarmId: farmId })
      .expect(200);

    // 9. Create second farm and reassign owner1 -> releases slot on farm1!
    const farm2Res = await request(app.getHttpServer())
      .post('/api/v1/platform/farms')
      .set(adminHeaders)
      .send({
        name: `Second Farm ${suffix}`,
        code: `002${suffix.slice(-4)}`.toUpperCase(),
        maxOwners: 2,
        isActive: true,
      })
      .expect(201);
    const farm2Id = farm2Res.body.id as string;

    await request(app.getHttpServer())
      .patch(`/api/v1/platform/farms/${farmId}/owners/${owner1UserId}`)
      .set(adminHeaders)
      .send({ isActive: true, targetFarmId: farm2Id })
      .expect(200);

    const farmsList2 = await request(app.getHttpServer())
      .get('/api/v1/platform/farms')
      .set(adminHeaders)
      .expect(200);
    const f1After = farmsList2.body.find((f: { id: string }) => f.id === farmId);
    const f2After = farmsList2.body.find((f: { id: string }) => f.id === farm2Id);
    expect(f1After.assignedOwnersCount).toBe(1);
    expect(f1After.availableOwnerSlots).toBe(1);
    expect(f2After.assignedOwnersCount).toBe(1);
    expect(f2After.availableOwnerSlots).toBe(1);

    // 10. Now reducing farm1 maxOwners to 1 succeeds, and sheds remain intact!
    await request(app.getHttpServer())
      .patch(`/api/v1/platform/farms/${farmId}`)
      .set(adminHeaders)
      .send({
        name: `Chaudhry Farm Renamed ${suffix}`,
        code: leadingZeroCode,
        maxOwners: 1,
        isActive: true,
      })
      .expect(200);

    const shedsAfter = await dataSource.manager.find(ShedEntity, {
      where: { farmId },
    });
    expect(shedsAfter.length).toBe(2);

    // 11. Inactive farm rejects new owner assignment (400)
    const inactiveFarmRes = await request(app.getHttpServer())
      .post('/api/v1/platform/farms')
      .set(adminHeaders)
      .send({
        name: `Inactive Farm ${suffix}`,
        code: `003${suffix.slice(-4)}`.toUpperCase(),
        maxOwners: 2,
        isActive: false,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/platform/farms/${inactiveFarmRes.body.id}/owners`)
      .set(adminHeaders)
      .send({
        fullName: 'Inactive Attempt',
        username: `cap_inact_${suffix}`,
        password: 'ValidPassword123!',
      })
      .expect(400);
  });

  it('prevents concurrent owner assignments from exceeding maxOwners capacity', async () => {
    const concFarmRes = await request(app.getHttpServer())
      .post('/api/v1/platform/farms')
      .set(adminHeaders)
      .send({
        name: `Concurrent Farm ${suffix}`,
        code: `009${suffix.slice(-4)}`.toUpperCase(),
        maxOwners: 1,
        isActive: true,
      })
      .expect(201);
    const concFarmId = concFarmRes.body.id as string;

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/platform/farms/${concFarmId}/owners`)
        .set(adminHeaders)
        .send({
          fullName: 'Concurrent One',
          username: `cap_c1_${suffix}`,
          password: 'ValidPassword123!',
        }),
      request(app.getHttpServer())
        .post(`/api/v1/platform/farms/${concFarmId}/owners`)
        .set(adminHeaders)
        .send({
          fullName: 'Concurrent Two',
          username: `cap_c2_${suffix}`,
          password: 'ValidPassword123!',
        }),
    ]);

    const statuses = [r1.status, r2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });
});
