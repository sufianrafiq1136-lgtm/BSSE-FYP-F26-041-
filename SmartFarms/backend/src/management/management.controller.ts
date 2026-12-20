import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  CurrentFarmContext,
  CurrentUser,
  PlatformAdminOnly,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser, FarmRequestContext } from '../auth/auth.types';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { PasswordHasherService } from '../auth/crypto/password-hasher.service';
import { canAssignFarmRole, Permission } from '../auth/rbac/permissions';
import {
  FarmEntity,
  FarmMembershipEntity,
  FarmRole,
  PlatformRole,
  ShedEntity,
  UserEntity,
} from '../database/entities';
import {
  AccountDto,
  AssignmentStatusDto,
  FarmDto,
  FarmEditDto,
  MembershipEditDto,
  NameDto,
  OwnerAssignmentDto,
  OwnerStatusDto,
  ShedEditDto,
  StaffDto,
} from './management.dto';

interface LockedFarmRow {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
  max_owners: number;
}

async function lockFarmForUpdate(
  manager: EntityManager,
  farmId: string,
): Promise<LockedFarmRow> {
  const rows = (await manager.query(
    `SELECT id, name, code, is_active, max_owners
     FROM farms
     WHERE id = $1
     FOR UPDATE`,
    [farmId],
  )) as LockedFarmRow[];
  const farm = rows[0];
  if (!farm) {
    throw new NotFoundException('Farm not found.');
  }
  return farm;
}

async function countActiveFarmOwners(
  manager: EntityManager,
  farmId: string,
): Promise<number> {
  const rows = (await manager.query(
    `SELECT COUNT(*)::int AS count
     FROM farm_memberships
     WHERE farm_id = $1
       AND role = 'FARM_OWNER'
       AND is_active = true`,
    [farmId],
  )) as Array<{ count: number }>;
  return rows[0]?.count ?? 0;
}

async function createMember(
  manager: EntityManager,
  farmId: string,
  actorId: string,
  dto: AccountDto,
  passwordHash: string,
  role: FarmRole,
) {
  await manager.findOneByOrFail(FarmEntity, { id: farmId, isActive: true });
  const user = await manager.save(UserEntity, {
    username: dto.username,
    fullName: dto.fullName,
    passwordHash,
    mustChangePassword: true,
  });
  return manager.save(FarmMembershipEntity, {
    farmId,
    userId: user.id,
    assignedByUserId: actorId,
    role,
  });
}

@Controller('platform')
@PlatformAdminOnly()
@UseGuards(CsrfGuard, RbacGuard)
export class PlatformController {
  constructor(
    private readonly db: DataSource,
    private readonly passwords: PasswordHasherService,
  ) {}

  @Get('farms')
  farms() {
    return this.db.query(
      `SELECT f.id,
              f.name,
              f.code,
              f.is_active AS "isActive",
              f.max_owners AS "maxOwners",
              COALESCE(oc.cnt, 0)::int AS "assignedOwnersCount",
              GREATEST(0, f.max_owners - COALESCE(oc.cnt, 0))::int AS "availableOwnerSlots",
              COALESCE(sc.cnt, 0)::int AS "shedCount"
       FROM farms f
       LEFT JOIN (
         SELECT farm_id, COUNT(*)::int AS cnt
         FROM farm_memberships
         WHERE role = 'FARM_OWNER' AND is_active = true
         GROUP BY farm_id
       ) oc ON oc.farm_id = f.id
       LEFT JOIN (
         SELECT farm_id, COUNT(*)::int AS cnt
         FROM sheds
         GROUP BY farm_id
       ) sc ON sc.farm_id = f.id
       ORDER BY f.name ASC`,
    );
  }

