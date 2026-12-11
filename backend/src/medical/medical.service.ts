import { Injectable, Logger, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import { MedicalRecord, MedicalRecordType } from './medical-record.entity';
import type { AccionAuditoriaMedica } from './medical-record-audit.entity';
import type { CambiosAuditoria } from '../auditoria/audit-event.entity';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { avisoMicrochip, renspaEfectivo } from '../common/identificacion';
import { CreateMedicalRecordDto } from './dto/create-medical-record.dto';
import { UpdateMedicalRecordDto } from './dto/update-medical-record.dto';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { PlansService } from '../plans/plans.service';
import { PdfLibreta, fechaPdf, quienCargo } from './libreta-pdf';
import { HorseDocument } from '../horses/horse-document.entity';
import { CloudinaryService } from '../cloudinary/cloudinary.service';

/**
 * Quién puede cargar la libreta desde una foto (packages/shared/src/libreta-foto.ts).
 * Es el filtro grueso por rol; encima va la regla del caballo
 * (`assertPuedeCargarMedico`): el propietario no carga si hay veterinario asignado.
 */
export const ROLES_LIBRETA_FOTO = ['propietario', 'establecimiento', 'veterinario', 'admin'] as const;

const TYPE_LABELS: Record<string, string> = {
  vacuna: 'Vacunas',
  desparasitacion: 'Desparasitaciones',
  analisis: 'Análisis / Laboratorio',
  tratamiento: 'Tratamientos',
  sanidad: 'Libreta sanitaria',
};

// Toda la lógica de la libreta (tipos que cuentan, enfermedades, semáforo)
// vive en `health-status.ts`, espejo del módulo compartido con móvil y web.
import {
  resolverLibreta, sumarDias, hoyISO,
  SANITARY_DISEASES, TIPOS_LIBRETA, TIPOS_CONSULTA_LIBRETA, type FilaLibreta,
} from './health-status';
import {
  assertAccesoCaballo,
  assertPuedeCargarMedico,
  puedeCargarMedico,
  tieneVeterinarioAsignado,
} from '../common/acceso-caballo';
import { puedeFirmar, puedeModificarMedico, ROLES_MEDICO_SOLO_LECTURA } from '../common/permisos';

/** Los mismos tipos, como enum de TypeORM para las consultas `In(...)`. */
const TIPOS_LIBRETA_ENUM = TIPOS_LIBRETA.map((t) => t as MedicalRecordType);

/** Campos del registro que se auditan en cada alta y edición. */
const ETIQUETA_RESULTADO: Record<string, string> = { negativo: 'Negativo', positivo: 'Positivo', pendiente: 'Pendiente' };

const CAMPOS_AUDITADOS = [
  'type', 'name', 'date', 'next_due', 'brand', 'batch', 'result', 'laboratory', 'protocol_number', 'notes',
] as const;

/** Una entrada del historial de un registro (`GET .../:recordId/auditoria`). */
export interface HistorialRegistro {
  id: string;
  record_id: string;
  horse_id: string;
  action: AccionAuditoriaMedica;
  user_id: string | null;
  user_name: string | null;
  user_role: string | null;
  /** Matrícula del veterinario al momento del cambio. */
  user_vet_license: string | null;
  changes: CambiosAuditoria;
  created_at: Date;
}

/** Motivo de las anulaciones que llegan por el `DELETE` de las apps viejas. */
export const MOTIVO_SIN_DETALLE = 'Anulado sin detalle (versión anterior de la app)';

/**
 * Quién puede editar o anular un registro de la libreta (regla de roles de
 * dic-2026, `puedeModificarMedico` en common/permisos.ts):
 *  - admin: cualquiera;
 *  - veterinario y establecimiento: lo que cargaron ellos;
 *  - propietario dueño del caballo: cualquiera, pero SOLO si el caballo no
 *    tiene veterinario asignado (`tieneVeterinario`); con veterinario, lee;
 *  - encargado, jinete y peón: nunca, aunque lo hayan cargado ellos.
 */
export function puedeModificarRegistro(
  user: Pick<User, 'id' | 'role'>,
  horse: Pick<Horse, 'owner_id'>,
  record: Pick<MedicalRecord, 'recorded_by'>,
  tieneVeterinario = false,
): boolean {
  return puedeModificarMedico(user, horse, { autor_id: record.recorded_by }, tieneVeterinario);
}

/** `GET /horses/:horseId/medical/permisos`: lo que el cliente necesita para mostrar u ocultar acciones. */
export interface PermisosMedicos {
  /** Puede cargar registros (a mano o por foto). */
  puede_cargar_medico: boolean;
  /** El caballo tiene al menos un veterinario asignado. */
  tiene_veterinario: boolean;
  /** Ids de los registros que este usuario puede corregir o anular. */
  editables: string[];
}

/**
 * Libreta sanitaria: si no vino next_due, se auto-calcula según la vigencia
 * oficial de la enfermedad (AIE 60d, Encefalomielitis 365d, Influenza 90d,
 * Tétanos 365d, Desparasitación 180d). Incluye `desparasitacion`, que tiene
 * tipo propio: sin esto se guardaba sin vencimiento y la libreta la seguía
 * mostrando en rojo aunque estuviera hecha.
 *
 * Una vacuna combinada ("Triple: tétanos, influenza y encefalomielitis")
 * coincide con varias enfermedades de vigencias distintas. Se toma la MÁS
 * CORTA, no la primera de la lista: con la primera, la libreta mostraba ese
 * mismo registro en la fila de Influenza —que se revacuna a los 90 días— con
 * el vencimiento a 365 de la encefalomielitis, o sea verde durante un año a
 * una vacuna vencida. Ante la duda, se avisa antes.
 */
function vencimientoAutomatico(type: MedicalRecordType, name: string, date: string): string | null {
  if (!TIPOS_LIBRETA_ENUM.includes(type)) return null;
  const vigencias = SANITARY_DISEASES
    .filter((d) => d.match.test(name ?? ''))
    .map((d) => d.validityDays);
  return vigencias.length ? sumarDias(date, Math.min(...vigencias)) : null;
}

@Injectable()
export class MedicalService {
  constructor(
    @InjectRepository(MedicalRecord)
    private readonly recordRepository: Repository<MedicalRecord>,
    private readonly auditoria: AuditoriaService,
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    private readonly plansService: PlansService,
    @InjectRepository(HorseDocument)
    private readonly documentRepository: Repository<HorseDocument>,
    private readonly cloudinary: CloudinaryService,
  ) {}

  private readonly logger = new Logger(MedicalService.name);

  async findByHorse(horseId: string, user: User): Promise<MedicalRecord[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    // Los anulados vienen también: el historial los muestra tachados. La
    // libreta y los vencimientos los ignoran (`resolverLibreta`).
    return this.recordRepository.find({
      where: { horse_id: horseId },
      order: { date: 'DESC' },
    });
  }

  /** Qué puede hacer este usuario con el historial médico del caballo. */
  async permisos(horseId: string, user: User): Promise<PermisosMedicos> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    const m = this.horseRepository.manager;
    const tiene_veterinario = await tieneVeterinarioAsignado(m, horse.id);
    const puede_cargar_medico = await puedeCargarMedico(m, horse, user);
    const registros = await this.recordRepository.find({
      where: { horse_id: horseId, voided_at: IsNull() },
      select: { id: true, recorded_by: true },
    });
    return {
      puede_cargar_medico,
      tiene_veterinario,
      editables: registros
        .filter((r) => puedeModificarRegistro(user, horse, r, tiene_veterinario))
        .map((r) => r.id),
    };
  }

  /** La libreta con el ÚNICO criterio válido (el compartido con el listado y los clientes). */
  private async libretaDe(horseId: string): Promise<FilaLibreta<MedicalRecord>[]> {
    const records = await this.recordRepository.find({
      where: { horse_id: horseId, type: In(TIPOS_CONSULTA_LIBRETA.map((t) => t as MedicalRecordType)), voided_at: IsNull() },
      order: { date: 'DESC' },
    });
    return resolverLibreta(records);
  }

  async create(horseId: string, dto: CreateMedicalRecordDto, user: User): Promise<MedicalRecord> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    await assertPuedeCargarMedico(this.horseRepository.manager, horse, user);
    return this.recordRepository.manager.transaction((m) => this.darDeAlta(m, horse, dto, user));
  }

  /**
   * El alta de un registro y su auditoría, dentro de la transacción `m`. Es
   * el mismo camino para la carga a mano y la carga por foto: lo único que
   * cambia es el origen, que queda en el registro y en la auditoría.
   */
  private async darDeAlta(
    m: EntityManager,
    horse: Horse,
    dto: CreateMedicalRecordDto,
    user: User,
    foto?: { documentId: string | null },
  ): Promise<MedicalRecord> {
    const record = this.recordRepository.create({
      horse_id: horse.id,
      type: dto.type,
      name: dto.name,
      date: dto.date,
      next_due: dto.next_due ?? vencimientoAutomatico(dto.type, dto.name, dto.date),
      brand: dto.brand ?? null,
      batch: dto.batch ?? null,
      result: dto.result ?? null,
      laboratory: dto.laboratory ?? null,
      protocol_number: dto.protocol_number ?? null,
      notes: dto.notes ?? null,
      recorded_by: user.id,
      ...(foto ? { source: 'foto' as const, document_id: foto.documentId } : {}),
    });
    const saved = await m.save(MedicalRecord, record);
    const cambios: CambiosAuditoria = {};
    for (const campo of CAMPOS_AUDITADOS) {
      if (saved[campo] != null) cambios[campo] = { antes: null, despues: saved[campo] };
    }
    if (foto) {
      cambios.origen = { antes: null, despues: 'foto' };
      if (foto.documentId) cambios.documento = { antes: null, despues: foto.documentId };
    }
    await this.auditar(
      m, saved, horse, 'alta', user, cambios,
      foto ? 'Cargado desde una foto: lo leyó la app y lo revisó y confirmó quien lo cargó' : undefined,
    );
    return saved;
  }

  /**
   * Libreta por foto: crea los registros que la persona revisó y confirmó,
   * todos en una transacción, con la foto como documento del caballo.
   *
   * Las reglas de firma no cambian: `recorded_by` es quien confirma, así que
   * solo cuenta como firmado por veterinario si lo confirma un veterinario con
   * la matrícula aprobada (la auditoría guarda la foto de su matrícula). El
   * veterinario que figure en el papel queda en las notas, no como firmante.
   */
  async crearDesdeFoto(
    horseId: string,
    dtos: CreateMedicalRecordDto[],
    user: User,
    archivo?: Express.Multer.File,
  ): Promise<{ registros: MedicalRecord[]; foto_guardada: boolean }> {
    const horse = await this.assertPuedeCargarPorFoto(horseId, user);
    if (dtos.length === 0) throw new BadRequestException('Confirmá al menos un registro.');

    // La foto se guarda primero (la necesita la clave del registro). Si el
    // servicio de imágenes falla, los registros se cargan igual.
    let documentId: string | null = null;
    if (archivo?.buffer?.length) {
      try {
        const subida = await this.cloudinary.upload(archivo, 'handicapp/documents', { maxLado: 2000 });
        const doc = await this.documentRepository.save(this.documentRepository.create({
          horse_id: horse.id,
          name: `Libreta sanitaria (foto del ${fechaPdf(hoyISO())})`,
          url: subida.secure_url,
          public_id: subida.public_id,
          file_type: 'image',
        }));
        documentId = doc.id;
      } catch {
        this.logger.warn('No se pudo guardar la foto de la libreta; los registros se cargan sin adjunto');
      }
    }

    const registros = await this.recordRepository.manager.transaction(async (m) => {
      const out: MedicalRecord[] = [];
      for (const dto of dtos) out.push(await this.darDeAlta(m, horse, dto, user, { documentId }));
      return out;
    });
    return { registros, foto_guardada: documentId != null };
  }

  /** El caballo, si este usuario puede usar la carga por foto en él. */
  async assertPuedeCargarPorFoto(horseId: string, user: User): Promise<Horse> {
    if (!(ROLES_LIBRETA_FOTO as readonly string[]).includes(user.role)) {
      throw new ForbiddenException('Tu rol no puede cargar la libreta desde una foto.');
    }
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    await assertPuedeCargarMedico(this.horseRepository.manager, horse, user);
    return horse;
  }

  /**
   * Corrección de un registro. Mismo permiso que anular: quien lo cargó, el
   * dueño del caballo o un admin. Un anulado no se edita.
   */
  async update(horseId: string, recordId: string, dto: UpdateMedicalRecordDto, user: User): Promise<MedicalRecord> {
    const { horse, record } = await this.registroModificable(horseId, recordId, user, 'editar');

    // Si cambian fecha, tipo o nombre y el vencimiento era el automático (o
    // no había), se recalcula: corregir la fecha de una vacuna mueve la
    // próxima dosis. Un vencimiento puesto a mano o enviado en este mismo
    // pedido se respeta.
    const vencimientoEraAutomatico =
      (record.next_due ?? null) === vencimientoAutomatico(record.type, record.name, record.date);
    const cambiaBase = (['date', 'type', 'name'] as const).some((c) => dto[c] !== undefined && dto[c] !== record[c]);
    if (dto.next_due === undefined && cambiaBase && vencimientoEraAutomatico) {
      dto = {
        ...dto,
        next_due: vencimientoAutomatico(dto.type ?? record.type, dto.name ?? record.name, dto.date ?? record.date),
      };
    }

    const cambios: CambiosAuditoria = {};
    for (const campo of CAMPOS_AUDITADOS) {
      const nuevo = dto[campo];
      if (nuevo === undefined) continue;
      const antes = record[campo] ?? null;
      if (nuevo === antes) continue;
      cambios[campo] = { antes, despues: nuevo };
      (record as unknown as Record<string, unknown>)[campo] = nuevo;
    }
    if (Object.keys(cambios).length === 0) return record;

    return this.recordRepository.manager.transaction(async (m) => {
      const saved = await m.save(MedicalRecord, record);
      await this.auditar(m, saved, horse, 'edicion', user, cambios);
      return saved;
    });
  }

  /**
   * Anula un registro: no se borra. Queda en el historial, tachado, con el
   * motivo, quién y cuándo, y deja de contar para la libreta y los avisos.
   */
  async anular(horseId: string, recordId: string, motivo: string, user: User): Promise<MedicalRecord> {
    const { horse, record } = await this.registroModificable(horseId, recordId, user, 'anular');

    record.voided_at = new Date();
    record.voided_by = user.id;
    record.void_reason = motivo;

    return this.recordRepository.manager.transaction(async (m) => {
      const saved = await m.save(MedicalRecord, record);
      await this.auditar(m, saved, horse, 'anulacion', user, {
        voided_at: { antes: null, despues: saved.voided_at },
        void_reason: { antes: null, despues: motivo },
      }, motivo);
      return saved;
    });
  }

  /**
   * `DELETE` se conserva para las versiones de la app que ya están
   * instaladas, pero ya no borra: anula con el motivo que venga o uno genérico.
   */
  async remove(horseId: string, recordId: string, user: User, motivo?: string): Promise<void> {
    await this.anular(horseId, recordId, motivo?.trim() || MOTIVO_SIN_DETALLE, user);
  }

  /**
   * Historial de cambios de un registro (alta, ediciones, anulación). Sale del
   * registro de auditoría general, con la forma de siempre (la que esperan
   * las apps instaladas) más el rol y la matrícula de quien actuó.
   */
  async getAuditoria(horseId: string, recordId: string, user: User): Promise<HistorialRegistro[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    const record = await this.recordRepository.findOne({ where: { id: recordId, horse_id: horseId } });
    if (!record) throw new NotFoundException('Registro no encontrado');
    const eventos = await this.auditoria.deEntidad('registro_sanitario', recordId);
    return eventos.map((e) => ({
      id: e.id,
      record_id: recordId,
      horse_id: horseId,
      action: e.action as AccionAuditoriaMedica,
      user_id: e.actor_id,
      user_name: e.actor_name,
      user_role: e.actor_role,
      user_vet_license: e.actor_vet_license,
      changes: e.changes,
      created_at: e.created_at,
    }));
  }

  /** Carga el registro y verifica que este usuario pueda editarlo o anularlo. */
  private async registroModificable(
    horseId: string,
    recordId: string,
    user: User,
    accion: 'editar' | 'anular',
  ): Promise<{ horse: Horse; record: MedicalRecord }> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const record = await this.recordRepository.findOne({ where: { id: recordId, horse_id: horseId } });
    if (!record) throw new NotFoundException('Registro no encontrado');

    const conVeterinario = await tieneVeterinarioAsignado(this.horseRepository.manager, horse.id);
    if (!puedeModificarRegistro(user, horse, record, conVeterinario)) {
      const soloLee = (ROLES_MEDICO_SOLO_LECTURA as readonly string[]).includes(user.role);
      throw new ForbiddenException(
        soloLee
          ? `No podés ${accion} registros de la libreta sanitaria`
          : user.role === 'propietario' && conVeterinario
            ? `Este caballo tiene veterinario asignado: solo él puede ${accion} el historial médico`
            : `Solo quien cargó el registro o un administrador lo pueden ${accion}`,
      );
    }
    if (record.voided_at) {
      throw new BadRequestException('Este registro ya está anulado');
    }
    return { horse, record };
  }

  /** Deja el cambio en el registro de auditoría, en la misma transacción. */
  private auditar(
    m: EntityManager,
    record: MedicalRecord,
    horse: Pick<Horse, 'organization_id'>,
    accion: AccionAuditoriaMedica,
    user: User,
    cambios: CambiosAuditoria,
    detalle?: string,
  ): Promise<void> {
    return this.auditoria.registrar(user, {
      entidad: 'registro_sanitario',
      accion,
      entidadId: record.id,
      horseId: record.horse_id,
      organizationId: horse.organization_id ?? null,
      cambios,
      detalle: detalle ?? null,
    }, m);
  }

  /**
   * Libreta sanitaria en PDF: identificación del caballo (microchip, RENSPA,
   * reseña), dueño, estado de cada enfermedad oficial y los registros vigentes
   * con quién los cargó y su matrícula si es veterinario. Los anulados no van.
   */
  async generateMedicalPdf(horseId: string, user: User): Promise<{ pdf: Uint8Array; filename: string }> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
      relations: ['owner', 'establishment', 'breed'],
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const records = await this.recordRepository.find({
      where: { horse_id: horseId, voided_at: IsNull() },
      order: { date: 'DESC' },
    });
    const libreta = resolverLibreta(records);
    const renspa = await this.renspaDe(horse);

    const doc = await PdfLibreta.crear('Libreta sanitaria');
    doc.cabecera(horse.name);
    doc.identificacion(horse, renspa, avisoMicrochip(horse.microchip, hoyISO()));

    doc.titulo('Estado sanitario');
    for (const fila of libreta) {
      doc.filaEstado(fila.name, fila.status, fila.next_due);
      if (fila.last) doc.detalle(`${fila.last.name} · aplicada el ${fechaPdf(fila.last.date)} · ${quienCargo(fila.last.recorder)}`);
    }

    doc.titulo('Registros vigentes');
    if (records.length === 0) doc.detalle('Sin registros sanitarios cargados.');
    const grupos = Object.values(MedicalRecordType)
      .map((type) => ({ label: TYPE_LABELS[type] ?? type, items: records.filter((r) => r.type === type) }))
      .filter((g) => g.items.length > 0);
    for (const g of grupos) {
      doc.subtitulo(g.label);
      for (const rec of g.items) {
        doc.registro(rec.name, fechaPdf(rec.date), rec.next_due ? `Próxima: ${fechaPdf(rec.next_due)}` : null);
        const extra = [
          rec.result && `Resultado: ${ETIQUETA_RESULTADO[rec.result] ?? rec.result}`,
          rec.laboratory && `Laboratorio: ${rec.laboratory}`,
          rec.protocol_number && `Protocolo: ${rec.protocol_number}`,
          rec.brand && `Marca: ${rec.brand}`,
          rec.batch && `Lote: ${rec.batch}`,
        ].filter(Boolean).join(' · ');
        if (extra) doc.detalle(extra);
        doc.detalle(quienCargo(rec.recorder));
        if (rec.notes) doc.detalle(rec.notes);
        doc.separador();
      }
    }

    doc.pie('Libreta sanitaria emitida con HandicApp. Registro de apoyo: no reemplaza la Libreta Sanitaria Equina de SENASA.');
    const pdf = await doc.guardar();
    await this.auditoria.registrar(user, {
      entidad: 'libreta',
      accion: 'exportacion',
      horseId: horse.id,
      organizationId: horse.organization_id,
      cambios: { formato: { antes: null, despues: 'pdf' } },
    });
    const safeName = horse.name.replace(/[^a-zA-Z0-9]/g, '_');
    return { pdf, filename: `libreta-sanitaria-${safeName}.pdf` };
  }

  /** RENSPA que vale para el caballo: el propio o el de su caballeriza (regla compartida). */
  private async renspaDe(horse: Horse): Promise<{ valor: string; origen: 'caballo' | 'caballeriza' } | null> {
    if (horse.renspa || !horse.organization_id) return renspaEfectivo(horse.renspa, null);
    const rows: { renspa: string | null }[] = await this.horseRepository.query(
      `SELECT renspa FROM organizations WHERE id = $1`,
      [horse.organization_id],
    );
    return renspaEfectivo(null, rows[0]?.renspa ?? null);
  }

  /**
   * Certificado OFICIAL de libreta sanitaria (3 enfermedades) emitido por un
   * veterinario con matrícula aprobada + plan que incluya la feature
   * `libreta_digital`. Incluye la matrícula del vet emisor.
   */
  async generateHealthCertificatePdf(horseId: string, user: User): Promise<{ pdf: Uint8Array; filename: string }> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
      relations: ['owner', 'establishment', 'breed'],
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    // Doble condición de gating: vet con matrícula aprobada + feature del plan.
    const isApprovedVet = puedeFirmar(user);
    const hasFeature = await this.plansService.hasFeature('libreta_digital', { user });
    if (!isApprovedVet || !hasFeature) {
      throw new ForbiddenException(
        'Solo un veterinario con matrícula aprobada y plan que incluya libreta digital puede emitir el certificado',
      );
    }

    // La misma libreta que ven la app y el listado: un certificado no puede decir otra cosa.
    const diseases = await this.libretaDe(horseId);
    const renspa = await this.renspaDe(horse);

    const doc = await PdfLibreta.crear('Certificado de libreta sanitaria');
    doc.cabecera(horse.name);
    // Sin microchip NO se bloquea el certificado: se avisa (Res. 831/2026, art. 3).
    doc.identificacion(horse, renspa, avisoMicrochip(horse.microchip, hoyISO()));

    doc.titulo('Estado sanitario');
    for (const d of diseases) doc.filaEstado(d.name, d.status, d.next_due);

    doc.firma({
      nombre: user.name,
      matricula: user.vet_license_number ?? null,
      provincia: user.vet_province ?? null,
    });

    // Aclaración legal: este PDF es un registro de apoyo. Para tránsito y eventos
    // SENASA exige la Libreta Sanitaria Equina / Pasaporte, el certificado AIE
    // oficial (Res. 633/2024) y el DT-e.
    doc.pie('Registro de apoyo. No reemplaza la Libreta Sanitaria Equina, el certificado oficial de AIE ni el DT-e de SENASA.');
    const pdf = await doc.guardar();

    // Qué certificó, con qué identificación y con qué matrícula (la foto del
    // veterinario la agrega la auditoría).
    await this.auditoria.registrar(user, {
      entidad: 'certificado',
      accion: 'emision',
      horseId: horse.id,
      organizationId: horse.organization_id,
      cambios: {
        microchip: { antes: null, despues: horse.microchip ?? null },
        renspa: { antes: null, despues: renspa?.valor ?? null },
        estado_sanitario: {
          antes: null,
          despues: diseases.map((d) => ({ enfermedad: d.key, estado: d.status, vence: d.next_due ?? null })),
        },
      },
    });

    const safeName = horse.name.replace(/[^a-zA-Z0-9]/g, '_');
    return { pdf, filename: `certificado-sanitario-${safeName}.pdf` };
  }

  /** La regla única de acceso a un caballo (common/acceso-caballo.ts), sin copia. */
  private assertAccess(horse: Horse, user: User): Promise<void> {
    return assertAccesoCaballo(this.horseRepository.manager, horse, user);
  }

}
