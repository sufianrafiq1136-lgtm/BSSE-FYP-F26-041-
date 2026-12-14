import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import type {
  AuthenticatedDevice,
  AuthenticatedRequest,
  AuthenticatedUser,
} from '../auth.types';
import {
  AllowPasswordChangeRequired,
  CurrentDevice,
  CurrentUser,
  Public,
} from '../decorators/auth.decorators';
import {
  ChangePasswordDto,
  ControllerLoginDto,
  LoginDto,
  RefreshTokenDto,
} from '../dto/auth.dto';
import { CsrfGuard } from '../guards/csrf.guard';
import { DeviceAuthGuard } from '../guards/device-auth.guard';
import { AuthService } from '../services/auth.service';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.loginSmartphone(dto, res);
  }

  @Public()
  @UseGuards(DeviceAuthGuard)
  @Post('controller/login')
  @HttpCode(HttpStatus.OK)
  controllerLogin(
    @Body() dto: ControllerLoginDto,
    @CurrentDevice() device: AuthenticatedDevice | undefined,
  ) {
    if (!device) {
      throw new UnauthorizedException('Controller device credentials required.');
    }
    return this.authService.loginController(dto, device);
  }

  @Public()
  @UseGuards(CsrfGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(
    @Req() req: AuthenticatedRequest,
    @Body() dto: RefreshTokenDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.refresh(req, dto, res);
  }

  @AllowPasswordChangeRequired()
  @UseGuards(CsrfGuard)
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.authService.logout(user, res);
  }

  @AllowPasswordChangeRequired()
  @UseGuards(CsrfGuard)
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  logoutAll(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.authService.logoutAll(user, res);
  }

  @AllowPasswordChangeRequired()
  @Throttle({ auth: { ttl: 60_000, limit: 60 } })
  @Get('me')
  getMe(@CurrentUser() user: AuthenticatedUser | undefined) {
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.authService.getMe(user);
  }

  @AllowPasswordChangeRequired()
  @UseGuards(CsrfGuard)
  @Patch('password')
  @HttpCode(HttpStatus.OK)
  changePassword(
    @CurrentUser() user: AuthenticatedUser | undefined,
    @Body() dto: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.authService.changePassword(user, dto, res);
  }
}