  @Post('farms')
  async register(@Body() dto: FarmDto) {
    const normalizedCode = dto.code.trim().toUpperCase();
    const maxOwners = dto.maxOwners ?? 1;
    const isActive = dto.isActive ?? true;

    const existing = (await this.db.query(
      `SELECT id FROM farms WHERE UPPER(code) = $1 LIMIT 1`,
      [normalizedCode],
    )) as Array<{ id: string }>;
    if (existing.length > 0) {
      throw new ConflictException(
        `Farm code "${dto.code.trim()}" already exists. Please enter a unique farm code.`,
      );
    }

    try {
      const saved = await this.db.manager.save(FarmEntity, {
        name: dto.name.trim(),
        code: normalizedCode,
        maxOwners,
        isActive,
      });
      return {
        id: saved.id,
        name: saved.name,
        code: saved.code,
        isActive: saved.isActive,
        maxOwners: saved.maxOwners,
        assignedOwnersCount: 0,
        availableOwnerSlots: saved.maxOwners,
        shedCount: 0,
      };
    } catch (error: unknown) {
      const pgCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      if (pgCode === '23505') {
        throw new ConflictException(
          `Farm code "${dto.code.trim()}" already exists. Please enter a unique farm code.`,
        );
      }
      throw error;
    }
  }

