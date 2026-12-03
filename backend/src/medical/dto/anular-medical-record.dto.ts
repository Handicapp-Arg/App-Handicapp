import { IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class AnularMedicalRecordDto {
  @IsString({ message: 'Contá por qué se anula el registro' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MinLength(3, {
    message: 'Contá por qué se anula el registro (mínimo 3 letras)',
  })
  @MaxLength(500, { message: 'El motivo puede tener hasta 500 caracteres' })
  motivo: string;
}
