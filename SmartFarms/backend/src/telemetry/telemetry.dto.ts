import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
  Matches,
} from 'class-validator';
export class PolicyDto {
  @IsNumber() @Min(-1000) @Max(1000000) min: number;
  @IsNumber() @Min(-1000) @Max(1000000) max: number;
  @IsNumber() @Min(0.001) @Max(1000000) jumpPerMinute: number;
  @IsInt() @Min(3) @Max(100) stuckSamples: number;
  @IsNumber() @Min(0) @Max(1000) stuckTolerance: number;
  @IsNumber() @Min(0.001) @Max(1000000) drift: number;
  @IsInt() @Min(2) @Max(100) silentIntervals: number;
  @IsInt() @Min(1) @Max(86400) clockSeconds: number;
}
export class NodeDto {
  @IsString() @Matches(/^[a-zA-Z0-9_-]{3,100}$/) identifier: string;
  @IsString() @Length(1, 120) name: string;
  @IsUUID() shedId: string;
  @IsUUID() controllerId: string;
  @IsIn([
    'temperature',
    'humidity',
    'ammonia',
    'co2',
    'main_current',
    'generator_current',
  ])
  type: string;
  @IsIn(['physical', 'simulator']) source: string;
  @IsISO8601({ strict: true }) installedAt: string;
  @IsInt() @Min(1) @Max(86400) intervalSeconds: number;
}
export class NodeSettingsDto {
  @IsInt() @Min(1) @Max(86400) intervalSeconds: number;
  @IsBoolean() enabled: boolean;
  @ValidateNested() @Type(() => PolicyDto) policy: PolicyDto;
}
export class ReadingDto {
  @IsUUID() id: string;
  @IsUUID() nodeId: string;
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) sequence: number;
  @IsISO8601({ strict: true }) measuredAt: string;
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-1000000)
  @Max(1000000)
  value: number;
}
export class UploadDto {
  @IsIn(['physical', 'simulator']) source: string;
  @IsISO8601({ strict: true }) sentAt: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ReadingDto)
  readings: ReadingDto[];
}
export class SingleDto extends ReadingDto {
  @IsIn(['physical', 'simulator']) source: string;
  @IsISO8601({ strict: true }) sentAt: string;
}
export class FilterDto {
  @IsOptional() @IsUUID() shedId?: string;
  @IsOptional() @IsUUID() nodeId?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional() @IsIn(['physical', 'simulator']) source?: string;
  @IsOptional() @IsIn(['minute', 'hour', 'day']) bucket?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}
export class ReviewDto {
  @IsIn(['suspected', 'confirmed', 'dismissed']) assessment: string;
  @IsBoolean() resolved: boolean;
  @IsString() @Length(1, 2000) notes: string;
}
export class CalibrationDto {
  @IsUUID() requestId: string;
  @IsISO8601({ strict: true }) measuredAt: string;
  @IsString() @Length(1, 200) referenceInstrument: string;
  @IsNumber() @Min(-1000000) @Max(1000000) sensorValue: number;
  @IsNumber() @Min(-1000000) @Max(1000000) referenceValue: number;
  @IsString() @Length(0, 2000) notes: string;
}