  @Patch('farms/:id')
  async edit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FarmEditDto,
  ) {
    const normalizedCode = dto.code.trim().toUpperCase();

    return this.db.transaction(async (manager) => {
      const farm = await lockFarmForUpdate(manager, id);

      const dup = (await manager.query(
        `SELECT id FROM farms WHERE UPPER(code) = $1 AND id <> $2 LIMIT 1`,
        [normalizedCode, id],
      )) as Array<{ id: string }>;
      if (dup.length > 0) {
        throw new ConflictException(
          `Farm code "${dto.code.trim()}" already exists. Please enter a unique farm code.`,
        );
      }

      const assignedCount = await countActiveFarmOwners(manager, id);
      const nextMaxOwners = dto.maxOwners ?? farm.max_owners;

      if (nextMaxOwners < assignedCount) {
        throw new BadRequestException(
          `Maximum owners cannot be reduced below the currently assigned owner count (${assignedCount}).`,
        );
      }

      await manager.update(FarmEntity, id, {
        name: dto.name.trim(),
        code: normalizedCode,
        isActive: dto.isActive,
        maxOwners: nextMaxOwners,
      });

      return {
        id,
        name: dto.name.trim(),
        code: normalizedCode,
        isActive: dto.isActive,
        maxOwners: nextMaxOwners,
        assignedOwnersCount: assignedCount,
        availableOwnerSlots: Math.max(0, nextMaxOwners - assignedCount),
      };
    });
  }

  @Get('owners')
  owners() {
    return this.db.query(
      `SELECT u.id,
              u.full_name AS name,
              u.username,
              u.status,
              m.is_active AS "isActive",
              f.id AS "farmId",
              f.name AS farm,
              f.max_owners AS "farmMaxOwners"
       FROM farm_memberships m
       JOIN users u ON m.user_id = u.id
       JOIN farms f ON f.id = m.farm_id
       WHERE m.role = 'FARM_OWNER'
       ORDER BY u.full_name, f.name`,
    );
  }

  @Patch('owners/:id/status')
  async ownerStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: OwnerStatusDto,
  ) {
    await this.db.manager.findOneByOrFail(FarmMembershipEntity, {
      userId: id,
      role: FarmRole.FARM_OWNER,
    });
    const result = await this.db.manager.update(
      UserEntity,
      { id, platformRole: PlatformRole.NONE },
      { status: dto.status, tokenVersion: () => 'token_version + 1' },
    );
    if (!result.affected) throw new NotFoundException();
    return { id };
  }

  @Patch('farms/:id/owners/:userId')
  async ownerAssignment(
    @Param('id', ParseUUIDPipe) farmId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AssignmentStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.db.transaction(async (manager) => {
      const targetFarmId = dto.targetFarmId ?? farmId;
      const isReassign = targetFarmId !== farmId;

      // Lock farm rows in deterministic order to avoid deadlocks
      const farmIdsToLock = isReassign
        ? [farmId, targetFarmId].sort()
        : [farmId];
      const lockedFarms = new Map<string, LockedFarmRow>();
      for (const fid of farmIdsToLock) {
        lockedFarms.set(fid, await lockFarmForUpdate(manager, fid));
      }

      const existing = await manager.findOne(FarmMembershipEntity, {
        where: { farmId, userId, role: FarmRole.FARM_OWNER },
      });
      if (!existing) {
        throw new NotFoundException('Owner farm assignment not found.');
      }

      if (!isReassign) {
        // Editing an already-active owner on the same farm does NOT consume another slot.
        if (dto.isActive && !existing.isActive) {
          const currentFarm = lockedFarms.get(farmId)!;
          if (!currentFarm.is_active) {
            throw new BadRequestException(
              'Cannot activate an owner assignment on an inactive farm.',
            );
          }
          const assignedCount = await countActiveFarmOwners(manager, farmId);
          if (assignedCount >= currentFarm.max_owners) {
            throw new ConflictException(
              `${currentFarm.name} has reached its maximum owner capacity (${assignedCount}/${currentFarm.max_owners}).`,
            );
          }
        }

        await manager.update(
          FarmMembershipEntity,
          { farmId, userId, role: FarmRole.FARM_OWNER },
          { isActive: dto.isActive },
        );
        return { farmId, userId, isActive: dto.isActive };
      }

      // Reassigning owner from farmId -> targetFarmId
      const targetFarm = lockedFarms.get(targetFarmId)!;
      if (!targetFarm.is_active) {
        throw new BadRequestException(
          'Cannot reassign an owner to an inactive farm.',
        );
      }

      const targetExisting = await manager.findOne(FarmMembershipEntity, {
        where: { farmId: targetFarmId, userId },
      });
      if (targetExisting?.isActive) {
        throw new ConflictException(
          `This owner is already actively assigned to ${targetFarm.name}.`,
        );
      }

      const targetAssignedCount = await countActiveFarmOwners(
        manager,
        targetFarmId,
      );
      if (dto.isActive && targetAssignedCount >= targetFarm.max_owners) {
        throw new ConflictException(
          `${targetFarm.name} has reached its maximum owner capacity (${targetAssignedCount}/${targetFarm.max_owners}).`,
        );
      }

      // Release slot on previous farm
      await manager.update(
        FarmMembershipEntity,
        { farmId, userId, role: FarmRole.FARM_OWNER },
        { isActive: false },
      );

      // Assign on target farm
      await manager.upsert(
        FarmMembershipEntity,
        {
          farmId: targetFarmId,
          userId,
          role: FarmRole.FARM_OWNER,
          isActive: dto.isActive,
          assignedByUserId: actor.id,
        },
        ['farmId', 'userId'],
      );

      return {
        previousFarmId: farmId,
        farmId: targetFarmId,
        userId,
        isActive: dto.isActive,
      };
    });
  }

  @Post('farms/:id/owners')
  async createOwner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AccountDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const hash = await this.passwords.hash(dto.password);
    return this.db.transaction(async (manager) => {
      const farm = await lockFarmForUpdate(manager, id);
      if (!farm.is_active) {
        throw new BadRequestException(
          'Cannot assign an owner to an inactive farm.',
        );
      }

      const assignedCount = await countActiveFarmOwners(manager, id);
      if (assignedCount >= farm.max_owners) {
        throw new ConflictException(
          `${farm.name} has reached its maximum owner capacity (${assignedCount}/${farm.max_owners}).`,
        );
      }

      return createMember(manager, id, actor.id, dto, hash, FarmRole.FARM_OWNER);
    });
  }

  @Post('farms/:id/assign-owner')
  async assign(
    @Param('id', ParseUUIDPipe) farmId: string,
    @Body() dto: OwnerAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.db.transaction(async (manager) => {
      const farm = await lockFarmForUpdate(manager, farmId);
      if (!farm.is_active) {
        throw new BadRequestException(
          'Cannot assign an owner to an inactive farm.',
        );
      }

      await manager.findOneByOrFail(UserEntity, {
        id: dto.userId,
        platformRole: PlatformRole.NONE,
      });
      await manager.findOneByOrFail(FarmMembershipEntity, {
        userId: dto.userId,
        role: FarmRole.FARM_OWNER,
      });

      const existing = await manager.findOne(FarmMembershipEntity, {
        where: { farmId, userId: dto.userId },
      });
      if (existing?.isActive) {
        throw new ConflictException(
          `This owner is already assigned to ${farm.name}.`,
        );
      }

      const assignedCount = await countActiveFarmOwners(manager, farmId);
      if (assignedCount >= farm.max_owners) {
        throw new ConflictException(
          `${farm.name} has reached its maximum owner capacity (${assignedCount}/${farm.max_owners}).`,
        );
      }

      await manager.upsert(
        FarmMembershipEntity,
        {
          farmId,
          userId: dto.userId,
          role: FarmRole.FARM_OWNER,
          isActive: true,
          assignedByUserId: actor.id,
        },
        ['farmId', 'userId'],
      );
      return { farmId };
    });
  }
}

