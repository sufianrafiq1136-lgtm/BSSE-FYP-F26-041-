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
import { Roles } from '../auth/decorators/auth.decorators';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { FarmScopeGuard } from '../auth/guards/farm-scope.guard';
import { RbacGuard } from '../auth/guards/rbac.guard';
import { FarmRole } from '../database/entities';
import {
  HeatStressConfigDto,
  HeatStressFilterDto,
  SimulatedWeatherDto,
} from './heat-stress.dto';
import { HeatStressService } from './heat-stress.service';

@Controller('farms/:farmId/heat-stress')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@Roles(FarmRole.FARM_OWNER, FarmRole.FARM_MANAGER)
export class HeatStressController {
  constructor(private readonly service: HeatStressService) {}

  @Get('overview')
  overview(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.service.overview(farmId);
  }

  @Post('sheds/:shedId/evaluate')
  @HttpCode(HttpStatus.CREATED)
  evaluateShed(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('shedId', ParseUUIDPipe) shedId: string,
  ) {
    return this.service.evaluateShed(farmId, shedId);
  }

  @Get('sheds/:shedId')
  shedDetail(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('shedId', ParseUUIDPipe) shedId: string,
  ) {
    return this.service.shedDetail(farmId, shedId);
  }

  @Get('forecasts')
  forecasts(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: HeatStressFilterDto,
  ) {
    return this.service.forecasts(farmId, filter);
  }

  @Get('ventilation')
  ventilation(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.service.overview(farmId);
  }

  @Get('history')
  history(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Query() filter: HeatStressFilterDto,
  ) {
    return this.service.history(farmId, filter);
  }

  @Get('config')
  getConfig(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.service.getConfig(farmId);
  }

  @Patch('config')
  updateConfig(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: HeatStressConfigDto,
  ) {
    return this.service.updateConfig(farmId, dto);
  }

  @Get('weather')
  weather(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.service.getWeather(farmId);
  }

  @Post('weather/simulated')
  @HttpCode(HttpStatus.CREATED)
  recordSimulatedWeather(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Body() dto: SimulatedWeatherDto,
  ) {
    return this.service.recordSimulatedWeather(farmId, dto);
  }

  @Get('model-status')
  modelStatus() {
    return this.service.getModelStatus();
  }
}
