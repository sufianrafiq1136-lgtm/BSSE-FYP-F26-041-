import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { DEVICE_ID_HEADER, DEVICE_KEY_HEADER } from '../auth.constants';
import type { AuthenticatedRequest } from '../auth.types';
import { DeviceAuthService } from '../services/device-auth.service';

@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(private readonly deviceAuthService: DeviceAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const rawDeviceId = req.headers[DEVICE_ID_HEADER];
    const rawDeviceKey = req.headers[DEVICE_KEY_HEADER];

    const deviceId = Array.isArray(rawDeviceId) ? rawDeviceId[0] : rawDeviceId;
    const deviceKey = Array.isArray(rawDeviceKey)
      ? rawDeviceKey[0]
      : rawDeviceKey;

    req.device = await this.deviceAuthService.verifyDeviceCredentials(
      deviceId,
      deviceKey,
    );
    return true;
  }
}
