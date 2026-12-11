import { IsMicrochip, IsRenspa, NormalizarMicrochip, NormalizarRenspa } from '../../common/validadores';
import { Transform } from 'class-transformer';
import { IsOptional, IsNotEmpty, IsDateString, IsUUID, IsString, IsEnum, IsInt, Min, Max, MaxLength } from 'class-validator';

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

  /** Número o código interno del haras/stud ("214", "A-12"). Vacío = sin número. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(20)
  internal_number?: string | null;

  /** Campo donde está. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(60)
  field_name?: string | null;

  /** Lote donde está. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value))
  @IsString()
  @MaxLength(60)
  lot_name?: string | null;
}
