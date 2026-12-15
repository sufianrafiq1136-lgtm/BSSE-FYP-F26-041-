import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  CurrentUser,
  RequirePermissions,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { Permission } from '../auth/rbac/permissions';
import {
  BatchDto,
  CapacityDto,
  CorrectionDto,
  DailyDto,
  LifecycleDto,
} from './production.dto';
import { ProductionService } from './production.service';
@Controller('farms/:farmId')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@RequirePermissions(Permission.FARM_OPERATIONS_MANAGE)
export class ProductionController {
  constructor(private service: ProductionService) {}
  @Get('batches') list(@Param('farmId') farm: string) {
    return this.service.list(farm);
  }
  @Get('batches/:id') details(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.details(farm, id);
  }
  @Post('batches') create(
    @Param('farmId') farm: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BatchDto,
  ) {
    return this.service.create(farm, user.id, dto);
  }
  @Patch('batches/:id/status') status(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: LifecycleDto,
  ) {
    return this.service.lifecycle(farm, id, user.id, dto);
  }
  @Patch('sheds/:id/capacity')
  @RequirePermissions(Permission.FARM_MANAGE)
  capacity(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CapacityDto,
  ) {
    return this.service.capacity(farm, id, dto.capacity);
  }
  @Post('batches/:id/records') add(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DailyDto,
  ) {
    return this.service.record(farm, id, user.id, dto);
  }
  @Patch('batches/:id/records/:recordId') correct(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('recordId', ParseUUIDPipe) record: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CorrectionDto,
  ) {
    return this.service.record(farm, id, user.id, dto, record);
  }
}
