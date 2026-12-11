import { IsBoolean, IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

/** Cuerpo de `PATCH /billing/:id/pay`. */
export class PayBillDto {
  /** false = desmarcar el pago (se cargó por error). Por defecto true. */
  @IsOptional()
  @IsBoolean()
  paid?: boolean;

  /** Fecha del pago (YYYY-MM-DD). Por defecto, hoy (hora de Argentina). */
  @IsOptional()
  @IsDateString()
  paid_date?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
