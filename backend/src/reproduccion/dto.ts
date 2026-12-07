import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import {
  RESULTADOS_CONTROL,
  RESULTADOS_PARTO,
  TIPOS_PERFIL,
  TIPOS_SERVICIO,
  type ResultadoControl,
  type ResultadoParto,
  type TipoPerfil,
  type TipoServicio,
} from './entidades';

/** Día calendario YYYY-MM-DD (como la libreta): sin hora ni zona. */
const DIA = /^\d{4}-\d{2}-\d{2}$/;
const MSJ_DIA = 'La fecha tiene que ser AAAA-MM-DD';

const recortar = () =>
  Transform(({ value }) => (typeof value === 'string' ? value.trim() || null : value));

export class PerfilDto {
  @IsUUID()
  horse_id: string;

  @IsIn(TIPOS_PERFIL, { message: 'Elegí padrillo, yegua o receptora' })
  kind: TipoPerfil;

  @IsOptional()
  @IsBoolean()
  available_for_service?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({}, { message: 'El precio tiene que ser un número' })
  @Min(0)
  service_price?: number | null;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  service_currency?: 'ARS' | 'USD' | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class ActualizarPerfilDto {
  @IsOptional()
  @IsIn(TIPOS_PERFIL)
  kind?: TipoPerfil;

  @IsOptional()
  @IsBoolean()
  available_for_service?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  service_price?: number | null;

  @IsOptional()
  @IsIn(['ARS', 'USD'])
  service_currency?: 'ARS' | 'USD' | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class ServicioDto {
  @IsUUID()
  mare_id: string;

  @IsOptional()
  @IsUUID()
  stallion_id?: string | null;

  /** Padrillo de afuera (si no hay `stallion_id`). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  @recortar()
  stallion_name?: string | null;

  @Matches(DIA, { message: MSJ_DIA })
  service_date: string;

  @IsIn(TIPOS_SERVICIO, { message: 'Tipo de servicio inválido' })
  type: TipoServicio;

  @IsOptional()
  @IsUUID()
  recipient_mare_id?: string | null;

  @IsOptional()
  @IsUUID()
  vet_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @recortar()
  vet_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class ActualizarServicioDto {
  @IsOptional()
  @IsUUID()
  stallion_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @recortar()
  stallion_name?: string | null;

  @IsOptional()
  @Matches(DIA, { message: MSJ_DIA })
  service_date?: string;

  @IsOptional()
  @IsIn(TIPOS_SERVICIO)
  type?: TipoServicio;

  @IsOptional()
  @IsUUID()
  recipient_mare_id?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @recortar()
  vet_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class ControlDto {
  @Matches(DIA, { message: MSJ_DIA })
  check_date: string;

  @IsIn(RESULTADOS_CONTROL, { message: 'Elegí preñada, vacía, dudosa o reabsorción' })
  result: ResultadoControl;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(3)
  embryos?: number | null;

  @IsOptional()
  @IsBoolean()
  heartbeat?: boolean | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  @recortar()
  vet_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class PartoDto {
  @Matches(DIA, { message: MSJ_DIA })
  foaling_date: string;

  @IsIn(RESULTADOS_PARTO, { message: 'Elegí vivo, muerto o aborto' })
  result: ResultadoParto;

  @IsOptional()
  @IsIn(['macho', 'hembra'])
  sex?: 'macho' | 'hembra' | null;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  @recortar()
  color?: string | null;

  /** Nombre del potrillo. Si no viene, "Potrillo/Potranca de <yegua>". */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  @recortar()
  foal_name?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @recortar()
  notes?: string | null;
}

export class TemporadaDto {
  @IsString()
  @MaxLength(60)
  @recortar()
  name: string;

  @Matches(DIA, { message: MSJ_DIA })
  start_date: string;

  @Matches(DIA, { message: MSJ_DIA })
  end_date: string;
}
