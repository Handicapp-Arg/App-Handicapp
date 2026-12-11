import { Controller, Get, Post, Patch, Delete, Param, Body, Query, Res, UseGuards, ValidationPipe, HttpCode, HttpStatus, ParseUUIDPipe } from '@nestjs/common';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { MedicalService } from './medical.service';
import { CreateMedicalRecordDto } from './dto/create-medical-record.dto';
import { UpdateMedicalRecordDto } from './dto/update-medical-record.dto';
import { AnularMedicalRecordDto } from './dto/anular-medical-record.dto';
import { GetUser } from '../common/decorators/get-user.decorator';
import { User } from '../auth/user.entity';

@ApiTags('medical')
@ApiBearerAuth()
@Controller('horses/:horseId/medical')
@UseGuards(AuthGuard('jwt'))
export class MedicalController {
  constructor(private readonly medicalService: MedicalService) {}

  @Get()
  findAll(@Param('horseId') horseId: string, @GetUser() user: User) {
    return this.medicalService.findByHorse(horseId, user);
  }

  @Post()
  create(
    @Param('horseId') horseId: string,
    @Body(ValidationPipe) dto: CreateMedicalRecordDto,
    @GetUser() user: User,
  ) {
    return this.medicalService.create(horseId, dto, user);
  }

  /**
   * Qué puede hacer este usuario con el historial médico del caballo:
   * `{ puede_cargar_medico, tiene_veterinario, editables: string[] }`.
   */
  @Get('permisos')
  permisos(@Param('horseId') horseId: string, @GetUser() user: User) {
    return this.medicalService.permisos(horseId, user);
  }

  @Get('pdf')
  async downloadPdf(
    @Param('horseId') horseId: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { pdf, filename } = await this.medicalService.generateMedicalPdf(horseId, user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdf.length,
    });
    res.end(Buffer.from(pdf));
  }

  @Get('health-certificate')
  async downloadHealthCertificate(
    @Param('horseId') horseId: string,
    @GetUser() user: User,
    @Res() res: Response,
  ) {
    const { pdf, filename } = await this.medicalService.generateHealthCertificatePdf(horseId, user);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdf.length,
    });
    res.end(Buffer.from(pdf));
  }

  /** Corrección de un registro (queda en la auditoría). */
  @Patch(':recordId')
  update(
    @Param('horseId') horseId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body(ValidationPipe) dto: UpdateMedicalRecordDto,
    @GetUser() user: User,
  ) {
    return this.medicalService.update(horseId, recordId, dto, user);
  }

  /** Anula un registro con motivo. No se borra: queda tachado en el historial. */
  @Post(':recordId/anular')
  anular(
    @Param('horseId') horseId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @Body(ValidationPipe) dto: AnularMedicalRecordDto,
    @GetUser() user: User,
  ) {
    return this.medicalService.anular(horseId, recordId, dto.motivo, user);
  }

  /** Quién dio de alta, editó o anuló el registro, cuándo y qué cambió. */
  @Get(':recordId/auditoria')
  auditoria(
    @Param('horseId') horseId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @GetUser() user: User,
  ) {
    return this.medicalService.getAuditoria(horseId, recordId, user);
  }

  /**
   * Compatibilidad con las apps ya instaladas: ya NO borra, anula. El motivo
   * puede venir como `?motivo=`; si no, queda uno genérico.
   */
  @Delete(':recordId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('horseId') horseId: string,
    @Param('recordId', ParseUUIDPipe) recordId: string,
    @GetUser() user: User,
    @Query('motivo') motivo?: string,
  ) {
    return this.medicalService.remove(horseId, recordId, user, motivo?.slice(0, 500));
  }
}
