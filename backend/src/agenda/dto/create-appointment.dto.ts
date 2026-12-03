import {
  IsEnum, IsISO8601, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { AppointmentType } from '../service-appointment.entity';

export class CreateAppointmentDto {
  @IsUUID()
  horse_id: string;

  @IsEnum(AppointmentType)
  type: AppointmentType;

  // La columna es varchar(255): sin el tope, un título largo pasaba la
  // validación y reventaba en Postgres con un 500 en vez de un 400 claro.
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Poné un título' })
  @MaxLength(255)
  title: string;

  @IsISO8601()
  scheduled_at: string;

  @IsOptional()
  @IsString()
  notes?: string;

  /** Quién atiende: texto libre ("Dr. García"), no un usuario de la app. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  professional?: string | null;

  /**
   * Horas de anticipación del aviso. `null` = no avisar.
   *
   * El cliente puede mandar 0 con el mismo sentido (contrato HTTP histórico):
   * se normaliza a `null` ACÁ, una sola vez, para que entidad y cron solo
   * tengan que mirar `IS NOT NULL` y no repetir el "o 0" en cada capa. El
   * `@Transform` corre en el `ValidationPipe` global (`transform: true`)
   * antes de validar, así que `@Min(0)` queda solo para rechazar negativos.
   *
   * El tope de 720 h (30 días) evita que un error de tipeo deje un turno
   * avisando desde un mes antes en cada corrida del cron.
   */
  @IsOptional()
  @Transform(({ value }) => (value === 0 ? null : value))
  @IsInt()
  @Min(0)
  @Max(720)
  remind_hours_before?: number | null;
}
