import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  FarmEntity,
  FarmMembershipEntity,
  FarmRole,
  ShedEntity,
  UserEntity,
} from '../database/entities';
import {
  computeCurrentCycle,
  computeOccurrenceStatus,
  DEFAULT_TASK_TIMEZONE,
  type TaskOccurrenceStatus,
} from './task-schedule';
import type {
  CreateWorkerTaskDto,
  UpdateWorkerTaskDto,
  WorkerTasksQueryDto,
} from './tasks.dto';
import {
  WorkerTaskActivityLogEntity,
  WorkerTaskEntity,
  WorkerTaskOccurrenceEntity,
  type TaskActivityAction,
} from './tasks.entities';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface TaskActor {
  id: string;
  name: string;
  role: string;
}

export interface TaskSummaryMetrics {
  totalCurrent: number;
  completed: number;
  pending: number;
  overdue: number;
  completionPercentage: number;
}

export interface SerializedTaskItem {
  id: string;
  farmId: string;
  farmName: string;
  shedId: string | null;
  shedName: string | null;
  workerId: string;
  workerName: string;
  title: string;
  description: string | null;
  frequency: WorkerTaskEntity['frequency'];
  priority: WorkerTaskEntity['priority'];
  startDate: string;
  scheduledTime: string;
  dueDate: string | null;
  timezone: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  currentOccurrence: {
    id: string;
    cycleKey: string;
    cycleLabel: string;
    scheduledDate: string;
    scheduledAt: string;
    dueAt: string;
    isCompleted: boolean;
    completedAt: string | null;
    status: TaskOccurrenceStatus;
  } | null;
}

export interface SerializedHistoricalOccurrence {
  id: string;
  taskId: string;
  taskTitle: string;
  frequency: WorkerTaskEntity['frequency'];
  priority: WorkerTaskEntity['priority'];
  cycleKey: string;
  cycleLabel: string;
  scheduledDate: string;
  scheduledAt: string;
  dueAt: string;
  isCompleted: boolean;
  completedAt: string | null;
  status: TaskOccurrenceStatus;
}

export interface SerializedActivityLog {
  id: string;
  taskId: string;
  taskTitle: string;
  occurrenceId: string | null;
  workerId: string;
  workerName: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: TaskActivityAction;
  cycleKey: string | null;
  cycleLabel: string | null;
  scheduledAt: string | null;
  actionAt: string;
  details: Record<string, unknown> | null;
}

export interface WorkerTasksWorkspaceResponse {
  worker: {
    id: string;
    name: string;
    username: string;
    farmId: string;
    farmName: string;
    isActive: boolean;
  };
  timezone: string;
  summary: TaskSummaryMetrics;
  currentTasks: SerializedTaskItem[];
  inactiveTasks: SerializedTaskItem[];
  historicalOccurrences: SerializedHistoricalOccurrence[];
  activityHistory: SerializedActivityLog[];
  sheds: Array<{ id: string; name: string; isActive: boolean }>;
}

