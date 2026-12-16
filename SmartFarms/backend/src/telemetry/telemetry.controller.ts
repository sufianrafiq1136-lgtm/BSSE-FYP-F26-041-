import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Public, Roles } from '../auth/decorators/auth.decorators';
import type {
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../auth/auth.types';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { DeviceAuthGuard } from '../auth/guards/device-auth.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { FarmRole } from '../database/entities';
import {
  CalibrationDto,
  FilterDto,
  NodeDto,
  NodeSettingsDto,
  ReviewDto,
  SingleDto,
  UploadDto,
} from './telemetry.dto';
import { TelemetryService } from './telemetry.service';
@Controller('telemetry')
@Public()
@UseGuards(DeviceAuthGuard)
export class IngestController {
  constructor(private service: TelemetryService) {}
  @Get('time') time() {
    return { serverTime: new Date().toISOString() };
  }
  @Post('readings') one(
    @Req() req: AuthenticatedRequest,
    @Body() d: SingleDto,
  ) {
    const { sentAt, source, ...reading } = d;
    return this.service.ingest(req.device!, {
      sentAt,
      source,
      readings: [reading],
    });
  }
  @Post('bulk') bulk(@Req() req: AuthenticatedRequest, @Body() d: UploadDto) {
    return this.service.ingest(req.device!, d);
  }
}
@Controller('farms/:farmId/environment')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@Roles(FarmRole.FARM_OWNER, FarmRole.FARM_MANAGER)
export class TelemetryController {
  constructor(private service: TelemetryService) {}
  @Get('nodes') nodes(@Param('farmId') farm: string, @Query() q: FilterDto) {
    return this.service.nodes(farm, q);
  }
  @Get('conditions') conditions(
    @Param('farmId') farm: string,
    @Query() q: FilterDto,
  ) {
    return this.service.nodes(farm, q);
  }
  @Post('nodes')
  @Roles(FarmRole.FARM_OWNER)
  create(@Param('farmId') farm: string, @Body() d: NodeDto) {
    return this.service.create(farm, d);
  }
  @Patch('nodes/:id') settings(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: NodeSettingsDto,
  ) {
    return this.service.settings(farm, id, d);
  }
  @Get('readings') readings(
    @Param('farmId') farm: string,
    @Query() q: FilterDto,
  ) {
    return this.service.readings(farm, q);
  }
  @Get('trends') trends(@Param('farmId') farm: string, @Query() q: FilterDto) {
    return this.service.readings(farm, q, true);
  }
  @Get('reliability') reliability(
    @Param('farmId') farm: string,
    @Query() q: FilterDto,
  ) {
    return this.service.reliability(farm, q);
  }
  @Get('faults') faults(@Param('farmId') farm: string, @Query() q: FilterDto) {
    return this.service.history(farm, q, 'faults');
  }
  @Get('outages') outages(
    @Param('farmId') farm: string,
    @Query() q: FilterDto,
  ) {
    return this.service.history(farm, q, 'outages');
  }
  @Get('calibrations') calibrations(
    @Param('farmId') farm: string,
    @Query() q: FilterDto,
  ) {
    return this.service.history(farm, q, 'calibrations');
  }
  @Post('nodes/:id/calibrations') calibrate(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() d: CalibrationDto,
  ) {
    return this.service.calibrate(farm, id, u.id, d);
  }
  @Patch('faults/:id') review(
    @Param('farmId') farm: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() u: AuthenticatedUser,
    @Body() d: ReviewDto,
  ) {
    return this.service.review(farm, id, u.id, d);
  }
}
