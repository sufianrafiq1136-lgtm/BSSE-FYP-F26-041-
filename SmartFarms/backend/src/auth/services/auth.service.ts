import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { DataSource, IsNull, Repository } from 'typeorm';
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
  ACCESS_TOKEN_TTL_LABEL,
  ACCESS_TOKEN_TTL_SECONDS,
  CONTROLLER_REFRESH_TTL_MS,
  CSRF_TOKEN_COOKIE,
  DEVICE_ID_HEADER,
  DEVICE_KEY_HEADER,
  JWT_ALGORITHM,
  REFRESH_TOKEN_COOKIE,
  SMARTPHONE_REFRESH_TTL_MS,
} from '../auth.constants';
import type {
  AccessTokenPayload,
  AuthenticatedDevice,
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../auth.types';
import { PasswordHasherService } from '../crypto/password-hasher.service';
import { generateOpaqueSecret, hashSha256 } from '../crypto/token-hash.util';
import {
  ChangePasswordDto,
  ControllerLoginDto,
  LoginDto,
  RefreshTokenDto,
} from '../dto/auth.dto';
import {
  getPermissionsForFarmRole,
  PLATFORM_ROLE_PERMISSIONS,
} from '../rbac/permissions';
import { DeviceAuthService } from './device-auth.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    @InjectRepository(FarmMembershipEntity)
    private readonly membershipRepository: Repository<FarmMembershipEntity>,
    @InjectRepository(AuthSessionEntity)
    private readonly sessionRepository: Repository<AuthSessionEntity>,
    private readonly passwordHasher: PasswordHasherService,
    private readonly deviceAuthService: DeviceAuthService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  async loginSmartphone(dto: LoginDto, res: Response) {
    const normalized = dto.identifier.trim().toLowerCase();
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.email) = :identifier OR LOWER(user.username) = :identifier', {
        identifier: normalized,
      })
      .getOne();

    const passwordValid = await this.passwordHasher.verify(
      dto.password,
      user?.passwordHash,
    );
    if (!user || !passwordValid) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active.');
    }

    const memberships = await this.loadActiveMemberships(user.id);
    if (!this.canUseSmartphoneChannel(user, memberships)) {
      throw new ForbiddenException(
        'Farm Worker accounts may only access SmartFarms through an authorized on-site controller.',
      );
    }

    const rawRefreshToken = generateOpaqueSecret(48);
    const refreshExpiresAt = new Date(Date.now() + SMARTPHONE_REFRESH_TTL_MS);
    const session = await this.sessionRepository.save(
      this.sessionRepository.create({
        userId: user.id,
        deviceId: null,
        farmId: null,
        familyId: randomUUID(),
        refreshTokenHash: hashSha256(rawRefreshToken),
        channel: AuthChannel.SMARTPHONE,
        expiresAt: refreshExpiresAt,
        revokedAt: null,
        replacedBySessionId: null,
        lastUsedAt: new Date(),
      }),
    );

    const accessToken = await this.signAccessToken({
      sub: user.id,
      sid: session.id,
      sv: user.tokenVersion,
      ch: AuthChannel.SMARTPHONE,
    });

    const csrfToken = this.setBrowserAuthCookies(
      res,
      accessToken,
      rawRefreshToken,
    );

    return {
      user: this.formatUserResponse(user, memberships, AuthChannel.SMARTPHONE),
      session: {
        channel: AuthChannel.SMARTPHONE,
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        refreshExpiresAt: refreshExpiresAt.toISOString(),
      },
      csrfToken,
    };
  }

  async loginController(dto: ControllerLoginDto, device: AuthenticatedDevice) {
    const normalizedUsername = dto.username.trim().toLowerCase();
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('LOWER(user.username) = :username', {
        username: normalizedUsername,
      })
      .getOne();

    const passwordValid = await this.passwordHasher.verify(
      dto.password,
      user?.passwordHash,
    );
    if (!user || !passwordValid) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account is not active.');
    }

    const membership = await this.membershipRepository.findOne({
      where: {
        userId: user.id,
        farmId: device.farmId,
        isActive: true,
      },
    });
    if (!membership) {
      throw new ForbiddenException(
        'User is not authorized for this farm controller.',
      );
    }

    await this.deviceAuthService.touchLastSeen(device.id);

    const rawRefreshToken = generateOpaqueSecret(48);
    const refreshExpiresAt = new Date(Date.now() + CONTROLLER_REFRESH_TTL_MS);
    const session = await this.sessionRepository.save(
      this.sessionRepository.create({
        userId: user.id,
        deviceId: device.id,
        farmId: device.farmId,
        familyId: randomUUID(),
        refreshTokenHash: hashSha256(rawRefreshToken),
        channel: AuthChannel.ON_SITE_CONTROLLER,
        expiresAt: refreshExpiresAt,
        revokedAt: null,
        replacedBySessionId: null,
        lastUsedAt: new Date(),
      }),
    );

    const accessToken = await this.signAccessToken({
      sub: user.id,
      sid: session.id,
      sv: user.tokenVersion,
      ch: AuthChannel.ON_SITE_CONTROLLER,
      did: device.id,
      fid: device.farmId,
    });

    return {
      tokenType: 'Bearer' as const,
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresAt: refreshExpiresAt.toISOString(),
      user: this.formatUserResponse(
        user,
        [membership],
        AuthChannel.ON_SITE_CONTROLLER,
      ),
      controller: {
        deviceId: device.id,
        deviceIdentifier: device.deviceIdentifier,
        farmId: device.farmId,
        deviceType: device.deviceType,
      },
    };
  }

  async refresh(
    req: AuthenticatedRequest,
    dto: RefreshTokenDto,
    res: Response,
  ) {
    const cookieRefresh = req.cookies?.[REFRESH_TOKEN_COOKIE];
    const isCookieTransport = Boolean(cookieRefresh);
    const rawRefreshToken = cookieRefresh ?? dto.refreshToken;

    if (!rawRefreshToken) {
      throw new UnauthorizedException('Refresh token is required.');
    }

    const tokenHash = hashSha256(rawRefreshToken);
    const deviceIdHeader = this.readHeader(req, DEVICE_ID_HEADER);
    const deviceKeyHeader = this.readHeader(req, DEVICE_KEY_HEADER);

    let verifiedDevice: AuthenticatedDevice | null = null;
    if (!isCookieTransport && (deviceIdHeader || deviceKeyHeader)) {
      verifiedDevice = await this.deviceAuthService.verifyDeviceCredentials(
        deviceIdHeader,
        deviceKeyHeader,
      );
    }

    type RefreshOutcome =
      | { kind: 'unauthorized'; message: string; clearCookies: boolean }
      | { kind: 'forbidden'; message: string; clearCookies: boolean }
      | {
          kind: 'rotated';
          user: UserEntity;
          memberships: FarmMembershipEntity[];
          activeControllerMembership: FarmMembershipEntity | null;
          channel: AuthChannel;
          rotatedSession: AuthSessionEntity;
          nextRawRefreshToken: string;
          nextRefreshExpiresAt: Date;
        };

    // Perform lock -> validate -> rotate/revoke atomically so concurrent refreshes
    // with the same token serialize via SELECT ... FOR UPDATE and cannot mint two sessions,
    // while returning outcomes before throwing so revocation commits durably.
    const outcome = await this.dataSource.transaction<RefreshOutcome>(
      async (manager) => {
        const existingSession = await manager
          .createQueryBuilder(AuthSessionEntity, 'session')
          .setLock('pessimistic_write')
          .addSelect('session.refreshTokenHash')
          .where('session.refreshTokenHash = :tokenHash', { tokenHash })
          .getOne();

        if (!existingSession) {
          return {
            kind: 'unauthorized',
            message: 'Invalid refresh token.',
            clearCookies: isCookieTransport,
          };
        }

        const now = new Date();

        // Refresh token reuse / concurrent replay detection: revoke entire family.
        if (existingSession.revokedAt !== null) {
          await manager.update(
            AuthSessionEntity,
            { familyId: existingSession.familyId, revokedAt: IsNull() },
            { revokedAt: now },
          );
          this.logger.warn(
            `Refresh token reuse detected for session family ${existingSession.familyId}; family revoked.`,
          );
          return {
            kind: 'unauthorized',
            message: 'Refresh token reuse detected. Session family revoked.',
            clearCookies: isCookieTransport,
          };
        }

        if (existingSession.expiresAt.getTime() <= now.getTime()) {
          await manager.update(
            AuthSessionEntity,
            { id: existingSession.id },
            { revokedAt: now },
          );
          return {
            kind: 'unauthorized',
            message: 'Refresh token expired.',
            clearCookies: isCookieTransport,
          };
        }

        if (
          existingSession.channel === AuthChannel.SMARTPHONE &&
          !isCookieTransport
        ) {
          return {
            kind: 'unauthorized',
            message: 'Smartphone sessions must refresh using HttpOnly cookies.',
            clearCookies: false,
          };
        }

        if (existingSession.channel === AuthChannel.ON_SITE_CONTROLLER) {
          if (isCookieTransport) {
            return {
              kind: 'unauthorized',
              message:
                'Controller sessions must refresh using controller credentials.',
              clearCookies: true,
            };
          }
          if (
            !verifiedDevice ||
            verifiedDevice.id !== existingSession.deviceId ||
            verifiedDevice.farmId !== existingSession.farmId
          ) {
            return {
              kind: 'unauthorized',
              message:
                'Controller session does not match authenticated device.',
              clearCookies: false,
            };
          }
        }

        const user = await manager.findOne(UserEntity, {
          where: { id: existingSession.userId },
        });
        if (!user || user.status !== UserStatus.ACTIVE) {
          await manager.update(
            AuthSessionEntity,
            { familyId: existingSession.familyId, revokedAt: IsNull() },
            { revokedAt: now },
          );
          return {
            kind: 'unauthorized',
            message: 'Account is not active.',
            clearCookies: isCookieTransport,
          };
        }

        const memberships = await manager
          .createQueryBuilder(FarmMembershipEntity, 'membership')
          .innerJoinAndSelect('membership.farm', 'farm', 'farm.isActive = :farmActive', {
            farmActive: true,
          })
          .where('membership.userId = :userId', { userId: user.id })
          .andWhere('membership.isActive = :isActive', { isActive: true })
          .getMany();

        if (
          existingSession.channel === AuthChannel.SMARTPHONE &&
          !this.canUseSmartphoneChannel(user, memberships)
        ) {
          await manager.update(
            AuthSessionEntity,
            { familyId: existingSession.familyId, revokedAt: IsNull() },
            { revokedAt: now },
          );
          return {
            kind: 'forbidden',
            message:
              'Smartphone channel access is no longer authorized for this account.',
            clearCookies: true,
          };
        }

        let activeControllerMembership: FarmMembershipEntity | null = null;
        if (existingSession.channel === AuthChannel.ON_SITE_CONTROLLER) {
          activeControllerMembership =
            memberships.find((m) => m.farmId === existingSession.farmId) ??
            null;
          if (!activeControllerMembership) {
            await manager.update(
              AuthSessionEntity,
              { familyId: existingSession.familyId, revokedAt: IsNull() },
              { revokedAt: now },
            );
            return {
              kind: 'forbidden',
              message: 'Farm membership is no longer active for this controller.',
              clearCookies: false,
            };
          }
        }

        const nextRawRefreshToken = generateOpaqueSecret(48);
        const nextRefreshExpiresAt = new Date(
          now.getTime() +
            (existingSession.channel === AuthChannel.SMARTPHONE
              ? SMARTPHONE_REFRESH_TTL_MS
              : CONTROLLER_REFRESH_TTL_MS),
        );

        const created = manager.create(AuthSessionEntity, {
          userId: user.id,
          deviceId: existingSession.deviceId,
          farmId: existingSession.farmId,
          familyId: existingSession.familyId,
          refreshTokenHash: hashSha256(nextRawRefreshToken),
          channel: existingSession.channel,
          expiresAt: nextRefreshExpiresAt,
          revokedAt: null,
          replacedBySessionId: null,
          lastUsedAt: now,
        });
        const savedNext = await manager.save(created);
        const updateResult = await manager.update(
          AuthSessionEntity,
          { id: existingSession.id, revokedAt: IsNull() },
          { revokedAt: now, replacedBySessionId: savedNext.id },
        );
        if (updateResult.affected !== 1) {
          await manager.update(
            AuthSessionEntity,
            { familyId: existingSession.familyId, revokedAt: IsNull() },
            { revokedAt: now },
          );
          return {
            kind: 'unauthorized',
            message: 'Refresh token reuse detected. Session family revoked.',
            clearCookies: isCookieTransport,
          };
        }

        return {
          kind: 'rotated',
          user,
          memberships,
          activeControllerMembership,
          channel: existingSession.channel,
          rotatedSession: savedNext,
          nextRawRefreshToken,
          nextRefreshExpiresAt,
        };
      },
    );

    if (outcome.kind === 'unauthorized') {
      if (outcome.clearCookies) {
        this.clearBrowserAuthCookies(res);
      }
      throw new UnauthorizedException(outcome.message);
    }

    if (outcome.kind === 'forbidden') {
      if (outcome.clearCookies) {
        this.clearBrowserAuthCookies(res);
      }
      throw new ForbiddenException(outcome.message);
    }

    const accessToken = await this.signAccessToken({
      sub: outcome.user.id,
      sid: outcome.rotatedSession.id,
      sv: outcome.user.tokenVersion,
      ch: outcome.channel,
      ...(verifiedDevice
        ? { did: verifiedDevice.id, fid: verifiedDevice.farmId }
        : {}),
    });

    if (isCookieTransport) {
      const csrfToken = this.setBrowserAuthCookies(
        res,
        accessToken,
        outcome.nextRawRefreshToken,
      );
      return {
        user: this.formatUserResponse(
          outcome.user,
          outcome.memberships,
          AuthChannel.SMARTPHONE,
        ),
        session: {
          channel: AuthChannel.SMARTPHONE,
          expiresIn: ACCESS_TOKEN_TTL_SECONDS,
          refreshExpiresAt: outcome.nextRefreshExpiresAt.toISOString(),
        },
        csrfToken,
      };
    }

    return {
      tokenType: 'Bearer' as const,
      accessToken,
      refreshToken: outcome.nextRawRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      refreshExpiresAt: outcome.nextRefreshExpiresAt.toISOString(),
      user: this.formatUserResponse(
        outcome.user,
        outcome.activeControllerMembership
          ? [outcome.activeControllerMembership]
          : [],
        AuthChannel.ON_SITE_CONTROLLER,
      ),
      controller: verifiedDevice
        ? {
            deviceId: verifiedDevice.id,
            deviceIdentifier: verifiedDevice.deviceIdentifier,
            farmId: verifiedDevice.farmId,
            deviceType: verifiedDevice.deviceType,
          }
        : undefined,
    };
  }

  async logout(user: AuthenticatedUser, res: Response) {
    await this.sessionRepository.update(
      { familyId: user.familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    if (user.authTransport === 'cookie') {
      this.clearBrowserAuthCookies(res);
    }

    return { message: 'Logged out successfully.' };
  }

  async logoutAll(user: AuthenticatedUser, res: Response) {
    const now = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.increment(UserEntity, { id: user.id }, 'tokenVersion', 1);
      await manager.update(
        AuthSessionEntity,
        { userId: user.id, revokedAt: IsNull() },
        { revokedAt: now },
      );
    });

    if (user.authTransport === 'cookie') {
      this.clearBrowserAuthCookies(res);
    }

    return { message: 'All sessions revoked successfully.' };
  }

  getMe(user: AuthenticatedUser) {
    const scopedMemberships =
      user.channel === AuthChannel.ON_SITE_CONTROLLER && user.boundFarmId
        ? user.memberships.filter((m) => m.farmId === user.boundFarmId)
        : user.memberships;

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      platformRole: user.platformRole,
      platformPermissions: PLATFORM_ROLE_PERMISSIONS[user.platformRole],
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      channel: user.channel,
      deviceId: user.deviceId,
      boundFarmId: user.boundFarmId,
      memberships: scopedMemberships.map((m) => ({
        farmName: m.farmName,
        farmId: m.farmId,
        role: m.role,
        permissions: getPermissionsForFarmRole(m.role, user.channel),
      })),
    };
  }

  async changePassword(
    user: AuthenticatedUser,
    dto: ChangePasswordDto,
    res: Response,
  ) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from the current password.',
      );
    }

    const dbUser = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id: user.id })
      .getOne();

    const currentValid = await this.passwordHasher.verify(
      dto.currentPassword,
      dbUser?.passwordHash,
    );
    if (!dbUser || !currentValid) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const nextHash = await this.passwordHasher.hash(dto.newPassword);
    const now = new Date();

    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        UserEntity,
        { id: dbUser.id },
        {
          passwordHash: nextHash,
          mustChangePassword: false,
          tokenVersion: dbUser.tokenVersion + 1,
        },
      );
      await manager.update(
        AuthSessionEntity,
        { userId: dbUser.id, revokedAt: IsNull() },
        { revokedAt: now },
      );
    });

    if (user.authTransport === 'cookie') {
      this.clearBrowserAuthCookies(res);
    }

    return { message: 'Password updated successfully. Please sign in again.' };
  }

  canUseSmartphoneChannel(
    user: Pick<UserEntity, 'platformRole'>,
    memberships: Pick<FarmMembershipEntity, 'role'>[],
  ): boolean {
    if (user.platformRole === PlatformRole.SUPER_ADMIN) {
      return true;
    }
    return memberships.some(
      (m) =>
        m.role === FarmRole.FARM_OWNER || m.role === FarmRole.FARM_MANAGER,
    );
  }

  private async loadActiveMemberships(
    userId: string,
  ): Promise<FarmMembershipEntity[]> {
    return this.membershipRepository
      .createQueryBuilder('membership')
      .innerJoinAndSelect('membership.farm', 'farm', 'farm.isActive = :farmActive', {
        farmActive: true,
      })
      .where('membership.userId = :userId', { userId })
      .andWhere('membership.isActive = :isActive', { isActive: true })
      .getMany();
  }

  private async signAccessToken(payload: AccessTokenPayload): Promise<string> {
    const authConfig = readAuthConfig(this.configService);
    return this.jwtService.signAsync(payload, {
      secret: authConfig.jwtAccessSecret,
      algorithm: JWT_ALGORITHM,
      issuer: authConfig.jwtIssuer,
      audience: authConfig.jwtAudience,
      expiresIn: ACCESS_TOKEN_TTL_LABEL,
    });
  }

  private setBrowserAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string,
  ): string {
    const authConfig = readAuthConfig(this.configService);
    const csrfToken = generateOpaqueSecret(32);

    res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
      httpOnly: true,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/api/v1',
      maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
    });

    res.cookie(REFRESH_TOKEN_COOKIE, refreshToken, {
      httpOnly: true,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/api/v1/auth',
      maxAge: SMARTPHONE_REFRESH_TTL_MS,
    });

    res.cookie(CSRF_TOKEN_COOKIE, csrfToken, {
      httpOnly: false,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/',
      maxAge: SMARTPHONE_REFRESH_TTL_MS,
    });

    return csrfToken;
  }

  private clearBrowserAuthCookies(res: Response): void {
    const authConfig = readAuthConfig(this.configService);
    res.clearCookie(ACCESS_TOKEN_COOKIE, {
      httpOnly: true,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/api/v1',
    });
    res.clearCookie(REFRESH_TOKEN_COOKIE, {
      httpOnly: true,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/api/v1/auth',
    });
    res.clearCookie(CSRF_TOKEN_COOKIE, {
      httpOnly: false,
      secure: authConfig.cookieSecure,
      sameSite: authConfig.cookieSameSite,
      path: '/',
    });
  }

  private formatUserResponse(
    user: UserEntity,
    memberships: FarmMembershipEntity[],
    channel: AuthChannel,
  ) {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      platformRole: user.platformRole,
      platformPermissions: PLATFORM_ROLE_PERMISSIONS[user.platformRole],
      status: user.status,
      mustChangePassword: user.mustChangePassword,
      memberships: memberships.map((m) => ({
        farmName: m.farm?.name,
        farmId: m.farmId,
        role: m.role,
        permissions: getPermissionsForFarmRole(m.role, channel),
      })),
    };
  }

  private readHeader(
    req: AuthenticatedRequest,
    headerName: string,
  ): string | undefined {
    const raw = req.headers[headerName];
    if (Array.isArray(raw)) {
      return raw[0];
    }
    return typeof raw === 'string' ? raw : undefined;
  }
}
