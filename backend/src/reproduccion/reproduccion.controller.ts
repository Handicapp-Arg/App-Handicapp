import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';
import { ReproduccionService } from './reproduccion.service';
import {
  ActualizarPerfilDto,
  ActualizarServicioDto,
  ControlDto,
  PartoDto,
  PerfilDto,
  ServicioDto,
  TemporadaDto,
} from './dto';

// Sin versión fija: los ids los genera Postgres (uuid_generate_v4) o gen_random_uuid.
const UUID = new ParseUUIDPipe();

/** Módulo reproductivo del haras (docs/HARAS.md). */
@ApiTags('reproduccion')
@ApiBearerAuth()
@Controller('reproduccion')
@UseGuards(AuthGuard('jwt'))
export class ReproduccionController {
  constructor(private readonly service: ReproduccionService) {}

  /** Qué puede hacer el usuario (menú, "+"). */
  @Get('acceso')
  acceso(@GetUser() user: User) {
    return this.service.acceso(user);
  }

  /** Hoy del haras: servicios de hoy, controles, partos próximos, nacimientos, temporada. */
  @Get('resumen')
  resumen(@GetUser() user: User, @Query('organization_id') orgId?: string) {
    return this.service.resumen(user, orgId || undefined);
  }

  // ─── Plantel ───
  @Get('plantel')
  plantel(@GetUser() user: User, @Query('organization_id') orgId?: string) {
    return this.service.plantel(user, orgId || undefined);
  }

  @Post('plantel')
  guardarPerfil(@Body() dto: PerfilDto, @GetUser() user: User) {
    return this.service.guardarPerfil(dto, user);
  }

  @Patch('plantel/:id')
  actualizarPerfil(@Param('id', UUID) id: string, @Body() dto: ActualizarPerfilDto, @GetUser() user: User) {
    return this.service.actualizarPerfil(id, dto, user);
  }

  @Delete('plantel/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  quitarPerfil(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.quitarPerfil(id, user);
  }

  // ─── Ficha de un caballo ───
  @Get('caballos/:horseId')
  ficha(@Param('horseId', UUID) horseId: string, @GetUser() user: User) {
    return this.service.ficha(horseId, user);
  }

  // ─── Servicios ───
  @Get('servicios')
  servicios(
    @GetUser() user: User,
    @Query('desde') desde?: string,
    @Query('hasta') hasta?: string,
    @Query('estado') estado?: string,
    @Query('organization_id') orgId?: string,
  ) {
    const dia = /^\d{4}-\d{2}-\d{2}$/;
    if ((desde && !dia.test(desde)) || (hasta && !dia.test(hasta))) {
      throw new BadRequestException('Las fechas van como AAAA-MM-DD');
    }
    return this.service.listarServicios(user, { desde, hasta, estado, organization_id: orgId || undefined });
  }

  @Post('servicios')
  crearServicio(@Body() dto: ServicioDto, @GetUser() user: User) {
    return this.service.crearServicio(dto, user);
  }

  @Get('servicios/:id')
  verServicio(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.verServicio(id, user);
  }

  @Patch('servicios/:id')
  actualizarServicio(@Param('id', UUID) id: string, @Body() dto: ActualizarServicioDto, @GetUser() user: User) {
    return this.service.actualizarServicio(id, dto, user);
  }

  @Delete('servicios/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  borrarServicio(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.borrarServicio(id, user);
  }

  @Post('servicios/:id/certificar')
  certificarServicio(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.certificar('servicio', id, user);
  }

  // ─── Controles ───
  @Post('servicios/:id/controles')
  crearControl(@Param('id', UUID) id: string, @Body() dto: ControlDto, @GetUser() user: User) {
    return this.service.crearControl(id, dto, user);
  }

  @Delete('controles/:id')
  borrarControl(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.borrarControl(id, user);
  }

  @Post('controles/:id/certificar')
  certificarControl(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.certificar('control', id, user);
  }

  // ─── Parto ───
  @Post('servicios/:id/parto')
  crearParto(@Param('id', UUID) id: string, @Body() dto: PartoDto, @GetUser() user: User) {
    return this.service.crearParto(id, dto, user);
  }

  @Delete('partos/:id')
  borrarParto(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.borrarParto(id, user);
  }

  @Post('partos/:id/certificar')
  certificarParto(@Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.certificar('parto', id, user);
  }

  // ─── Temporadas (por haras) ───
  @Get('organizaciones/:orgId/temporadas')
  temporadas(@Param('orgId', UUID) orgId: string, @GetUser() user: User) {
    return this.service.listarTemporadas(orgId, user);
  }

  @Put('organizaciones/:orgId/temporadas')
  guardarTemporada(@Param('orgId', UUID) orgId: string, @Body() dto: TemporadaDto, @GetUser() user: User) {
    return this.service.guardarTemporada(orgId, dto, user);
  }

  @Delete('organizaciones/:orgId/temporadas/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  borrarTemporada(@Param('orgId', UUID) orgId: string, @Param('id', UUID) id: string, @GetUser() user: User) {
    return this.service.borrarTemporada(orgId, id, user);
  }
}
