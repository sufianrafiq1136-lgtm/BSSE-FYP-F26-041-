import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import type { AllocationMethod } from './power-state';

export class PowerFilterDto {
  @IsOptional() @IsUUID() nodeId?: string;
  @IsOptional() @IsIn(['physical', 'simulator']) source?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

export class PowerConfigDto {
  @IsNumber() @Min(0) @Max(1000) mainOnThresholdAmps: number;
  @IsNumber() @Min(0) @Max(1000) mainOffThresholdAmps: number;
  @IsInt() @Min(1) @Max(20) mainDebounceSamples: number;
  @IsNumber() @Min(0) @Max(1000) generatorOnThresholdAmps: number;
  @IsNumber() @Min(0) @Max(1000) generatorOffThresholdAmps: number;
  @IsInt() @Min(1) @Max(20) generatorDebounceSamples: number;
  @IsInt() @Min(30) @Max(86400) staleTimeoutSeconds: number;
  @IsNumber() @Min(0.01) @Max(500) dieselRateLph: number;
  @IsNumber() @Min(0) @Max(100000) defaultDieselPricePkr: number;
}

export class HourMeterDto {
  @IsUUID() requestId: string;
  @IsUUID() nodeId: string;
  @IsISO8601({ strict: true }) recordedAt: string;
  @IsNumber() @Min(0) @Max(1000000) meterHours: number;
  @IsOptional() @IsString() @Length(0, 1000) notes?: string;
}

export class DieselLogDto {
  @IsUUID() requestId: string;
  @IsOptional() @IsUUID() nodeId?: string;
  @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) day: string;
  @IsNumber() @Min(0.001) @Max(1000000) actualLiters: number;
  @IsNumber() @Min(0) @Max(100000) unitPricePkr: number;
  @IsNumber() @Min(0.01) @Max(1000000000) totalCostPkr: number;
  @IsString() @Length(1, 1000) notes: string;
}

export class AllocationShareDto {
  @IsUUID() batchId: string;
  @IsOptional() @IsNumber() @Min(0.01) @Max(100) percent?: number;
}

export class AllocateDieselDto {
  @IsUUID() requestId: string;
  @IsIn([
    'single_batch',
    'equal_split',
    'bird_count_weighted',
    'custom_percentage',
  ])
  method: AllocationMethod;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AllocationShareDto)
  batches: AllocationShareDto[];
}
