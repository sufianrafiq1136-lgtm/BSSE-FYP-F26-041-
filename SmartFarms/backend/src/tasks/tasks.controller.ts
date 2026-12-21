import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { RequirePermissions } from '../auth/decorators/auth.decorators';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { Permission } from '../auth/rbac/permissions';
import {
  CreateWorkerTaskDto,
  ToggleTaskOccurrenceDto,
  UpdateWorkerTaskDto,
  WorkerTasksQueryDto,
} from './tasks.dto';
import { TasksService, type TaskActor } from './tasks.service';

@Controller('farms/:farmId')
@UseGuards(FarmScopeGuard, RbacGuard)
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  private getActor(req: AuthenticatedRequest): TaskActor {
    const user = req.user!;
    const role = req.farmContext?.membership.role ?? user.platformRole;
    return {
      id: user.id,
      name: user.fullName || user.username,
      role,
    };
  }

  /**
   * Owner & Manager: inspect a specific worker's tasks, summary, history, and activity log.
   */
  @Get('workers/:workerId/tasks')
  @RequirePermissions(Permission.FARM_MEMBERS_MANAGE_WORKERS)
  getWorkerTasks(
    @Param('farmId') farmId: string,
    @Param('workerId') workerId: string,
    @Query() query: WorkerTasksQueryDto,
  ) {
    return this.tasksService.getWorkerTasksWorkspace(farmId, workerId, query);
  }

  /**
   * Owner & Manager: assign a new task to a specific worker in this farm.
   */
  @Post('workers/:workerId/tasks')
  @UseGuards(CsrfGuard)
  @RequirePermissions(Permission.FARM_MEMBERS_MANAGE_WORKERS)
  createWorkerTask(
    @Param('farmId') farmId: string,
    @Param('workerId') workerId: string,
    @Body() dto: CreateWorkerTaskDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.createTask(
      farmId,
      workerId,
      dto,
      this.getActor(req),
    );
  }

  /**
   * Owner & Manager: edit an existing task (title, description, shed, schedule, priority, active state).
   */
  @Patch('tasks/:taskId')
  @UseGuards(CsrfGuard)
  @RequirePermissions(Permission.FARM_MEMBERS_MANAGE_WORKERS)
  updateTask(
    @Param('farmId') farmId: string,
    @Param('taskId') taskId: string,
    @Body() dto: UpdateWorkerTaskDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.updateTask(
      farmId,
      taskId,
      dto,
      this.getActor(req),
    );
  }

  /**
   * Owner & Manager: deactivate a task while preserving permanent historical records.
   */
  @Delete('tasks/:taskId')
  @UseGuards(CsrfGuard)
  @RequirePermissions(Permission.FARM_MEMBERS_MANAGE_WORKERS)
  deactivateTask(
    @Param('farmId') farmId: string,
    @Param('taskId') taskId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.deactivateTask(farmId, taskId, this.getActor(req));
  }

  /**
   * Worker (verified on-site controller channel only): view own assigned tasks.
   */
  @Get('my-tasks')
  @RequirePermissions(Permission.WORKER_TASKS_SELF)
  getMyTasks(
    @Param('farmId') farmId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.getMyTasks(farmId, req.user!.id);
  }

  /**
   * Worker (verified on-site controller channel only): check or uncheck own current task occurrence.
   */
  @Post('my-tasks/:occurrenceId/toggle')
  @UseGuards(CsrfGuard)
  @RequirePermissions(Permission.WORKER_TASKS_SELF)
  toggleMyTask(
    @Param('farmId') farmId: string,
    @Param('occurrenceId') occurrenceId: string,
    @Body() dto: ToggleTaskOccurrenceDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.tasksService.toggleMyTaskOccurrence(
      farmId,
      req.user!.id,
      occurrenceId,
      dto.completed,
      this.getActor(req),
    );
  }
}
