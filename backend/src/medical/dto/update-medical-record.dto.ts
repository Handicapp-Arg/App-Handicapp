import {
  IsEnum,
  IsDateString,
  IsString,
  IsOptional,
  IsNotEmpty,
  IsIn,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { MedicalRecordType, RESULTADOS_ANALISIS, type ResultadoAnalisis } from '../medical-record.entity';

/** Corrección de un registro. Lo que no viene no se toca; `null` borra el dato. */
export class UpdateMedicalRecordDto {
  @IsOptional()
  @IsEnum(MedicalRecordType)
  type?: MedicalRecordType;

  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Poné el nombre del registro' })
  name?: string;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.next_due !== null)
  @IsDateString()
  next_due?: string | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.brand !== null)
  @IsString()
  brand?: string | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.batch !== null)
  @IsString()
  batch?: string | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.result !== null)
  @IsIn(RESULTADOS_ANALISIS, { message: 'El resultado es negativo, positivo o pendiente' })
  result?: ResultadoAnalisis | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.laboratory !== null)
  @IsString()
  @MaxLength(120)
  laboratory?: string | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.protocol_number !== null)
  @IsString()
  @MaxLength(60)
  protocol_number?: string | null;

  @IsOptional()
  @ValidateIf((o: UpdateMedicalRecordDto) => o.notes !== null)
  @IsString()
  notes?: string | null;
}
