import { Type } from 'class-transformer';
import {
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
} from 'class-validator';

export class HeatStressConfigDto {
  @IsString() @Length(2, 40) defaultBreed: string;
  @IsNumber() @Min(0.5) @Max(10) mediumTempExcessC: number;
  @IsNumber() @Min(1.0) @Max(15) highTempExcessC: number;
  @IsNumber() @Min(15) @Max(40) mediumThi: number;
  @IsNumber() @Min(18) @Max(45) highThi: number;
  @IsNumber() @Min(0) @Max(5) hysteresisTempC: number;
  @IsNumber() @Min(0) @Max(5) hysteresisThi: number;
  @IsNumber() @Min(1) @Max(100) ammoniaMediumPpm: number;
  @IsNumber() @Min(2) @Max(200) ammoniaHighPpm: number;
  @IsNumber() @Min(500) @Max(10000) co2MediumPpm: number;
  @IsNumber() @Min(800) @Max(20000) co2HighPpm: number;
  @IsNumber() @Min(50) @Max(98) humidityHighRh: number;
  @IsInt() @Min(60) @Max(86400) staleTimeoutSeconds: number;
  @IsOptional() @IsString() @Length(0, 150) locationName?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) latitude?: number | null;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) longitude?: number | null;
  @IsBoolean() weatherEnabled: boolean;
}

export class SimulatedWeatherDto {
  @IsNumber() @Min(-40) @Max(65) outsideTempC: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) outsideHumidity?: number;
  @IsOptional() @IsNumber() @Min(-40) @Max(65) forecast1hTempC?: number;
  @IsOptional() @IsNumber() @Min(-40) @Max(65) forecast2hTempC?: number;
  @IsOptional() @IsNumber() @Min(-40) @Max(65) forecast3hTempC?: number;
}

export class HeatStressFilterDto {
  @IsOptional() @IsUUID() shedId?: string;
  @IsOptional() @IsIn(['Low', 'Medium', 'High', 'Unknown']) riskLevel?: string;
  @IsOptional() @IsISO8601({ strict: true }) from?: string;
  @IsOptional() @IsISO8601({ strict: true }) to?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}
