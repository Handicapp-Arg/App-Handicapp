import { IsEnum, IsDateString, IsString, IsOptional, IsNotEmpty } from 'class-validator';
import { Transform } from 'class-transformer';
import { MedicalRecordType } from '../medical-record.entity';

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

  @IsOptional()
  @IsString()
  notes?: string;
}