export interface MyTasksResponse {
  farmId: string;
  farmName: string;
  workerId: string;
  workerName: string;
  timezone: string;
  summary: TaskSummaryMetrics;
  tasks: SerializedTaskItem[];
}

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(WorkerTaskEntity)
    private readonly taskRepo: Repository<WorkerTaskEntity>,
    @InjectRepository(WorkerTaskOccurrenceEntity)
    private readonly occurrenceRepo: Repository<WorkerTaskOccurrenceEntity>,
    @InjectRepository(WorkerTaskActivityLogEntity)
    private readonly activityRepo: Repository<WorkerTaskActivityLogEntity>,
    @InjectRepository(FarmMembershipEntity)
    private readonly membershipRepo: Repository<FarmMembershipEntity>,
    @InjectRepository(FarmEntity)
    private readonly farmRepo: Repository<FarmEntity>,
    @InjectRepository(ShedEntity)
    private readonly shedRepo: Repository<ShedEntity>,
    @InjectRepository(UserEntity)
    private readonly userRepo: Repository<UserEntity>,
  ) {}

  private assertUuid(value: string, label: string): void {
    if (!UUID_REGEX.test(value)) {
      throw new NotFoundException(`${label} not found.`);
    }
  }

  private async verifyWorkerInFarm(
    farmId: string,
    workerId: string,
  ): Promise<{ user: UserEntity; membership: FarmMembershipEntity; farm: FarmEntity }> {
    this.assertUuid(workerId, 'Worker');
    const farm = await this.farmRepo.findOne({ where: { id: farmId } });
    if (!farm) {
      throw new NotFoundException('Farm resource not found.');
    }

    const membership = await this.membershipRepo.findOne({
      where: {
        farmId,
        userId: workerId,
        role: FarmRole.FARM_WORKER,
      },
      relations: { user: true },
    });
    if (!membership || !membership.user) {
      throw new NotFoundException('Worker not found in this farm.');
    }

    return { user: membership.user, membership, farm };
  }

  private async verifyOptionalShedInFarm(
    farmId: string,
    shedId: string | null | undefined,
  ): Promise<ShedEntity | null> {
    if (!shedId) {
      return null;
    }
    this.assertUuid(shedId, 'Shed');
    const shed = await this.shedRepo.findOne({ where: { id: shedId, farmId } });
    if (!shed) {
      throw new BadRequestException('Selected shed does not belong to this farm.');
    }
    return shed;
  }

  /**
   * Ensures every active task has its current cycle occurrence in PostgreSQL.
   * Uses INSERT ... ON CONFLICT (task_id, cycle_key) DO NOTHING so it is
   * idempotent, race-safe, and immune to server restarts.
   */
  async ensureCurrentOccurrences(
    activeTasks: WorkerTaskEntity[],
    now: Date = new Date(),
  ): Promise<Map<string, WorkerTaskOccurrenceEntity>> {
    const result = new Map<string, WorkerTaskOccurrenceEntity>();
    if (activeTasks.length === 0) {
      return result;
    }

    const desired = activeTasks.map((task) => ({
      task,
      cycle: computeCurrentCycle(task, now),
    }));

    for (const { task, cycle } of desired) {
      await this.occurrenceRepo
        .createQueryBuilder()
        .insert()
        .into(WorkerTaskOccurrenceEntity)
        .values({
          taskId: task.id,
          farmId: task.farmId,
          workerId: task.workerId,
          cycleKey: cycle.cycleKey,
          cycleLabel: cycle.cycleLabel,
          scheduledDate: cycle.scheduledDate,
          scheduledAt: cycle.scheduledAt,
          dueAt: cycle.dueAt,
          isCompleted: false,
          completedAt: null,
          completedById: null,
        })
        .orIgnore()
        .execute();
    }

    const taskIds = activeTasks.map((t) => t.id);
    const cycleKeys = Array.from(new Set(desired.map((d) => d.cycle.cycleKey)));
    const rows = await this.occurrenceRepo.find({
      where: {
        taskId: In(taskIds),
        cycleKey: In(cycleKeys),
      },
    });

    const desiredKeyByTask = new Map(desired.map((d) => [d.task.id, d.cycle.cycleKey]));
    for (const row of rows) {
      if (desiredKeyByTask.get(row.taskId) === row.cycleKey) {
        result.set(row.taskId, row);
      }
    }

    return result;
  }

  private buildSummary(items: SerializedTaskItem[]): TaskSummaryMetrics {
    const totalCurrent = items.length;
    let completed = 0;
    let pending = 0;
    let overdue = 0;

    for (const item of items) {
      const st = item.currentOccurrence?.status ?? 'pending';
      if (st === 'completed') completed += 1;
      else if (st === 'overdue') overdue += 1;
      else pending += 1;
    }

    const completionPercentage =
      totalCurrent === 0 ? 0 : Math.round((completed / totalCurrent) * 100);

    return {
      totalCurrent,
      completed,
      pending,
      overdue,
      completionPercentage,
    };
  }

  private serializeTask(
    task: WorkerTaskEntity,
    farmName: string,
    workerName: string,
    shedNameById: Map<string, string>,
    occurrence: WorkerTaskOccurrenceEntity | null,
    now: Date,
  ): SerializedTaskItem {
    return {
      id: task.id,
      farmId: task.farmId,
      farmName,
      shedId: task.shedId,
      shedName: task.shedId ? (shedNameById.get(task.shedId) ?? null) : null,
      workerId: task.workerId,
      workerName,
      title: task.title,
      description: task.description,
      frequency: task.frequency,
      priority: task.priority,
      startDate: task.startDate,
      scheduledTime: task.scheduledTime,
      dueDate: task.dueDate,
      timezone: task.timezone,
      isActive: task.isActive,
      createdAt: task.createdAt.toISOString(),
      updatedAt: task.updatedAt.toISOString(),
      currentOccurrence: occurrence
        ? {
            id: occurrence.id,
            cycleKey: occurrence.cycleKey,
            cycleLabel: occurrence.cycleLabel,
            scheduledDate: occurrence.scheduledDate,
            scheduledAt: occurrence.scheduledAt.toISOString(),
            dueAt: occurrence.dueAt.toISOString(),
            isCompleted: occurrence.isCompleted,
            completedAt: occurrence.completedAt
              ? occurrence.completedAt.toISOString()
              : null,
            status: computeOccurrenceStatus(occurrence, now),
          }
        : null,
    };
  }

  async getWorkerTasksWorkspace(
    farmId: string,
    workerId: string,
    query: WorkerTasksQueryDto = {},
    now: Date = new Date(),
  ): Promise<WorkerTasksWorkspaceResponse> {
    const { user, membership, farm } = await this.verifyWorkerInFarm(
      farmId,
      workerId,
    );

    const [allTasks, farmSheds] = await Promise.all([
      this.taskRepo.find({
        where: { farmId, workerId },
        order: { createdAt: 'DESC' },
      }),
      this.shedRepo.find({
        where: { farmId },
        order: { name: 'ASC' },
      }),
    ]);

    const shedNameById = new Map(farmSheds.map((s) => [s.id, s.name]));
    const activeTasks = allTasks.filter((t) => t.isActive);
    const inactiveTasksRaw = allTasks.filter((t) => !t.isActive);

    const currentOccMap = await this.ensureCurrentOccurrences(activeTasks, now);

    const allCurrentSerialized = activeTasks.map((t) =>
      this.serializeTask(
        t,
        farm.name,
        user.fullName,
        shedNameById,
        currentOccMap.get(t.id) ?? null,
        now,
      ),
    );

    const summary = this.buildSummary(allCurrentSerialized);

    // Apply optional filters to displayed current tasks
    const filteredCurrent = allCurrentSerialized.filter((item) => {
      if (
        query.status &&
        query.status !== 'all' &&
        item.currentOccurrence?.status !== query.status
      ) {
        return false;
      }
      if (
        query.priority &&
        query.priority !== 'all' &&
        item.priority !== query.priority
      ) {
        return false;
      }
      if (
        query.frequency &&
        query.frequency !== 'all' &&
        item.frequency !== query.frequency
      ) {
        return false;
      }
      if (query.date) {
        const occDate = item.currentOccurrence?.scheduledDate ?? item.startDate;
        if (occDate !== query.date) {
          return false;
        }
      }
      return true;
    });

    const inactiveSerialized = inactiveTasksRaw.map((t) =>
      this.serializeTask(t, farm.name, user.fullName, shedNameById, null, now),
    );

    const currentOccIds = new Set(
      Array.from(currentOccMap.values()).map((o) => o.id),
    );
    const taskById = new Map(allTasks.map((t) => [t.id, t]));

    const allOccurrences = await this.occurrenceRepo.find({
      where: { farmId, workerId },
      order: { scheduledDate: 'DESC', createdAt: 'DESC' },
      take: 200,
    });

    const historicalOccurrences: SerializedHistoricalOccurrence[] = allOccurrences
      .filter((o) => !currentOccIds.has(o.id))
      .map((o) => {
        const task = taskById.get(o.taskId);
        return {
          id: o.id,
          taskId: o.taskId,
          taskTitle: task?.title ?? 'Task',
          frequency: task?.frequency ?? 'one_time',
          priority: task?.priority ?? 'medium',
          cycleKey: o.cycleKey,
          cycleLabel: o.cycleLabel,
          scheduledDate: o.scheduledDate,
          scheduledAt: o.scheduledAt.toISOString(),
          dueAt: o.dueAt.toISOString(),
          isCompleted: o.isCompleted,
          completedAt: o.completedAt ? o.completedAt.toISOString() : null,
          status: computeOccurrenceStatus(o, now),
        };
      })
      .filter((h) => {
        if (query.date && h.scheduledDate !== query.date) return false;
        if (query.priority && query.priority !== 'all' && h.priority !== query.priority) return false;
        if (query.frequency && query.frequency !== 'all' && h.frequency !== query.frequency) return false;
        if (query.status && query.status !== 'all' && h.status !== query.status) return false;
        return true;
      });

    const logs = await this.activityRepo.find({
      where: { farmId, workerId },
      order: { actionAt: 'DESC' },
      take: 200,
    });

    const activityHistory: SerializedActivityLog[] = logs.map((l) => ({
      id: l.id,
      taskId: l.taskId,
      taskTitle: taskById.get(l.taskId)?.title ?? 'Task',
      occurrenceId: l.occurrenceId,
      workerId: l.workerId,
      workerName: user.fullName,
      actorId: l.actorId,
      actorName: l.actorName,
      actorRole: l.actorRole,
      action: l.action,
      cycleKey: l.cycleKey,
      cycleLabel: l.cycleLabel,
      scheduledAt: l.scheduledAt ? l.scheduledAt.toISOString() : null,
      actionAt: l.actionAt.toISOString(),
      details: l.details,
    }));

    return {
      worker: {
        id: user.id,
        name: user.fullName,
        username: user.username,
        farmId: farm.id,
        farmName: farm.name,
        isActive: membership.isActive,
      },
      timezone: DEFAULT_TASK_TIMEZONE,
      summary,
      currentTasks: filteredCurrent,
      inactiveTasks: inactiveSerialized,
      historicalOccurrences,
      activityHistory,
      sheds: farmSheds.map((s) => ({
        id: s.id,
        name: s.name,
        isActive: s.isActive,
      })),
    };
  }

  async createTask(
    farmId: string,
    workerId: string,
    dto: CreateWorkerTaskDto,
    actor: TaskActor,
    now: Date = new Date(),
  ): Promise<SerializedTaskItem> {
    const { user, farm } = await this.verifyWorkerInFarm(farmId, workerId);
    const shed = await this.verifyOptionalShedInFarm(farmId, dto.shedId);

    if (dto.dueDate && dto.dueDate < dto.startDate) {
      throw new BadRequestException('Due date cannot be earlier than start date.');
    }

    const task = this.taskRepo.create({
      farmId,
      shedId: shed ? shed.id : null,
      workerId,
      createdById: actor.id,
      title: dto.title.trim(),
      description: dto.description?.trim() ? dto.description.trim() : null,
      frequency: dto.frequency,
      priority: dto.priority,
      startDate: dto.startDate,
      scheduledTime: dto.scheduledTime,
      dueDate: dto.frequency === 'one_time' ? (dto.dueDate ?? dto.startDate) : (dto.dueDate ?? null),
      timezone: DEFAULT_TASK_TIMEZONE,
      isActive: true,
    });

    const saved = await this.taskRepo.save(task);
    const occMap = await this.ensureCurrentOccurrences([saved], now);
    const occ = occMap.get(saved.id) ?? null;

    await this.activityRepo.save(
      this.activityRepo.create({
        taskId: saved.id,
        occurrenceId: occ?.id ?? null,
        farmId,
        workerId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: 'created',
        cycleKey: occ?.cycleKey ?? null,
        cycleLabel: occ?.cycleLabel ?? null,
        scheduledAt: occ?.scheduledAt ?? null,
        actionAt: now,
        details: {
          title: saved.title,
          frequency: saved.frequency,
          priority: saved.priority,
          scheduledTime: saved.scheduledTime,
        },
      }),
    );

    const shedNameById = new Map<string, string>();
    if (shed) shedNameById.set(shed.id, shed.name);

    return this.serializeTask(saved, farm.name, user.fullName, shedNameById, occ, now);
  }

  async updateTask(
    farmId: string,
    taskId: string,
    dto: UpdateWorkerTaskDto,
    actor: TaskActor,
    now: Date = new Date(),
  ): Promise<SerializedTaskItem> {
    this.assertUuid(taskId, 'Task');
    const task = await this.taskRepo.findOne({ where: { id: taskId, farmId } });
    if (!task) {
      throw new NotFoundException('Task not found.');
    }

    const [farm, worker] = await Promise.all([
      this.farmRepo.findOne({ where: { id: farmId } }),
      this.userRepo.findOne({ where: { id: task.workerId } }),
    ]);

    const wasActive = task.isActive;

    if (dto.shedId !== undefined) {
      const shed = await this.verifyOptionalShedInFarm(farmId, dto.shedId);
      task.shedId = shed ? shed.id : null;
    }
    if (dto.title !== undefined) task.title = dto.title.trim();
    if (dto.description !== undefined) {
      task.description = dto.description?.trim() ? dto.description.trim() : null;
    }
    if (dto.frequency !== undefined) task.frequency = dto.frequency;
    if (dto.priority !== undefined) task.priority = dto.priority;
    if (dto.startDate !== undefined) task.startDate = dto.startDate;
    if (dto.scheduledTime !== undefined) task.scheduledTime = dto.scheduledTime;
    if (dto.dueDate !== undefined) task.dueDate = dto.dueDate;
    if (dto.isActive !== undefined) task.isActive = dto.isActive;

    if (task.dueDate && task.dueDate < task.startDate) {
      throw new BadRequestException('Due date cannot be earlier than start date.');
    }

    const saved = await this.taskRepo.save(task);

    let occ: WorkerTaskOccurrenceEntity | null = null;
    if (saved.isActive) {
      const cycle = computeCurrentCycle(saved, now);
      const occMap = await this.ensureCurrentOccurrences([saved], now);
      occ = occMap.get(saved.id) ?? null;
      // Keep uncompleted current occurrence timestamps in sync if schedule changed
      if (occ && !occ.isCompleted) {
        occ.scheduledDate = cycle.scheduledDate;
        occ.scheduledAt = cycle.scheduledAt;
        occ.dueAt = cycle.dueAt;
        occ = await this.occurrenceRepo.save(occ);
      }
    }

    let action: TaskActivityAction = 'updated';
    if (wasActive && !saved.isActive) action = 'deactivated';
    else if (!wasActive && saved.isActive) action = 'reactivated';

    await this.activityRepo.save(
      this.activityRepo.create({
        taskId: saved.id,
        occurrenceId: occ?.id ?? null,
        farmId,
        workerId: saved.workerId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action,
        cycleKey: occ?.cycleKey ?? null,
        cycleLabel: occ?.cycleLabel ?? null,
        scheduledAt: occ?.scheduledAt ?? null,
        actionAt: now,
        details: {
          title: saved.title,
          frequency: saved.frequency,
          priority: saved.priority,
          isActive: saved.isActive,
        },
      }),
    );

    const shedNameById = new Map<string, string>();
    if (saved.shedId) {
      const shed = await this.shedRepo.findOne({ where: { id: saved.shedId } });
      if (shed) shedNameById.set(shed.id, shed.name);
    }

    return this.serializeTask(
      saved,
      farm?.name ?? 'Farm',
      worker?.fullName ?? 'Worker',
      shedNameById,
      occ,
      now,
    );
  }

  async deactivateTask(
    farmId: string,
    taskId: string,
    actor: TaskActor,
    now: Date = new Date(),
  ): Promise<{ id: string; isActive: boolean }> {
    const updated = await this.updateTask(
      farmId,
      taskId,
      { isActive: false },
      actor,
      now,
    );
    return { id: updated.id, isActive: updated.isActive };
  }

  async getMyTasks(
    farmId: string,
    workerId: string,
    now: Date = new Date(),
  ): Promise<MyTasksResponse> {
    const [farm, worker, activeTasks, farmSheds] = await Promise.all([
      this.farmRepo.findOne({ where: { id: farmId } }),
      this.userRepo.findOne({ where: { id: workerId } }),
      this.taskRepo.find({
        where: { farmId, workerId, isActive: true },
        order: { scheduledTime: 'ASC', createdAt: 'ASC' },
      }),
      this.shedRepo.find({ where: { farmId } }),
    ]);

    const shedNameById = new Map(farmSheds.map((s) => [s.id, s.name]));
    const occMap = await this.ensureCurrentOccurrences(activeTasks, now);

    const tasks = activeTasks.map((t) =>
      this.serializeTask(
        t,
        farm?.name ?? 'Farm',
        worker?.fullName ?? 'Worker',
        shedNameById,
        occMap.get(t.id) ?? null,
        now,
      ),
    );

    return {
      farmId,
      farmName: farm?.name ?? 'Farm',
      workerId,
      workerName: worker?.fullName ?? 'Worker',
      timezone: DEFAULT_TASK_TIMEZONE,
      summary: this.buildSummary(tasks),
      tasks,
    };
  }

  async toggleMyTaskOccurrence(
    farmId: string,
    workerId: string,
    occurrenceId: string,
    completed: boolean,
    actor: TaskActor,
    now: Date = new Date(),
  ): Promise<{
    occurrenceId: string;
    taskId: string;
    isCompleted: boolean;
    completedAt: string | null;
    status: TaskOccurrenceStatus;
    actionAt: string;
  }> {
    this.assertUuid(occurrenceId, 'Task occurrence');
    const occurrence = await this.occurrenceRepo.findOne({
      where: { id: occurrenceId, farmId, workerId },
      relations: { task: true },
    });

    if (!occurrence || !occurrence.task || !occurrence.task.isActive) {
      throw new NotFoundException('Active task occurrence not found.');
    }

    // Ensure worker is toggling the current active cycle (not historical cycles)
    const currentCycle = computeCurrentCycle(occurrence.task, now);
    if (occurrence.cycleKey !== currentCycle.cycleKey) {
      throw new BadRequestException(
        'Historical task occurrences cannot be modified.',
      );
    }

    occurrence.isCompleted = completed;
    occurrence.completedAt = completed ? now : null;
    occurrence.completedById = completed ? actor.id : null;
    const saved = await this.occurrenceRepo.save(occurrence);

    await this.activityRepo.save(
      this.activityRepo.create({
        taskId: occurrence.taskId,
        occurrenceId: saved.id,
        farmId,
        workerId,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        action: completed ? 'checked' : 'unchecked',
        cycleKey: saved.cycleKey,
        cycleLabel: saved.cycleLabel,
        scheduledAt: saved.scheduledAt,
        actionAt: now,
        details: {
          previousCompleted: !completed,
          newCompleted: completed,
        },
      }),
    );

    return {
      occurrenceId: saved.id,
      taskId: saved.taskId,
      isCompleted: saved.isCompleted,
      completedAt: saved.completedAt ? saved.completedAt.toISOString() : null,
      status: computeOccurrenceStatus(saved, now),
      actionAt: now.toISOString(),
    };
  }
}
