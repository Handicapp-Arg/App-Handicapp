import { IsMicrochip, IsRenspa, NormalizarMicrochip, NormalizarRenspa } from '../../common/validadores';
import { IsOptional, IsNotEmpty, IsDateString, IsUUID, IsString, IsEnum, IsInt, Min, Max } from 'class-validator';

export class UpdateHorseDto {
  @IsOptional()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsDateString()
  birth_date?: string | null;

  @IsOptional()
  @IsUUID()
  establishment_id?: string | null;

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
  breed_id?: string | null;

  @IsOptional()
  @IsUUID()
  activity_id?: string | null;

  @IsOptional()
  @IsEnum(['macho', 'hembra', 'castrado'])
  sex?: 'macho' | 'hembra' | 'castrado' | null;

  @IsOptional()
  @IsString()
  color?: string | null;

  @IsOptional()
  @IsInt()
  @Min(80)
  @Max(220)
  height_cm?: number | null;
}
