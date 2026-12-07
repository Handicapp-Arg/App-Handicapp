import { Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { AuditoriaService } from './auditoria.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import type { User } from '../auth/user.entity';

class PaginaDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

class FiltroAuditoriaDto extends PaginaDto {
  @IsOptional()
  @IsUUID()
  horse_id?: string;

  @IsOptional()
  @IsIn(['registro_sanitario', 'caballo', 'certificado', 'libreta', 'caballeriza', 'veterinario'])
  entidad?: string;

  @IsOptional()
  @IsUUID()
  entidad_id?: string;

  @IsOptional()
  @IsString()
  accion?: string;

  @IsOptional()
  @IsUUID()
  actor_id?: string;

  @IsOptional()
  @IsDateString()
  desde?: string;

  @IsOptional()
  @IsDateString()
  hasta?: string;
}

/**
 * Consulta del registro de auditoría. SOLO LECTURA: este controlador no tiene
 * (ni debe tener) rutas POST, PATCH, PUT ni DELETE. Los eventos los agregan
 * los servicios al hacer cada cambio; nadie los edita ni los borra, tampoco el
 * admin. Un test lo verifica.
 */
@ApiTags('auditoria')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller()
export class AuditoriaController {
  constructor(private readonly auditoria: AuditoriaService) {}

  /** Auditoría de un caballo: para sus propietarios y el admin. */
  @Get('horses/:horseId/auditoria')
  deCaballo(
    @Param('horseId', ParseUUIDPipe) horseId: string,
    @Query() q: PaginaDto,
    @GetUser() user: User,
  ) {
    return this.auditoria.deCaballo(horseId, user, q.limit, q.offset);
  }

  /** Consulta general con filtros: solo el admin de la plataforma. */
  @Get('auditoria')
  buscar(@Query() q: FiltroAuditoriaDto, @GetUser() user: User) {
    if (user.role !== 'admin') {
      throw new ForbiddenException('Solo el administrador de la plataforma consulta la auditoría completa');
    }
    return this.auditoria.buscar(
      {
        horseId: q.horse_id,
        entidad: q.entidad,
        entidadId: q.entidad_id,
        accion: q.accion,
        actorId: q.actor_id,
        desde: q.desde,
        hasta: q.hasta,
        limit: q.limit,
        offset: q.offset,
      },
      true,
    );
  }
}
