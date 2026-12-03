import { IsMicrochip, IsRenspa, NormalizarMicrochip, NormalizarRenspa } from '../../common/validadores';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsDateString, IsUUID, IsString, IsEnum, IsInt, Min, Max } from 'class-validator';

export class CreateHorseDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsNotEmpty({ message: 'Poné el nombre del caballo' })
  name: string;

  @IsOptional()
  @IsDateString()
  birth_date?: string;

  @IsOptional()
  @IsUUID()
  owner_id?: string;

  @IsOptional()
  @IsUUID()
  establishment_id?: string;

  @IsOptional()
  @NormalizarMicrochip()
  @IsMicrochip()
  microchip?: string | null;

  @IsOptional()
  @NormalizarRenspa()
  @IsRenspa()
  renspa?: string | null;

  @IsOptional()
  @IsUUID()
  breed_id?: string;

  @IsOptional()
  @IsUUID()
  activity_id?: string;

  @IsOptional()
  @IsEnum(['macho', 'hembra', 'castrado'])
  sex?: 'macho' | 'hembra' | 'castrado';

  @IsOptional()
  @IsString()
  color?: string;

  @IsOptional()
  @IsInt()
  @Min(80)
  @Max(220)
  height_cm?: number;
}
