import {
  IsEnum,
  IsNotEmpty,
  IsDateString,
  IsUUID,
  IsOptional,
  IsIn,
  Matches,
  ArrayNotEmpty,
  ArrayMaxSize,
  IsArray,
} from 'class-validator';
import { EventType, ExpenseCategory } from '../event.entity';

export class CreateBulkEventDto {
  @IsEnum(EventType)
  type: EventType;

  @IsNotEmpty()
  description: string;

  @IsDateString()
  date: string;

  @IsArray()
  @ArrayNotEmpty({ message: 'Debés seleccionar al menos un caballo' })
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  horse_ids: string[];

  @IsOptional()
  @Matches(/^\d{2}:\d{2}$/)
  event_time?: string;

  // Monto POR CABALLO, positivo con hasta dos decimales (igual que el alta individual).
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'El monto tiene que ser un número positivo' })
  amount?: string;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  currency?: 'ARS' | 'USD';

  /** Categoría del gasto (solo se guarda si `type` es `gasto`). */
  @IsOptional()
  @IsEnum(ExpenseCategory)
  expense_category?: ExpenseCategory;
}
