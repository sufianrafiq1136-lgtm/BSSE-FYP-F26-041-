import {
  IsUUID,
  IsString,
  Length,
  IsInt,
  Min,
  Max,
  IsNumber,
  IsOptional,
  Matches,
  IsIn,
  IsDateString,
} from 'class-validator';

export class BatchDto {
  @IsUUID() shedId: string;
  @Matches(/^[A-Za-z0-9_-]{1,64}$/) code: string;
  @IsString() @Length(1, 100) @Matches(/\S/) breed: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  placement: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  expected: string;
  @IsInt() @Min(1) @Max(2147483647) chicks: number;
  @IsNumber() @Min(0.001) @Max(10000) initialWeight: number;
  @IsIn(['Planned', 'Active']) status: 'Planned' | 'Active';
  @IsOptional() @IsNumber() @Min(0) waterMin?: number;
  @IsOptional() @IsNumber() @Min(0.001) waterMax?: number;
}
export class CapacityDto {
  @IsInt() @Min(1) @Max(2147483647) capacity: number;
}
export class LifecycleDto {
  @IsIn(['Active', 'Completed', 'Cancelled']) status:
    'Active' | 'Completed' | 'Cancelled';
}
export class DailyDto {
  @IsUUID() requestKey: string;
  @IsUUID() accountId: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) day: string;
  @IsInt() @Min(0) @Max(2147483647) mortality: number;
  @IsInt() @Min(0) @Max(2147483647) culls: number;
  @IsNumber() @Min(0) @Max(1e9) feed: number;
  @IsNumber() @Min(0) @Max(1e9) water: number;
  @IsInt() @Min(0) @Max(2147483647) sample: number;
  @IsOptional() @IsNumber() @Min(0.001) @Max(100000) weight?: number | null;
  @IsString() @Length(0, 2000) notes: string;
}
export class CorrectionDto extends DailyDto {
  @IsInt() @Min(1) version: number;
}
