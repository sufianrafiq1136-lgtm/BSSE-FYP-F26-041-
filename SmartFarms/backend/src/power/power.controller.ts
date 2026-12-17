import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  AuthenticatedUser,
  FarmRequestContext,
} from '../auth/auth.types';
import {
  CurrentFarmContext,
  CurrentUser,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { Permission } from '../auth/rbac/permissions';
import { FarmRole } from '../database/entities';
import {
  AllocateDieselDto,
  DieselLogDto,
  HourMeterDto,
  PowerConfigDto,
  PowerFilterDto,
} from './power.dto';
import { PowerService } from './power.service';

@Controller('farms/:farmId/power')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@Roles(FarmRole.FARM_OWNER, FarmRole.FARM_MANAGER)
export class PowerController {
  constructor(private readonly service: PowerService) {}

  @Get('overview')
  overview(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentFarmContext() ctx: FarmRequestContext,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.overview(
      farmId,
      ctx.membership.role === FarmRole.FARM_OWNER,
      filter,
    );
  }

  @Get('config')
  config(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.service.getConfig(farmId);
  }

  @Patch('config')
  updateConfig(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: PowerConfigDto,
  ) {
    return this.service.updateConfig(farmId, dto);
  }

  @Get('outages')
  outages(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.outages(farmId, filter);
  }

  @Get('generator')
  generator(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentFarmContext() ctx: FarmRequestContext,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.generator(
      farmId,
      ctx.membership.role === FarmRole.FARM_OWNER,
      filter,
    );
  }

  @Get('sessions')
  sessions(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentFarmContext() ctx: FarmRequestContext,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.sessions(
      farmId,
      ctx.membership.role === FarmRole.FARM_OWNER,
      filter,
    );
  }

  @Get('hour-meters')
  hourMeters(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.hourMeters(farmId, filter);
  }

  @Post('hour-meters')
  @HttpCode(HttpStatus.CREATED)
  recordHourMeter(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: HourMeterDto,
  ) {
    return this.service.recordHourMeter(farmId, user.id, dto);
  }

  @Get('diesel')
  @Roles(FarmRole.FARM_OWNER)
  @RequirePermissions(Permission.FARM_FINANCIALS_READ)
  diesel(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.diesel(farmId, filter);
  }

  @Post('diesel')
  @Roles(FarmRole.FARM_OWNER)
  @RequirePermissions(Permission.FARM_FINANCIALS_READ)
  @HttpCode(HttpStatus.CREATED)
  recordDiesel(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DieselLogDto,
  ) {
    return this.service.recordDiesel(farmId, user.id, dto);
  }

  @Post('diesel/:id/allocate')
  @Roles(FarmRole.FARM_OWNER)
  @RequirePermissions(Permission.FARM_FINANCIALS_READ)
  @HttpCode(HttpStatus.OK)
  allocateDiesel(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AllocateDieselDto,
  ) {
    return this.service.allocateDiesel(farmId, id, user.id, dto);
  }

  @Get('analytics')
  analytics(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentFarmContext() ctx: FarmRequestContext,
    @Query() filter: PowerFilterDto,
  ) {
    return this.service.analytics(
      farmId,
      ctx.membership.role === FarmRole.FARM_OWNER,
      filter,
    );
  }
}
