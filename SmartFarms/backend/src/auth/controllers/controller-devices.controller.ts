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
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth.types';
import {
  CurrentUser,
  RequirePermissions,
} from '../decorators/auth.decorators';
import {
  CreateControllerDeviceDto,
  CreateEquipmentDeviceDto,
} from '../dto/auth.dto';
import { CsrfGuard } from '../guards/csrf.guard';
import { FarmScopeGuard } from '../guards/farm-scope.guard';
import { RbacGuard } from '../guards/rbac.guard';
import { Permission } from '../rbac/permissions';
import { DeviceAuthService } from '../services/device-auth.service';

@Controller('farms/:farmId/devices')
@UseGuards(CsrfGuard, FarmScopeGuard, RbacGuard)
@RequirePermissions(Permission.FARM_DEVICES_MANAGE)
export class ControllerDevicesController {
  constructor(private readonly deviceAuthService: DeviceAuthService) {}

  @Get()
  listDevices(@Param('farmId', ParseUUIDPipe) farmId: string) {
    return this.deviceAuthService.listFarmDevices(farmId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createDevice(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: CreateControllerDeviceDto,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.deviceAuthService.createDevice(farmId, user.id, dto);
  }

  @Get(':deviceId/details')
  getDeviceDetails(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.deviceAuthService.getDeviceDetails(farmId, deviceId);
  }

  @Post(':deviceId/equipment')
  @HttpCode(HttpStatus.CREATED)
  addEquipment(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
    @Body() dto: CreateEquipmentDeviceDto,
  ) {
    return this.deviceAuthService.addEquipmentDevice(farmId, deviceId, dto);
  }

  @Post(':deviceId/rotate-key')
  @HttpCode(HttpStatus.OK)
  rotateDeviceKey(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.deviceAuthService.rotateDeviceKey(farmId, deviceId);
  }

  @Patch(':deviceId/revoke')
  @HttpCode(HttpStatus.OK)
  revokeDevice(
    @Param('farmId', ParseUUIDPipe) farmId: string,
    @Param('deviceId', ParseUUIDPipe) deviceId: string,
  ) {
    return this.deviceAuthService.revokeDevice(farmId, deviceId);
  }
}
