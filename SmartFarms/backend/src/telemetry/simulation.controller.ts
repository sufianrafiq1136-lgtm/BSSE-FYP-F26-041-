import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { RequirePermissions } from '../auth/decorators/auth.decorators';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { Permission } from '../auth/rbac/permissions';
import { SimulationService } from './simulation.service';

@Controller('farms/:farmId/devices/:deviceId/simulation')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@RequirePermissions(Permission.FARM_DEVICES_MANAGE)
export class SimulationController {
  constructor(private readonly simulationService: SimulationService) {}

  @Get('status')
  status(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.simulationService.getStatus(farmId, deviceId);
  }

  @Post('start')
  @HttpCode(HttpStatus.OK)
  start(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.simulationService.startSimulation(farmId, deviceId);
  }

  @Post('stop')
  @HttpCode(HttpStatus.OK)
  stop(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.simulationService.stopSimulation(farmId, deviceId);
  }
}
