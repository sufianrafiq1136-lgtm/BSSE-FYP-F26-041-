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
import { TasksService } from '../src/tasks/tasks.service';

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

describe('Worker Task Management & Recurring Cycles (e2e)', () => {
  const testDbName = process.env.TEST_DB_NAME || 'SmartFarms_test_db';
  const prevDbName = process.env.DB_NAME;

  let app: INestApplication<App>;
  let dataSource: DataSource;
  let tasksService: TasksService;

  let ownerHeaders: Record<string, string>;
  let managerHeaders: Record<string, string>;
  let otherOwnerHeaders: Record<string, string>;
  let workerAHeaders: Record<string, string>;
  let workerBHeaders: Record<string, string>;

  let farmId: string;
  let shedId: string;
  let workerAId: string;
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

    dataSource = moduleFixture.get(DataSource);
    tasksService = moduleFixture.get(TasksService);
    expect(dataSource.options.database).toBe(testDbName);

    const userRepo = dataSource.getRepository(UserEntity);
    const farmRepo = dataSource.getRepository(FarmEntity);
    const membershipRepo = dataSource.getRepository(FarmMembershipEntity);
    const shedRepo = dataSource.getRepository(ShedEntity);

    const [owner, manager, workerA, workerB, otherOwner] = await userRepo.save([
      userRepo.create({
        username: `task_owner_${suffix}`,
        fullName: 'Task Farm Owner',
        passwordHash: 'fast:TestPass123!',
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
      userRepo.create({
        username: `task_mgr_${suffix}`,
        fullName: 'Task Farm Manager',
        passwordHash: 'fast:TestPass123!',
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
      userRepo.create({
        username: `arif_${suffix}`,
        fullName: 'Arif Worker',
        passwordHash: 'fast:TestPass123!',
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
      userRepo.create({
        username: `ahmed_${suffix}`,
        fullName: 'Ahmed Worker',
        passwordHash: 'fast:TestPass123!',
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
      userRepo.create({
        username: `other_owner_${suffix}`,
        fullName: 'Other Farm Owner',
        passwordHash: 'fast:TestPass123!',
        platformRole: PlatformRole.NONE,
        status: UserStatus.ACTIVE,
        mustChangePassword: false,
      }),
    ]);

    workerAId = workerA.id;

    const [farmA, farmB] = await farmRepo.save([
      farmRepo.create({
        name: `Task Test Farm ${suffix}`,
        code: `TTF-${suffix}`,
        maxOwners: 2,
        isActive: true,
      }),
      farmRepo.create({
        name: `Other Task Farm ${suffix}`,
        code: `OTF-${suffix}`,
        maxOwners: 1,
        isActive: true,
      }),
    ]);
    farmId = farmA.id;

    const shed = await shedRepo.save(
      shedRepo.create({
        farmId: farmA.id,
        name: 'Shed 01',
        isActive: true,
      }),
    );
    shedId = shed.id;

    await membershipRepo.save([
      membershipRepo.create({
        userId: owner.id,
        farmId: farmA.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: manager.id,
        farmId: farmA.id,
        role: FarmRole.FARM_MANAGER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: workerA.id,
        farmId: farmA.id,
        role: FarmRole.FARM_WORKER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: workerB.id,
        farmId: farmA.id,
        role: FarmRole.FARM_WORKER,
        isActive: true,
      }),
      membershipRepo.create({
        userId: otherOwner.id,
        farmId: farmB.id,
        role: FarmRole.FARM_OWNER,
        isActive: true,
      }),
    ]);

    const loginCookieHeaders = async (username: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ identifier: username, password: 'TestPass123!' })
        .expect(200);
      const cookies = parseCookies(res);
      const cookieHeader = Object.entries(cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
      return {
        Cookie: cookieHeader,
        [CSRF_HEADER]: cookies[CSRF_TOKEN_COOKIE],
        Origin: 'http://localhost:3000',
      };
    };

    ownerHeaders = await loginCookieHeaders(`task_owner_${suffix}`);
    managerHeaders = await loginCookieHeaders(`task_mgr_${suffix}`);
    otherOwnerHeaders = await loginCookieHeaders(`other_owner_${suffix}`);

    // Register an active controller on farmA so workers can authenticate via on-site controller channel
    const ctrlRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/devices`)
      .set(ownerHeaders)
      .send({
        shedId,
        deviceIdentifier: `ctrl-task-${suffix}`,
        controllerMode: 'physical',
      })
      .expect(201);

    const { deviceIdentifier, deviceKey } = ctrlRes.body as {
      deviceIdentifier: string;
      deviceKey: string;
    };

    const loginWorker = async (username: string) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/controller/login')
        .set({
          'X-Device-Id': deviceIdentifier,
          'X-Device-Key': deviceKey,
        })
        .send({ username, password: 'TestPass123!' })
        .expect(200);
      return {
        Authorization: `Bearer ${(res.body as { accessToken: string }).accessToken}`,
        'X-Device-Id': deviceIdentifier,
        'X-Device-Key': deviceKey,
      };
    };

    workerAHeaders = await loginWorker(`arif_${suffix}`);
    workerBHeaders = await loginWorker(`ahmed_${suffix}`);
  });

  afterAll(async () => {
    if (app) await app.close();
    if (prevDbName === undefined) delete process.env.DB_NAME;
    else process.env.DB_NAME = prevDbName;
  });

  it('assigns daily, weekly, and one-time tasks, enforces worker isolation, logs check/uncheck history, and rolls over recurring cycles without losing history', async () => {
    // 1. Manager assigns 4 tasks to Arif (example scenario)
    const dailyRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(managerHeaders)
      .send({
        title: 'Check water supply',
        description: 'Inspect nipple drinkers in Shed 01',
        shedId,
        frequency: 'daily',
        startDate: '2026-12-21',
        scheduledTime: '08:00',
        priority: 'high',
      })
      .expect(201);

    const weeklyRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(ownerHeaders)
      .send({
        title: 'Clean ventilation fans',
        shedId,
        frequency: 'weekly',
        startDate: '2026-12-21',
        scheduledTime: '09:00',
        priority: 'medium',
      })
      .expect(201);

    const oneTimeRes = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(ownerHeaders)
      .send({
        title: 'Replace damaged light',
        shedId,
        frequency: 'one_time',
        startDate: '2026-12-21',
        dueDate: '2026-12-22',
        scheduledTime: '14:00',
        priority: 'high',
      })
      .expect(201);

    const dailyOccId = dailyRes.body.currentOccurrence.id as string;
    const weeklyOccId = weeklyRes.body.currentOccurrence.id as string;
    const oneTimeOccId = oneTimeRes.body.currentOccurrence.id as string;
    const oneTimeTaskId = oneTimeRes.body.id as string;

    // 2. Independent worker lists: Ahmed sees 0 tasks; Arif sees 3 tasks
    const ahmedTasks = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/my-tasks`)
      .set(workerBHeaders)
      .expect(200);
    expect(ahmedTasks.body.tasks).toHaveLength(0);

    const arifTasks = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/my-tasks`)
      .set(workerAHeaders)
      .expect(200);
    expect(arifTasks.body.tasks).toHaveLength(3);

    // Ahmed cannot toggle Arif's task occurrence (404)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${dailyOccId}/toggle`)
      .set(workerBHeaders)
      .send({ completed: true })
      .expect(404);

    // 3. Arif checks all 3 tasks -> backend records server timestamps
    const checkDaily = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${dailyOccId}/toggle`)
      .set(workerAHeaders)
      .send({ completed: true })
      .expect(201);
    expect(checkDaily.body.isCompleted).toBe(true);
    expect(checkDaily.body.completedAt).toBeTruthy();

    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${weeklyOccId}/toggle`)
      .set(workerAHeaders)
      .send({ completed: true })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${oneTimeOccId}/toggle`)
      .set(workerAHeaders)
      .send({ completed: true })
      .expect(201);

    // 4. Arif unchecks daily task -> returns to pending/overdue, preserves prior 'checked' log and adds 'unchecked' log
    const uncheckDaily = await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${dailyOccId}/toggle`)
      .set(workerAHeaders)
      .send({ completed: false })
      .expect(201);
    expect(uncheckDaily.body.isCompleted).toBe(false);
    expect(uncheckDaily.body.completedAt).toBeNull();

    // Re-check daily task so it is completed before rollover test
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/my-tasks/${dailyOccId}/toggle`)
      .set(workerAHeaders)
      .send({ completed: true })
      .expect(201);

    // Manager inspects Arif's workspace -> 100% completed, permanent activity history contains checked + unchecked + checked
    const mgrView = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(managerHeaders)
      .expect(200);
    expect(mgrView.body.summary.totalCurrent).toBe(3);
    expect(mgrView.body.summary.completed).toBe(3);
    expect(mgrView.body.summary.completionPercentage).toBe(100);

    const dailyLogs = (
      mgrView.body.activityHistory as Array<{ taskId: string; action: string }>
    ).filter((l) => l.taskId === dailyRes.body.id);
    expect(dailyLogs.map((l) => l.action)).toEqual(
      expect.arrayContaining(['created', 'checked', 'unchecked']),
    );
    expect(dailyLogs.filter((l) => l.action === 'checked').length).toBe(2);

    // 5. Worker editing restrictions: Arif cannot create, edit, or deactivate tasks (403)
    await request(app.getHttpServer())
      .post(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(workerAHeaders)
      .send({
        title: 'Unauthorized task',
        frequency: 'daily',
        startDate: '2026-12-21',
        scheduledTime: '11:00',
        priority: 'low',
      })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmId}/tasks/${oneTimeTaskId}`)
      .set(workerAHeaders)
      .send({ title: 'Hacked title' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/farms/${farmId}/tasks/${oneTimeTaskId}`)
      .set(workerAHeaders)
      .expect(403);

    // 6. Cross-farm isolation: Other farm owner receives 404
    await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(otherOwnerHeaders)
      .expect(404);

    // 7. Recurring rollover simulation (next week Monday 2026-12-28 08:30 PKT):
    // Daily and Weekly become unchecked new occurrences; One-Time stays completed; previous completed cycles preserved in historicalOccurrences!
    const nextMonday = new Date('2026-12-28T03:30:00.000Z');
    const rolledWorkspace = await tasksService.getWorkerTasksWorkspace(
      farmId,
      workerAId,
      {},
      nextMonday,
    );

    const rolledDaily = rolledWorkspace.currentTasks.find(
      (t) => t.id === dailyRes.body.id,
    );
    const rolledWeekly = rolledWorkspace.currentTasks.find(
      (t) => t.id === weeklyRes.body.id,
    );
    const rolledOneTime = rolledWorkspace.currentTasks.find(
      (t) => t.id === oneTimeTaskId,
    );

    expect(rolledDaily?.currentOccurrence?.isCompleted).toBe(false);
    expect(rolledDaily?.currentOccurrence?.cycleKey).toBe('2026-12-28');
    expect(rolledWeekly?.currentOccurrence?.isCompleted).toBe(false);
    expect(rolledWeekly?.currentOccurrence?.cycleKey).toBe('week:2026-12-28');
    expect(rolledOneTime?.currentOccurrence?.isCompleted).toBe(true);
    expect(rolledOneTime?.currentOccurrence?.cycleKey).toBe('once');

    // Previous completed daily & weekly occurrences preserved in historicalOccurrences
    expect(rolledWorkspace.historicalOccurrences.length).toBeGreaterThanOrEqual(
      2,
    );
    expect(
      rolledWorkspace.historicalOccurrences.every((h) => h.isCompleted),
    ).toBe(true);

    // 8. Owner edits and deactivates the one-time task while preserving history
    await request(app.getHttpServer())
      .patch(`/api/v1/farms/${farmId}/tasks/${oneTimeTaskId}`)
      .set(ownerHeaders)
      .send({ title: 'Replace damaged LED light', priority: 'medium' })
      .expect(200);

    await request(app.getHttpServer())
      .delete(`/api/v1/farms/${farmId}/tasks/${oneTimeTaskId}`)
      .set(ownerHeaders)
      .expect(200);

    const afterDeactivate = await request(app.getHttpServer())
      .get(`/api/v1/farms/${farmId}/workers/${workerAId}/tasks`)
      .set(ownerHeaders)
      .expect(200);
    expect(afterDeactivate.body.inactiveTasks).toHaveLength(1);
    expect(afterDeactivate.body.inactiveTasks[0].title).toBe(
      'Replace damaged LED light',
    );
    expect(
      (
        afterDeactivate.body.activityHistory as Array<{
          taskId: string;
          action: string;
        }>
      ).some(
        (l) => l.taskId === oneTimeTaskId && l.action === 'deactivated',
      ),
    ).toBe(true);
  });
});
