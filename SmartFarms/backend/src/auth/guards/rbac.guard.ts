import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AuthChannel,
  ControllerDeviceType,
  FarmRole,
  PlatformRole,
} from '../../database/entities';
import type { AuthenticatedRequest } from '../auth.types';
import {
  ALLOWED_CHANNELS_KEY,
  PLATFORM_ADMIN_ONLY_KEY,
  REQUIRE_TESTBED_KEY,
  REQUIRED_FARM_ROLES_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from '../decorators/auth.decorators';
import {
  getPermissionsForFarmRole,
  Permission,
  PLATFORM_ROLE_PERMISSIONS,
} from '../rbac/permissions';

@Injectable()
export class RbacGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = req.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }

    const targets = [context.getHandler(), context.getClass()];

    const allowedChannels = this.reflector.getAllAndOverride<AuthChannel[]>(
      ALLOWED_CHANNELS_KEY,
      targets,
    );
    if (allowedChannels && !allowedChannels.includes(user.channel)) {
      throw new ForbiddenException(
        'This endpoint is not available on the current access channel.',
      );
    }

    const platformAdminOnly = this.reflector.getAllAndOverride<boolean>(
      PLATFORM_ADMIN_ONLY_KEY,
      targets,
    );
    if (platformAdminOnly && user.platformRole !== PlatformRole.SUPER_ADMIN) {
      throw new ForbiddenException('Super Admin privileges required.');
    }

    const requiredRoles = this.reflector.getAllAndOverride<FarmRole[]>(
      REQUIRED_FARM_ROLES_KEY,
      targets,
    );
    if (requiredRoles && requiredRoles.length > 0) {
      const farmRole = req.farmContext?.membership.role;
      if (!farmRole || !requiredRoles.includes(farmRole)) {
        throw new ForbiddenException('Insufficient farm role.');
      }
    }

    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      REQUIRED_PERMISSIONS_KEY,
      targets,
    );
    if (requiredPermissions && requiredPermissions.length > 0) {
      const effectivePermissions = new Set<Permission>(
        PLATFORM_ROLE_PERMISSIONS[user.platformRole],
      );
      if (req.farmContext) {
        for (const permission of getPermissionsForFarmRole(
          req.farmContext.membership.role,
          user.channel,
        )) {
          effectivePermissions.add(permission);
        }
      }

      const missing = requiredPermissions.some(
        (permission) => !effectivePermissions.has(permission),
      );
      if (missing) {
        throw new ForbiddenException('Insufficient permissions.');
      }
    }

    const requireTestbed = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_TESTBED_KEY,
      targets,
    );
    if (requireTestbed) {
      if (!req.farmContext?.farm.isExperimentalTestbed) {
        throw new ForbiddenException(
          'Closed-loop environmental control is restricted to the experimental bench testbed.',
        );
      }
      if (
        user.channel === AuthChannel.ON_SITE_CONTROLLER &&
        req.device?.deviceType !== ControllerDeviceType.BENCH_TESTBED_CONTROLLER
      ) {
        throw new ForbiddenException(
          'Closed-loop environmental control requires a bench testbed controller.',
        );
      }
    }

    return true;
  }
}
