import {
  IsUUID,
  IsIn,
  IsString,
  Length,
  Matches,
  IsDateString,
  IsOptional,
  IsInt,
  Min,
  Max,
  IsBoolean,
} from 'class-validator';
const money = /^(?:0|[1-9]\d{0,13})(?:\.\d{1,2})?$/;
const quantity = /^(?:0|[1-9]\d{0,12})(?:\.\d{1,3})?$/;
class EntryDto {
  @IsUUID() requestKey: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) day: string;
  @Matches(money) amount: string;
  @IsOptional() @Matches(money) unitCost?: string;
}
export class ExpenseDto extends EntryDto {
  @IsIn(['Chicks', 'Feed', 'Medicine', 'Diesel']) category: string;
  @IsOptional() @Matches(quantity) quantity?: string;
  @IsString() @Length(1, 1000) @Matches(/\S/) notes: string;
  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/)
  dieselRef?: string;
}
export class SaleDto extends EntryDto {
  @IsInt() @Min(1) @Max(2147483647) birds: number;
  @Matches(quantity) weightKg: string;
  @IsOptional() @IsString() @Length(0, 1000) notes?: string;
}
export class ExpenseCorrectionDto extends ExpenseDto {
  @IsInt() @Min(1) version: number;
}
export class SaleCorrectionDto extends SaleDto {
  @IsInt() @Min(1) version: number;
}
export class CloseDto {
  @IsUUID() requestKey: string;
  @IsBoolean() finalized: boolean;
}
