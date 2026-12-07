import { IsEnum, IsDateString, IsIn, IsString, IsOptional, IsNotEmpty, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { MedicalRecordType, RESULTADOS_ANALISIS, type ResultadoAnalisis } from '../medical-record.entity';

export class CreateMedicalRecordDto {
  @IsEnum(MedicalRecordType)
  type: MedicalRecordType;

  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Poné el nombre del registro' })
  name: string;

  @IsDateString()
  date: string;

  @IsOptional()
  @IsDateString()
  next_due?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  batch?: string;

  /** Resultado del análisis (AIE…). */
  @IsOptional()
  @IsIn(RESULTADOS_ANALISIS, { message: 'El resultado es negativo, positivo o pendiente' })
  result?: ResultadoAnalisis;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  laboratory?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  protocol_number?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
