import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { AuthChannel, FarmRole } from '../../database/entities';
import type {
  AuthenticatedDevice,
  AuthenticatedRequest,
  AuthenticatedUser,
  FarmRequestContext,
} from '../auth.types';
import { Permission } from '../rbac/permissions';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ALLOW_PASSWORD_CHANGE_REQUIRED_KEY =
  'auth:allowPasswordChangeRequired';
export const PLATFORM_ADMIN_ONLY_KEY = 'auth:platformAdminOnly';
export const REQUIRED_FARM_ROLES_KEY = 'auth:requiredFarmRoles';
export const REQUIRED_PERMISSIONS_KEY = 'auth:requiredPermissions';
export const ALLOWED_CHANNELS_KEY = 'auth:allowedChannels';
export const REQUIRE_TESTBED_KEY = 'auth:requireTestbed';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const AllowPasswordChangeRequired = () =>
  SetMetadata(ALLOW_PASSWORD_CHANGE_REQUIRED_KEY, true);

export const PlatformAdminOnly = () =>
  SetMetadata(PLATFORM_ADMIN_ONLY_KEY, true);

export const Roles = (...roles: FarmRole[]) =>
  SetMetadata(REQUIRED_FARM_ROLES_KEY, roles);

export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const AllowedChannels = (...channels: AuthChannel[]) =>
  SetMetadata(ALLOWED_CHANNELS_KEY, channels);

export const RequireTestbed = () => SetMetadata(REQUIRE_TESTBED_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
    return ctx.switchToHttp().getRequest<AuthenticatedRequest>().user;
  },
);

export const CurrentDevice = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedDevice | undefined => {
    return ctx.switchToHttp().getRequest<AuthenticatedRequest>().device;
  },
);

export const CurrentFarmContext = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): FarmRequestContext | undefined => {
    return ctx.switchToHttp().getRequest<AuthenticatedRequest>().farmContext;
  },
);
