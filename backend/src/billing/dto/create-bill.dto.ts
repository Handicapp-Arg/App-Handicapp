import { IsUUID, IsInt, IsArray, IsString, IsNumber, Min, Max, ValidateNested, IsOptional, IsIn, IsNotEmpty, ArrayMinSize, IsBoolean, IsDateString, MaxLength } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CATEGORIAS_FACTURA, type CategoriaFactura } from '../bill.entity';

class BillItemDto {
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

  /** Concepto en una línea (opcional: si falta se arma con los ítems). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  concept?: string;

  @IsOptional()
  @IsIn([...CATEGORIAS_FACTURA])
  category?: CategoriaFactura;

  /** Fecha de la factura (YYYY-MM-DD). Por defecto, hoy. */
  @IsOptional()
  @IsDateString()
  date?: string;

  /** true = se crea ya enviada (impacta directo en la cuenta del propietario). */
  @IsOptional()
  @IsBoolean()
  send?: boolean;
}
