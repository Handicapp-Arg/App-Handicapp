import { Controller, Get, Param, ParseUUIDPipe, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { LibretaExportService, type FormatoExport } from './libreta-export.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import { OrgMembershipGuard } from '../common/guards/org-membership.guard';
import { RequireOrgMembership } from '../common/decorators/require-org-membership.decorator';
import type { User } from '../auth/user.entity';

class FormatoDto {
  @IsOptional()
  @IsIn(['json', 'csv'], { message: 'El formato es json o csv' })
  formato?: FormatoExport;
}

/**
 * Exportación interoperable de la libreta sanitaria (esquema
 * `handicapp/libreta-sanitaria-equina`, ver docs/esquema-libreta-sanitaria.md).
 */
@ApiTags('libreta-sanitaria')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), OrgMembershipGuard)
@Controller()
export class LibretaExportController {
  constructor(private readonly exportar: LibretaExportService) {}

  @Get('horses/:horseId/libreta-sanitaria/exportacion')
  async deCaballo(
    @Param('horseId', ParseUUIDPipe) horseId: string,
    @Query() q: FormatoDto,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    enviar(res, await this.exportar.deCaballo(horseId, user, q.formato ?? 'json'));
  }

  @Get('organizations/:id/libreta-sanitaria/exportacion')
  @RequireOrgMembership({ admin: true })
  async deOrganizacion(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: FormatoDto,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    enviar(res, await this.exportar.deOrganizacion(id, user, q.formato ?? 'json'));
  }
}

function enviar(res: Response, s: { contenido: string; tipo: string; archivo: string }) {
  res.set({
    'Content-Type': s.tipo,
    'Content-Disposition': `attachment; filename="${s.archivo}"`,
    'Cache-Control': 'no-store',
  });
  res.send(s.contenido);
}
