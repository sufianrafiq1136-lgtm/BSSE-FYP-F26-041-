import {
  Body,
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
  AssignmentStatusDto,
  OwnerStatusDto,
  AccountDto,
  FarmDto,
  FarmEditDto,
  MembershipEditDto,
  NameDto,
  OwnerAssignmentDto,
  ShedEditDto,
  StaffDto,
} from './management.dto';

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
    return this.db.manager.find(FarmEntity, { order: { name: 'ASC' } });
  }

  @Post('farms')
  register(@Body() dto: FarmDto) {
    return this.db.manager.save(FarmEntity, {
      name: dto.name,
      code: dto.code.toUpperCase(),
    });
  }

  @Patch('farms/:id')
  async edit(@Param('id', ParseUUIDPipe) id: string, @Body() dto: FarmEditDto) {
    const result = await this.db.manager.update(FarmEntity, id, {
      name: dto.name,
      isActive: dto.isActive,
      code: dto.code.toUpperCase(),
    });
    if (!result.affected) throw new NotFoundException();
    return { id };
  }

  @Get('owners')
  owners() {
    return this.db
      .query(`SELECT u.id, u.full_name AS name, u.username, u.status, m.is_active AS "isActive", f.id AS "farmId", f.name AS farm
      FROM farm_memberships m JOIN users u ON m.user_id=u.id JOIN farms f ON f.id=m.farm_id
      WHERE m.role='FARM_OWNER' ORDER BY u.full_name, f.name`);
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
  ) {
    const result = await this.db.manager.update(
      FarmMembershipEntity,
      { farmId, userId, role: FarmRole.FARM_OWNER },
      { isActive: dto.isActive },
    );
    if (!result.affected) throw new NotFoundException();
    return { farmId, userId };
  }

  @Post('farms/:id/owners')
  async createOwner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AccountDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const hash = await this.passwords.hash(dto.password);
    return this.db.transaction((manager) =>
      createMember(manager, id, actor.id, dto, hash, FarmRole.FARM_OWNER),
    );
  }

  @Post('farms/:id/assign-owner')
  async assign(
    @Param('id', ParseUUIDPipe) farmId: string,
    @Body() dto: OwnerAssignmentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.db.transaction(async (manager) => {
      await manager.findOneByOrFail(FarmEntity, { id: farmId, isActive: true });
      await manager.findOneByOrFail(UserEntity, {
        id: dto.userId,
        platformRole: PlatformRole.NONE,
      });
      await manager.findOneByOrFail(FarmMembershipEntity, {
        userId: dto.userId,
        role: FarmRole.FARM_OWNER,
      });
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
