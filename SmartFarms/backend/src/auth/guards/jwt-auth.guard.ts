import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  AuthChannel,
  AuthSessionEntity,
  FarmMembershipEntity,
  FarmRole,
  PlatformRole,
  UserEntity,
  UserStatus,
} from '../../database/entities';
import { readAuthConfig } from '../auth.config';
import {
  ACCESS_TOKEN_COOKIE,
  DEVICE_ID_HEADER,
  DEVICE_KEY_HEADER,
  JWT_ALGORITHM,
} from '../auth.constants';
import type {
  AccessTokenPayload,
  AuthenticatedRequest,
} from '../auth.types';
import {
  ALLOW_PASSWORD_CHANGE_REQUIRED_KEY,
  IS_PUBLIC_KEY,
} from '../decorators/auth.decorators';
import { DeviceAuthService } from '../services/device-auth.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly deviceAuthService: DeviceAuthService,
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(AuthSessionEntity)
    private readonly sessionRepository: Repository<AuthSessionEntity>,
    @InjectRepository(FarmMembershipEntity)
    private readonly membershipRepository: Repository<FarmMembershipEntity>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const extracted = this.extractToken(req);
    if (!extracted) {
      throw new UnauthorizedException('Authentication required.');
    }

    const authConfig = readAuthConfig(this.configService);
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(
        extracted.token,
        {
          secret: authConfig.jwtAccessSecret,
          algorithms: [JWT_ALGORITHM],
          issuer: authConfig.jwtIssuer,
          audience: authConfig.jwtAudience,
          ignoreExpiration: false,
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired access token.');
    }

    if (
      !payload.sub ||
      !payload.sid ||
      typeof payload.sv !== 'number' ||
      !payload.ch
    ) {
      throw new UnauthorizedException('Malformed access token.');
    }

    if (
      payload.ch === AuthChannel.SMARTPHONE &&
      extracted.transport !== 'cookie'
    ) {
      throw new UnauthorizedException(
        'Smartphone sessions require HttpOnly cookie authentication.',
      );
    }
    if (
      payload.ch === AuthChannel.ON_SITE_CONTROLLER &&
      extracted.transport !== 'bearer'
    ) {
      throw new UnauthorizedException(
        'Controller sessions require Bearer token authentication.',
      );
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
    });
    if (
      !user ||
      user.status !== UserStatus.ACTIVE ||
      user.tokenVersion !== payload.sv
    ) {
      throw new UnauthorizedException('Session is no longer valid.');
    }

    const session = await this.sessionRepository.findOne({
      where: { id: payload.sid, userId: user.id },
    });
    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.channel !== payload.ch
    ) {
      throw new UnauthorizedException('Session has been revoked or expired.');
    }

    const memberships = await this.membershipRepository
      .createQueryBuilder('membership')
      .innerJoinAndSelect('membership.farm', 'farm', 'farm.isActive = :farmActive', {
        farmActive: true,
      })
      .where('membership.userId = :userId', { userId: user.id })
      .andWhere('membership.isActive = :isActive', { isActive: true })
      .getMany();

    if (payload.ch === AuthChannel.ON_SITE_CONTROLLER) {
      if (
        !payload.did ||
        !payload.fid ||
        session.deviceId !== payload.did ||
        session.farmId !== payload.fid
      ) {
        throw new UnauthorizedException('Invalid controller session binding.');
      }

      const rawDeviceId = req.headers[DEVICE_ID_HEADER];
      const rawDeviceKey = req.headers[DEVICE_KEY_HEADER];
      const deviceIdHeader = Array.isArray(rawDeviceId)
        ? rawDeviceId[0]
        : rawDeviceId;
      const deviceKeyHeader = Array.isArray(rawDeviceKey)
        ? rawDeviceKey[0]
        : rawDeviceKey;

      const device = await this.deviceAuthService.verifyDeviceCredentials(
        deviceIdHeader,
        deviceKeyHeader,
      );
      if (device.id !== payload.did || device.farmId !== payload.fid) {
        throw new UnauthorizedException(
          'Controller device does not match active session.',
        );
      }

      const activeFarmMembership = memberships.find(
        (m) => m.farmId === device.farmId,
      );
      if (!activeFarmMembership) {
        throw new ForbiddenException(
          'Farm membership is no longer active for this controller.',
        );
      }

      req.device = device;
    } else {
      const canUseSmartphone =
        user.platformRole === PlatformRole.SUPER_ADMIN ||
        memberships.some(
          (m) =>
            m.role === FarmRole.FARM_OWNER || m.role === FarmRole.FARM_MANAGER,
        );
      if (!canUseSmartphone) {
        throw new ForbiddenException(
          'Farm Worker accounts may only access SmartFarms through an authorized on-site controller.',
        );
      }
    }

    req.user = {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      platformRole: user.platformRole,
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      sessionId: session.id,
      familyId: session.familyId,
      channel: payload.ch,
      deviceId: session.deviceId,
      boundFarmId: session.farmId,
      authTransport: extracted.transport,
      memberships: memberships.map((m) => ({
        farmId: m.farmId,
        farmName: m.farm?.name,
        role: m.role,
      })),
    };

    const allowPasswordChangeRequired =
      this.reflector.getAllAndOverride<boolean>(
        ALLOW_PASSWORD_CHANGE_REQUIRED_KEY,
        [context.getHandler(), context.getClass()],
      );
    if (user.mustChangePassword && !allowPasswordChangeRequired) {
      throw new ForbiddenException(
        'Password change required before accessing this resource.',
      );
    }

    return true;
  }

  private extractToken(
    req: AuthenticatedRequest,
  ): { token: string; transport: 'cookie' | 'bearer' } | null {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token.length > 0) {
        return { token, transport: 'bearer' };
      }
    }

    const cookieToken = req.cookies?.[ACCESS_TOKEN_COOKIE];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return { token: cookieToken, transport: 'cookie' };
    }

    return null;
  }
}
