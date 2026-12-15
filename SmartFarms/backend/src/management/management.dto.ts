import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsString,
  Length,
  Matches,
  IsUUID,
} from 'class-validator';
import { FarmRole, UserStatus } from '../database/entities';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class NameDto {
  @Transform(trim) @IsString() @Length(2, 150) name: string;
}
export class FarmDto extends NameDto {
  @Matches(/^[A-Za-z0-9_-]{2,64}$/) code: string;
}
export class FarmEditDto extends FarmDto {
  @IsBoolean() isActive: boolean;
}
export class ShedEditDto extends NameDto {
  @IsBoolean() isActive: boolean;
}
export class AccountDto {
  @Transform(trim) @Length(2, 150) fullName: string;
  @Matches(/^[a-z0-9._-]{3,100}$/) username: string;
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
}
