import {
  IsEnum,
  IsDateString,
  IsString,
  IsOptional,
  IsNotEmpty,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { MedicalRecordType } from '../medical-record.entity';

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
  @ValidateIf((o: UpdateMedicalRecordDto) => o.notes !== null)
  @IsString()
  notes?: string | null;
}
