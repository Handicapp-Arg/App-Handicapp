import { Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';
import { AuditoriaService, type FormatoExportAuditoria } from './auditoria.service';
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
  @IsIn(['registro_sanitario', 'caballo', 'certificado', 'libreta', 'caballeriza', 'veterinario', 'auditoria'])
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

class FormatoAuditoriaDto {
  @IsOptional()
  @IsIn(['json', 'csv'], { message: 'El formato es json o csv' })
  formato?: FormatoExportAuditoria;
}

function soloAdmin(user: User, que: string): void {
  if (user.role !== 'admin') {
    throw new ForbiddenException(`Solo el administrador de la plataforma ${que}`);
  }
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

  /**
   * Recorre la cadena de hashes entera y reporta la primera ruptura (una fila
   * modificada, borrada o intercalada). Solo el admin.
   */
  @Get('auditoria/verificar')
  verificar(@GetUser() user: User) {
    soloAdmin(user, 'verifica la auditoría');
    return this.auditoria.verificar();
  }

  /**
   * Exportación de la auditoría completa (JSON o CSV) para entregar a SENASA.
   * Sale de a pedazos (no arma todo en memoria) y el JSON cierra con la
   * verificación de la cadena. Solo el admin; queda auditada.
   */
  @Get('auditoria/exportacion')
  async exportar(@Query() q: FormatoAuditoriaDto, @GetUser() user: User, @Res() res: Response) {
    soloAdmin(user, 'exporta la auditoría');
    const formato = q.formato ?? 'json';
    const dia = new Date().toISOString().slice(0, 10);
    res.set({
      'Content-Type': formato === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="auditoria-handicapp-${dia}.${formato}"`,
      'Cache-Control': 'no-store',
    });
    try {
      await this.auditoria.exportar(formato, user, (pedazo) => res.write(pedazo));
      res.end();
    } catch (err) {
      // Si ya salió algo, no se puede cambiar el status: se corta la respuesta
      // y el archivo queda incompleto (JSON inválido), nunca uno "válido" a medias.
      if (res.headersSent) res.destroy(err as Error);
      else throw err;
    }
  }

  /** Consulta general con filtros: solo el admin de la plataforma. */
  @Get('auditoria')
  buscar(@Query() q: FiltroAuditoriaDto, @GetUser() user: User) {
    soloAdmin(user, 'consulta la auditoría completa');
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
