import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
} from 'class-validator';
import { FarmRole, UserStatus } from '../database/entities';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class NameDto {
  @Transform(trim) @IsString() @Length(2, 150) name: string;
}

export class FarmDto extends NameDto {
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{2,64}$/, {
    message:
      'Farm code must be 2 to 64 characters using letters, numbers, dashes, or underscores.',
  })
  code: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Maximum owners must be a whole number.' })
  @Min(1, { message: 'Maximum owners must be at least 1.' })
  maxOwners?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class FarmEditDto extends FarmDto {
  @IsBoolean()
  declare isActive: boolean;
}

export class ShedEditDto extends NameDto {
  @IsBoolean() isActive: boolean;
}

export class AccountDto {
  @Transform(trim) @Length(2, 150) fullName: string;
  @Transform(trim) @Matches(/^[a-z0-9._-]{3,100}$/) username: string;
  @IsString() @Length(12, 128) password: string;
}

export class StaffDto extends AccountDto {
  @IsEnum(FarmRole) role: FarmRole;
}

export class MembershipEditDto {
  @IsEnum(FarmRole) role: FarmRole;
  @IsBoolean() isActive: boolean;
}

export class OwnerAssignmentDto {
  @IsUUID() userId: string;
}

export class OwnerStatusDto {
  @IsEnum(UserStatus) status: UserStatus;
}

export class AssignmentStatusDto {
  @IsBoolean() isActive: boolean;

  @IsOptional()
  @IsUUID()
  targetFarmId?: string;
}
