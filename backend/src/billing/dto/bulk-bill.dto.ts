import {
  ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsNotEmpty, IsNumber, IsOptional,
  IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { CATEGORIAS_FACTURA, type CategoriaFactura } from '../bill.entity';

/**
 * Cuerpo de `POST /billing/bulk`: la misma factura para varios caballos (o
 * para todos los del establecimiento). Se genera UNA por caballo, dirigida a
 * su dueño y ya enviada.
 */
export class BulkBillDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Poné el concepto' })
  @MaxLength(200)
  concept: string;

  @IsOptional()
  @IsIn([...CATEGORIAS_FACTURA])
  category?: CategoriaFactura;

  /** Monto POR CABALLO. */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'El monto tiene que ser mayor a cero' })
  @Max(99999999)
  amount: number;

  /** Fecha de la factura (YYYY-MM-DD). */
  @IsDateString()
  date: string;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  currency?: 'ARS' | 'USD';

  /** Caballos a facturar. Se ignora si `all_horses` es true. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsUUID('4', { each: true })
  horse_ids?: string[];

  /** true = todos los caballos del establecimiento que tengan un dueño distinto de él. */
  @IsOptional()
  @IsBoolean()
  all_horses?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** Solo admin: a nombre de qué establecimiento se emite. */
  @IsOptional()
  @IsUUID()
  establishment_id?: string;
}
