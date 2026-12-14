import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ControllerDeviceType } from '../../database/entities';

function trimString({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export class LoginDto {
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  identifier: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class ControllerLoginDto {
  @Transform(trimString)
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  username: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password: string;
}

export class RefreshTokenDto {
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(256)
  refreshToken?: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword: string;
}

export class CreateControllerDeviceDto {
  @Transform(trimString)
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name: string;

  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MinLength(4)
  @MaxLength(128)
  @Matches(/^[a-zA-Z0-9._-]+$/, {
    message:
      'deviceIdentifier may contain only letters, digits, dots, underscores, and hyphens',
  })
  deviceIdentifier?: string;

  @IsOptional()
  @IsEnum(ControllerDeviceType)
  deviceType?: ControllerDeviceType;
}
