import { IsUUID, IsInt, IsArray, IsString, IsNumber, Min, Max, ValidateNested, IsOptional, IsIn, IsNotEmpty, ArrayMinSize } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class BillItemDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Cada ítem necesita una descripción' })
  description: string;

  @IsNumber()
  @Min(0)
  quantity: number;

  @IsNumber()
  @Min(0)
  unit_price: number;
}

export class CreateBillDto {
  @IsUUID()
  horse_id: string;

  @IsUUID()
  owner_id: string;

  @IsInt() @Min(1) @Max(12)
  month: number;

  @IsInt() @Min(2020) @Max(2100)
  year: number;

  @IsArray()
  @ArrayMinSize(1, { message: 'La factura necesita al menos un ítem' })
  @ValidateNested({ each: true })
  @Type(() => BillItemDto)
  items: BillItemDto[];

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  currency?: 'ARS' | 'USD';
}
