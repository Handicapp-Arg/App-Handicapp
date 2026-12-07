import {
  BadRequestException, Body, Controller, Param, ParseUUIDPipe, Post,
  UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { MedicalService } from './medical.service';
import { CreateMedicalRecordDto } from './dto/create-medical-record.dto';
import { IaService } from '../ia/ia.service';
import { GetUser } from '../common/decorators/get-user.decorator';
import { soloImagenes } from '../common/archivos';
import { User } from '../auth/user.entity';

/** Más registros que esto en una foto no es una libreta: es un error. */
const MAX_REGISTROS = 30;
const BYTES_MAX_SUBIDA = 6 * 1024 * 1024;

/**
 * Los registros que confirmó la persona, validados como un alta normal.
 * Pura: se testea sin Nest.
 */
export function registrosConfirmados(crudo: unknown): CreateMedicalRecordDto[] {
  let lista: unknown = crudo;
  if (typeof crudo === 'string') {
    try {
      lista = JSON.parse(crudo);
    } catch {
      throw new BadRequestException('Los registros no tienen el formato esperado.');
    }
  }
  if (!Array.isArray(lista) || lista.length === 0) throw new BadRequestException('Confirmá al menos un registro.');
  if (lista.length > MAX_REGISTROS) throw new BadRequestException(`Se pueden confirmar hasta ${MAX_REGISTROS} registros por foto.`);
  return lista.map((item, i) => {
    const dto = plainToInstance(CreateMedicalRecordDto, item ?? {});
    const errores = validateSync(dto, { whitelist: true, forbidNonWhitelisted: false });
    if (errores.length > 0) {
      const motivo = Object.values(errores[0].constraints ?? {})[0] ?? 'dato inválido';
      throw new BadRequestException(`Registro ${i + 1}: ${motivo}`);
    }
    return dto;
  });
}

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md): leer propone, confirmar guarda.
 * Nada se guarda sin que la persona lo revise.
 */
@ApiTags('medical')
@ApiBearerAuth()
@Controller('horses/:horseId/medical/foto')
@UseGuards(AuthGuard('jwt'))
export class LibretaFotoController {
  constructor(
    private readonly medical: MedicalService,
    private readonly ia: IaService,
  ) {}

  /** Lee la foto y devuelve las propuestas. No guarda nada (ni la foto). */
  @Post('leer')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: BYTES_MAX_SUBIDA }, fileFilter: soloImagenes }))
  async leer(
    @Param('horseId', ParseUUIDPipe) horseId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @GetUser() user: User,
  ) {
    await this.medical.assertPuedeCargarPorFoto(horseId, user);
    return this.ia.leerLibreta(user.id, horseId, file);
  }

  /**
   * Crea los registros revisados. `registros` viene como JSON (multipart) y
   * `file` es la misma foto, que queda como documento del caballo.
   */
  @Post('confirmar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: BYTES_MAX_SUBIDA }, fileFilter: soloImagenes }))
  confirmar(
    @Param('horseId', ParseUUIDPipe) horseId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body('registros') registros: unknown,
    @GetUser() user: User,
  ) {
    return this.medical.crearDesdeFoto(horseId, registrosConfirmados(registros), user, file);
  }
}
