import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AuthSessionEntity,
  ControllerDeviceEntity,
  FarmEntity,
  FarmMembershipEntity,
  UserEntity,
} from '../database/entities';
import { readAuthConfig } from './auth.config';
import { ACCESS_TOKEN_TTL_LABEL, JWT_ALGORITHM } from './auth.constants';
import { AuthController } from './controllers/auth.controller';
import { ControllerDevicesController } from './controllers/controller-devices.controller';
import { PasswordHasherService } from './crypto/password-hasher.service';
import { CsrfGuard } from './guards/csrf.guard';
import { DeviceAuthGuard } from './guards/device-auth.guard';
import { FarmScopeGuard } from './guards/farm-scope.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RbacGuard } from './guards/rbac.guard';
import { AuthService } from './services/auth.service';
import { DeviceAuthService } from './services/device-auth.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      FarmEntity,
      FarmMembershipEntity,
      ControllerDeviceEntity,
      AuthSessionEntity,
    ]),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const authConfig = readAuthConfig(config);
        return {
          secret: authConfig.jwtAccessSecret,
          signOptions: {
            algorithm: JWT_ALGORITHM,
            issuer: authConfig.jwtIssuer,
            audience: authConfig.jwtAudience,
            expiresIn: ACCESS_TOKEN_TTL_LABEL,
          },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          name: 'auth',
          ttl: Number(config.get<string>('AUTH_THROTTLE_TTL_MS', '60000')),
          limit: Number(config.get<string>('AUTH_THROTTLE_LIMIT', '10')),
        },
      ],
    }),
  ],
  controllers: [AuthController, ControllerDevicesController],
  providers: [
    PasswordHasherService,
    DeviceAuthService,
    AuthService,
    CsrfGuard,
    DeviceAuthGuard,
    FarmScopeGuard,
    RbacGuard,
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
  exports: [
    TypeOrmModule,
    PasswordHasherService,
    DeviceAuthService,
    AuthService,
    CsrfGuard,
    DeviceAuthGuard,
    FarmScopeGuard,
    RbacGuard,
  ],
})
export class AuthModule {}