@Controller('farms/:farmId')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@RequirePermissions(Permission.FARM_OPERATIONS_MANAGE)
export class FarmManagementController {
  constructor(
    private readonly db: DataSource,
    private readonly passwords: PasswordHasherService,
  ) {}

  @Get('sheds')
  sheds(@Param('farmId') id: string) {
    return this.db.manager.find(ShedEntity, {
      where: { farmId: id },
      order: { name: 'ASC' },
    });
  }

  @Post('sheds')
  @RequirePermissions(Permission.FARM_MANAGE)
  async addShed(@Param('farmId') id: string, @Body() dto: NameDto) {
    return this.db.manager.save(ShedEntity, { farmId: id, name: dto.name });
  }

  @Patch('sheds/:id')
  @RequirePermissions(Permission.FARM_MANAGE)
  async editShed(
    @Param('farmId') farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShedEditDto,
  ) {
    const result = await this.db.manager.update(
      ShedEntity,
      { id, farmId },
      { name: dto.name, isActive: dto.isActive },
    );
    if (!result.affected) throw new NotFoundException();
    return { id };
  }

  @Get('members')
  members(@Param('farmId') id: string) {
    return this.db.query(
      `SELECT m.id,u.full_name AS name,u.username,m.role,m.is_active AS "isActive"
      FROM farm_memberships m JOIN users u ON m.user_id=u.id WHERE m.farm_id=$1 ORDER BY u.full_name`,
      [id],
    );
  }

  @Post('members')
  async addMember(
    @CurrentFarmContext() ctx: FarmRequestContext,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: StaffDto,
  ) {
    if (!canAssignFarmRole(ctx.membership.role, dto.role))
      throw new ForbiddenException();
    const hash = await this.passwords.hash(dto.password);
    return this.db.transaction((manager) =>
      createMember(manager, ctx.farm.id, actor.id, dto, hash, dto.role),
    );
  }

  @Patch('members/:id')
  async editMember(
    @CurrentFarmContext() ctx: FarmRequestContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MembershipEditDto,
  ) {
    return this.db.transaction(async (manager) => {
      const member = await manager.findOneOrFail(FarmMembershipEntity, {
        where: { id, farmId: ctx.farm.id },
        lock: { mode: 'pessimistic_write' },
      });
      if (
        !canAssignFarmRole(ctx.membership.role, member.role) ||
        !canAssignFarmRole(ctx.membership.role, dto.role)
      )
        throw new ForbiddenException();
      await manager.update(FarmMembershipEntity, id, {
        role: dto.role,
        isActive: dto.isActive,
      });
      return { id };
    });
  }
}
