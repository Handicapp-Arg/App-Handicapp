import { IsMicrochip, IsRenspa, NormalizarMicrochip, NormalizarRenspa } from '../../common/validadores';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsDateString, IsUUID, IsString, IsEnum, IsInt, Min, Max, MaxLength } from 'class-validator';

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
