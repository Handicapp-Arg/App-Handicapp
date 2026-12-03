import { IsEnum, IsDateString, IsOptional, IsNotEmpty, IsIn, IsBoolean, Matches } from 'class-validator';
import { EventType, ExpenseCategory } from '../event.entity';

export class UpdateEventDto {
  @IsOptional()
  @IsEnum(EventType)
  type?: EventType;

  @IsOptional()
  @IsNotEmpty()
  description?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  // Monto positivo con hasta dos decimales: `IsNumberString` aceptaba "-500".
  @IsOptional()
  @Matches(/^\d+(\.\d{1,2})?$/, { message: 'El monto tiene que ser un número positivo' })
  amount?: string;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  currency?: 'ARS' | 'USD';

  @IsOptional()
  @IsBoolean()
  is_public?: boolean;

  @IsOptional()
  @IsEnum(ExpenseCategory)
  expense_category?: ExpenseCategory;
}
