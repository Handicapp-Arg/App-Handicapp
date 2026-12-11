import { randomBytes } from 'crypto';
import {
  Injectable,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, QueryFailedError } from 'typeorm';
import { Horse } from './horse.entity';
import { HorseUser } from './horse-user.entity';
import { HorseMovement, MovementType } from './horse-movement.entity';
import { CreateHorseDto } from './dto/create-horse.dto';
import { UpdateHorseDto } from './dto/update-horse.dto';
import { UpdateOwnershipDto } from './dto/update-ownership.dto';
import { HorsesQueryDto } from './dto/horses-query.dto';
import { TransferHorseDto } from './dto/transfer-horse.dto';
import { AssignVetDto } from './dto/assign-vet.dto';
import { AssignMemberDto } from './dto/assign-member.dto';
import { HorseDocument } from './horse-document.entity';
import { WeightRecord } from './weight-record.entity';
import { ShareToken } from './share-token.entity';
import { CreateWeightRecordDto } from './dto/create-weight-record.dto';
import { User } from '../auth/user.entity';
import { resolverLibreta, resumenLibreta, TIPOS_CONSULTA_LIBRETA } from '../medical/health-status';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PlansService } from '../plans/plans.service';
import {
  assertAccesoCaballo,
  enEstablecimientoAjeno,
  ROLES_ORG_GESTION,
  puedeVerFinanzas,
} from '../common/acceso-caballo';
import { rolCargaMedico, rolFactura, rolTildaRutina } from '../common/permisos';
import { tareasQueTilda } from '../routines/rutina-tareas';
import { saldoResumido } from '../billing/cuenta-corriente';
import { diaEnZona } from '../common/fechas';
import { AuditoriaService, diferencias } from '../auditoria/auditoria.service';
import type { CambiosAuditoria } from '../auditoria/audit-event.entity';
import { organizacionDeEstablecimiento } from './radicacion';

/** Campos de identificación del caballo que se auditan (Res. SENASA 831/2026). */
const CAMPOS_IDENTIFICACION = [
  'name', 'microchip', 'renspa', 'sex', 'birth_date', 'color', 'breed_id',
  'registration_number', 'registration_source',
] as const;

/** Movimiento → acción del registro de auditoría. */
const ACCION_MOVIMIENTO: Record<MovementType, string> = {
  created: 'alta',
  transfer_ownership: 'propietario',
  establishment_in: 'radicacion',
  establishment_out: 'radicacion',
  vet_assigned: 'veterinario',
  vet_removed: 'veterinario',
  member_assigned: 'equipo',
  member_removed: 'equipo',
};

/** La base frenó un microchip repetido que se coló entre el chequeo y el guardado. */
const MICROCHIP_DUPLICADO =
  'Ese microchip ya está registrado en otro caballo. Revisá el número: cada chip identifica a un solo caballo.';

const NUMERO_DUPLICADO = 'Ya hay otro caballo con ese número en la caballeriza.';

/** Mensaje para una violación de unicidad (23505), según qué índice saltó. */
function mensajeDuplicado(err: QueryFailedError): string {
  const texto = `${(err as any).constraint ?? ''} ${err.message}`;
  return texto.includes('uq_horses_org_internal_number') ? NUMERO_DUPLICADO : MICROCHIP_DUPLICADO;
}

@Injectable()
export class HorsesService implements OnModuleInit {
  constructor(
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    @InjectRepository(HorseDocument)
    private readonly documentRepository: Repository<HorseDocument>,
    @InjectRepository(WeightRecord)
    private readonly weightRepository: Repository<WeightRecord>,
    @InjectRepository(ShareToken)
    private readonly shareTokenRepository: Repository<ShareToken>,
    @InjectRepository(HorseMovement)
    private readonly movementRepository: Repository<HorseMovement>,
    private readonly cloudinaryService: CloudinaryService,
    private readonly plansService: PlansService,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Un microchip identifica a UN caballo. Se busca también entre los dados de
   * baja: la columna es única para todos y, si no, el alta fallaba con un
   * error genérico de la base.
   */
  private async assertMicrochipLibre(microchip: string, exceptId?: string): Promise<void> {
    const otro = await this.horseRepository.findOne({
      where: { microchip },
      select: ['id', 'deleted_at'],
      withDeleted: true,
    });
    if (!otro || otro.id === exceptId) return;
    throw new ConflictException(
      otro.deleted_at
        ? `El microchip ${microchip} está asociado a un caballo dado de baja. Si es el mismo animal, pedile al administrador que lo recupere.`
        : `El microchip ${microchip} ya está registrado en otro caballo. Revisá el número: cada chip identifica a un solo caballo.`,
    );
  }

  /**
   * Movimiento del caballo (lo que ve el dueño en "Movimientos") y, con el
   * mismo hecho, un evento en el registro de auditoría con los valores
   * anterior y nuevo.
   */
  /**
   * El número interno no se repite dentro de una caballeriza (entre caballos
   * activos, sin distinguir mayúsculas). Sin caballeriza no hay restricción.
   */
  private async assertNumeroLibre(
    numero: string | null | undefined,
    organizationId: string | null | undefined,
    exceptId?: string,
  ): Promise<void> {
    if (!numero || !organizationId) return;
    const filas: unknown[] = await this.horseRepository.query(
      `SELECT 1 FROM horses
        WHERE organization_id = $1 AND deleted_at IS NULL
          AND lower(internal_number) = lower($2)
          AND ($3::uuid IS NULL OR id <> $3)
        LIMIT 1`,
      [organizationId, numero, exceptId ?? null],
    );
    if (filas.length) throw new ConflictException(NUMERO_DUPLICADO);
  }

  /**
   * Adjunta lo que ESTE usuario puede hacer con el caballo (historial médico,
   * finanzas, rutina). `tieneVet`: tiene un veterinario asignado. `enAjeno`:
   * está en una caballeriza que no es del usuario (solo importa al propietario).
   */
  private attachPermisos(horse: Horse, user: User, tieneVet: boolean, enAjeno: boolean): void {
    horse.tiene_veterinario = tieneVet;
    horse.puede_cargar_medico = rolCargaMedico(user.role, tieneVet);
    horse.puede_ver_finanzas = puedeVerFinanzas(user);
    horse.puede_tildar_rutina = rolTildaRutina(user.role, enAjeno);
    horse.tareas_rutina = horse.puede_tildar_rutina ? [...tareasQueTilda(user.role)] : [];
  }

  private async logMovement(
    horse: Pick<Horse, 'id' | 'organization_id'>,
    type: MovementType,
    description: string,
    actor: User,
    cambios: CambiosAuditoria = {},
  ): Promise<void> {
    const movement = this.movementRepository.create({
      horse_id: horse.id,
      type,
      description,
      actor_id: actor.id,
    });
    await this.movementRepository.save(movement);
    await this.auditoria.registrar(actor, {
      entidad: 'caballo',
      accion: ACCION_MOVIMIENTO[type],
      entidadId: horse.id,
      horseId: horse.id,
      organizationId: horse.organization_id ?? null,
      cambios,
      detalle: description,
    });
  }

  async getMovements(horseId: string, user: User): Promise<HorseMovement[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    return this.movementRepository.find({
      where: { horse_id: horseId },
      order: { created_at: 'DESC' },
      take: 50,
    });
  }

  async onModuleInit() {
    await this.backfillHorseUsers();
    await this.ensurePublicTokens();
  }

  /**
   * One-time backfill: ensures every existing horse has its
   * owner and establishment in horse_users with correct roles.
   */
  private async backfillHorseUsers(): Promise<void> {
    const horses = await this.horseRepository.find();
    for (const horse of horses) {
      await this.syncHorseUsers(horse);
    }
  }

  async create(dto: CreateHorseDto, user: User): Promise<{ horse: Horse }> {
    let owner_id: string;
    let establishment_id: string | null = null;
    let organization_id: string | null = null;

    if (user.role === 'propietario') {
      owner_id = user.id;
      establishment_id = dto.establishment_id ?? null;
      // Si elige un establecimiento, intentamos resolver su organización
      if (establishment_id) {
        const orgRow: { id: string }[] = await this.horseRepository.query(
          `SELECT id FROM organizations WHERE owner_id = $1 LIMIT 1`,
          [establishment_id],
        );
        organization_id = orgRow[0]?.id ?? null;
      }
      // Verificar límite — si va a una organización, chequea ese plan; si no, el individual
      await this.plansService.assertCanAddHorse(user, organization_id);
    } else if (user.role === 'establecimiento') {
      // Sin propietario elegido, el caballo es del propio establecimiento
      // (el padrillo o las yeguas del haras, los caballos de la escuela).
      owner_id = dto.owner_id ?? user.id;
      establishment_id = user.id;
      // Resolver la organización del establecimiento (la creó la migración o el onboarding)
      const orgRow: { id: string }[] = await this.horseRepository.query(
        `SELECT id FROM organizations WHERE owner_id = $1 LIMIT 1`,
        [user.id],
      );
      organization_id = orgRow[0]?.id ?? null;
      // Verificar límite del plan de la organización
      if (organization_id) {
        await this.plansService.assertCanAddHorse(user, organization_id);
      }
    } else {
      // Admin: requiere owner_id explícito
      if (!dto.owner_id) {
        throw new BadRequestException('El admin debe indicar el owner_id');
      }
      owner_id = dto.owner_id;
      establishment_id = dto.establishment_id ?? null;
      if (establishment_id) {
        const orgRow: { id: string }[] = await this.horseRepository.query(
          `SELECT id FROM organizations WHERE owner_id = $1 LIMIT 1`,
          [establishment_id],
        );
        organization_id = orgRow[0]?.id ?? null;
      }
    }

    const nameDupe = await this.horseRepository
      .createQueryBuilder('h')
      .where('LOWER(h.name) = LOWER(:name)', { name: dto.name })
      .andWhere('h.owner_id = :owner_id', { owner_id })
      .select('h.id')
      .getOne();
    if (nameDupe) {
      throw new BadRequestException(
        `Ya tenés un caballo registrado con ese nombre`,
      );
    }

    if (dto.microchip) await this.assertMicrochipLibre(dto.microchip);
    await this.assertNumeroLibre(dto.internal_number, organization_id);

    const horse = this.horseRepository.create({
      name: dto.name,
      birth_date: dto.birth_date ?? null,
      owner_id,
      establishment_id,
      organization_id,
      microchip: dto.microchip ?? null,
      renspa: dto.renspa ?? null,
      breed_id: dto.breed_id ?? null,
      activity_id: dto.activity_id ?? null,
      sex: dto.sex ?? null,
      color: dto.color ?? null,
      height_cm: dto.height_cm ?? null,
      internal_number: dto.internal_number ?? null,
      field_name: dto.field_name ?? null,
      lot_name: dto.lot_name ?? null,
    });

    let saved: Horse;
    try {
      saved = await this.horseRepository.save(horse);
    } catch (err) {
      // Race condition: unique violation slipped past the pre-check
      if (err instanceof QueryFailedError && (err as any).code === '23505') {
        throw new ConflictException(mensajeDuplicado(err));
      }
      throw err;
    }
    await this.syncHorseUsers(saved);
    const alta: CambiosAuditoria = {};
    for (const campo of [...CAMPOS_IDENTIFICACION, 'owner_id', 'establishment_id', 'organization_id'] as const) {
      if (saved[campo] != null) alta[campo] = { antes: null, despues: saved[campo] };
    }
    await this.logMovement(saved, 'created', 'Caballo registrado en HandicApp', user, alta);

    return { horse: saved };
  }

  /**
   * Listado de caballos con su estado sanitario adjunto.
   *
   * El semáforo se resuelve en UNA consulta para toda la lista, no pidiendo la
   * libreta de cada caballo: la pantalla de caballos lo muestra en cada tarjeta
   * y con diez caballos serían diez llamadas por cada entrada a la pantalla.
   */
  async findAll(user: User, query: HorsesQueryDto = {}): Promise<Horse[]> {
    const horses = await this.findAllScoped(user, query);
    await this.attachPermisosLista(horses, user);
    await this.attachHealth(horses);
    if (user.role === 'jinete') await this.attachEntrenamientoPendiente(horses);
    return horses;
  }

  /**
   * Jinete: marca los caballos cuya tarea Entrenamiento de HOY (día argentino)
   * no está tildada. Una consulta para toda la lista.
   */
  /**
   * Permisos por caballo para todo el listado, sin una consulta por fila. Los
   * veterinarios asignados se leen de `horse_users` en una sola consulta: el
   * listado ya entrega los caballos sin esa relación (`attachCoOwners` la saca).
   */
  private async attachPermisosLista(horses: Horse[], user: User): Promise<void> {
    if (!horses.length) return;
    const ids = horses.map((h) => h.id);
    const conVet: { horse_id: string }[] = await this.horseRepository.query(
      `SELECT DISTINCT horse_id FROM horse_users WHERE role = 'vet' AND horse_id = ANY($1::uuid[])`,
      [ids],
    );
    const vets = new Set(conVet.map((f) => f.horse_id));

    // Solo el propietario necesita saber si el caballo está en un lugar ajeno.
    let orgsPropias = new Set<string>();
    if (user.role === 'propietario' && horses.some((h) => h.organization_id)) {
      const filas: { id: string }[] = await this.horseRepository.query(
        `SELECT id FROM organizations WHERE owner_id = $1`,
        [user.id],
      );
      orgsPropias = new Set(filas.map((f) => f.id));
    }

    for (const h of horses) {
      const enAjeno =
        (!!h.establishment_id && h.establishment_id !== user.id) ||
        (!!h.organization_id && !orgsPropias.has(h.organization_id));
      this.attachPermisos(h, user, vets.has(h.id), user.role === 'propietario' ? enAjeno : false);
    }
  }

  private async attachEntrenamientoPendiente(horses: Horse[]): Promise<void> {
    if (!horses.length) return;
    const hechos: { horse_id: string }[] = await this.horseRepository.query(
      `SELECT horse_id FROM daily_routines
        WHERE horse_id = ANY($1::uuid[]) AND date = $2 AND trained = true`,
      [horses.map((h) => h.id), diaEnZona(new Date())],
    );
    const entrenados = new Set(hechos.map((r) => r.horse_id));
    for (const h of horses) h.entrenamiento_pendiente = !entrenados.has(h.id);
  }

  /**
   * Adjunta a cada caballo el vencimiento sanitario que hay que atender.
   *
   * Replica el criterio de la libreta (`MedicalService.libretaDe`) y no
   * otro: por cada enfermedad oficial se mira su ÚLTIMO registro por fecha, y
   * de todas ellas gana la que está peor.
   *
   * La versión anterior hacía `DISTINCT ON (horse_id) ORDER BY next_due ASC`,
   * que devuelve el vencimiento más viejo de toda la historia del caballo.
   * Como revacunar no "resuelve" el registro anterior sino que agrega uno
   * nuevo, cualquier caballo con dos aplicaciones de la misma vacuna quedaba
   * en rojo PARA SIEMPRE, sin forma de sacarlo: la libreta decía verde y la
   * lista decía "vencida hace dos años".
   *
   * El nombre que se devuelve es el de la ENFERMEDAD, no el del registro: el
   * chip decía "Vacuna antitetánica Biogénesis lote 44 vencida".
   *
   * Se distinguen TRES cosas, no dos, porque antes sólo se miraban las
   * enfermedades CON registro y un caballo al que nunca le cargaron una vacuna
   * salía sano (falso negativo), contradiciendo a la libreta:
   *   - `rojo`      → hay registro y su fecha ya pasó.
   *   - `amarillo`  → hay registro y está por vencer.
   *   - `sin_datos` → nada vencido ni por vencer, pero faltan vacunas por cargar.
   *   - `verde`     → todo al día y la libreta completa.
   * `faltan` se cuenta siempre, en los cuatro casos.
   */
  private async attachHealth(horses: Horse[]): Promise<Horse[]> {
    if (!horses.length) return horses;

    // Se traen los registros de libreta y el emparejado con cada enfermedad se
    // hace en JavaScript con el MISMO módulo que usa la libreta: el criterio
    // vive en expresiones regulares y no se puede aplicar en SQL sin duplicarlo.
    // No se filtra por `next_due IS NOT NULL`: un registro viejo sin vencimiento
    // igual cuenta (el módulo lo deriva de la fecha más la vigencia), si no la
    // lista decía "falta cargar" y la libreta "vencida" del mismo registro.
    const filas: { horse_id: string; type: string; name: string; date: string; next_due: string | null; result: string | null }[] =
      await this.horseRepository.query(
        // `::text` devuelve las fechas peladas (YYYY-MM-DD). Sin eso el driver
        // las convierte en Date, llegan con hora y zona, y así fue como el
        // semáforo terminó diciendo "verde" a vacunas vencidas.
        `SELECT horse_id, type, name, date::text AS date, next_due::text AS next_due, result
           FROM medical_records
          WHERE horse_id = ANY($1::uuid[])
            AND type = ANY($2::text[])
            AND voided_at IS NULL
          ORDER BY horse_id, date DESC`,
        [horses.map((h) => h.id), [...TIPOS_CONSULTA_LIBRETA]],
      );

    const porCaballo = new Map<string, typeof filas>();
    for (const f of filas) {
      const lista = porCaballo.get(f.horse_id);
      if (lista) lista.push(f); else porCaballo.set(f.horse_id, [f]);
    }

    for (const horse of horses) {
      horse.health = resumenLibreta(resolverLibreta(porCaballo.get(horse.id) ?? []));
    }
    return horses;
  }

  private async findAllScoped(user: User, query: HorsesQueryDto = {}): Promise<Horse[]> {
    const { search } = query;

    const buildQb = (baseAlias: string) =>
      this.horseRepository
        .createQueryBuilder(baseAlias)
        .leftJoinAndSelect(`${baseAlias}.owner`, 'owner')
        .leftJoinAndSelect(`${baseAlias}.establishment`, 'establishment')
        .leftJoinAndSelect(`${baseAlias}.horseUsers`, 'horseUsers')
        .leftJoinAndSelect(`${baseAlias}.breed`, 'breed')
        .leftJoinAndSelect(`${baseAlias}.activity`, 'activity');

    const applySearch = (qb: ReturnType<typeof buildQb>, alias: string) => {
      if (search) {
        qb.andWhere(
          `(${alias}.name ILIKE :s OR owner.name ILIKE :s OR ${alias}.microchip ILIKE :s OR ${alias}.internal_number ILIKE :s)`,
          { s: `%${search}%` },
        );
      }
      return qb;
    };

    if (user.role === 'admin') {
      const qb = applySearch(buildQb('h'), 'h');
      const horses = await qb.getMany();
      return horses.map((h) => this.attachCoOwners(h));
    }

    // Caballerizas que el usuario GESTIONA: miembro admin/staff/encargado o
    // dueño de la organización (el dueño no siempre figura en
    // organization_members: lo crea el onboarding o el seed sin membresía, y
    // sin el UNION el establecimiento veía la lista vacía). Ser propietario
    // invitado, veterinario, jinete o peón no abre los caballos ajenos de la
    // organización (misma regla que assertAccess, common/acceso-caballo.ts).
    const memberRows: { organization_id: string }[] = await this.horseRepository.query(
      `SELECT organization_id FROM organization_members WHERE user_id = $1 AND role_in_org = ANY($2::text[])
       UNION SELECT id AS organization_id FROM organizations WHERE owner_id = $1`,
      [user.id, [...ROLES_ORG_GESTION]],
    );
    const orgIds = user.role === 'veterinario' ? [] : memberRows.map((r) => r.organization_id);

    if (user.role === 'propietario') {
      const ownedQb = applySearch(buildQb('h'), 'h').andWhere('h.owner_id = :uid', { uid: user.id });
      const ownedHorses = await ownedQb.getMany();

      const coOwnerEntries = await this.horseUserRepository.find({
        where: { user_id: user.id, role: 'owner' },
      });
      const coOwnedHorseIds = coOwnerEntries
        .map((hu) => hu.horse_id)
        .filter((hid) => !ownedHorses.some((h) => h.id === hid));

      let coOwnedHorses: Horse[] = [];
      if (coOwnedHorseIds.length) {
        const coQb = applySearch(buildQb('h'), 'h').andWhere('h.id IN (:...ids)', { ids: coOwnedHorseIds });
        coOwnedHorses = await coQb.getMany();
      }

      return [...ownedHorses, ...coOwnedHorses].map((h) => this.attachCoOwners(h));
    }

    if (user.role === 'establecimiento') {
      // Caballos donde es establishment_id directo O caballos en alguna de sus organizaciones
      const qb = applySearch(buildQb('h'), 'h');
      if (orgIds.length) {
        qb.andWhere('(h.establishment_id = :uid OR h.organization_id IN (:...orgIds))', { uid: user.id, orgIds });
      } else {
        qb.andWhere('h.establishment_id = :uid', { uid: user.id });
      }
      const horses = await qb.getMany();
      return horses.map((h) => this.attachCoOwners(h));
    }

    // veterinario: caballos asignados vía horse_users + caballos de organizaciones donde sea miembro
    // El dueño anterior (prev_owner) queda en el historial pero ya no ve el caballo.
    const assignments = (await this.horseUserRepository.find({
      where: { user_id: user.id },
    })).filter((a) => a.role !== 'prev_owner');
    const assignedIds = assignments.map((a) => a.horse_id);

    // Roles operativos (jinete/peon): SOLO ven los caballos que les asignaron
    // explícitamente (sus filas en horse_users). No ven el resto de la org.
    if (user.role === 'jinete' || user.role === 'peon') {
      if (!assignedIds.length) return [];
      const qb = applySearch(buildQb('h'), 'h').andWhere('h.id IN (:...ids)', { ids: assignedIds });
      const horses = await qb.getMany();
      return horses.map((h) => this.attachCoOwners(h));
    }

    if (orgIds.length) {
      const qb = applySearch(buildQb('h'), 'h');
      if (assignedIds.length) {
        qb.andWhere('(h.id IN (:...ids) OR h.organization_id IN (:...orgIds))', { ids: assignedIds, orgIds });
      } else {
        qb.andWhere('h.organization_id IN (:...orgIds)', { orgIds });
      }
      const horses = await qb.getMany();
      return horses.map((h) => this.attachCoOwners(h));
    }

    if (!assignments.length) return [];
    const qb = applySearch(buildQb('h'), 'h').andWhere('h.id IN (:...ids)', { ids: assignedIds });
    const horses = await qb.getMany();
    return horses.map((h) => this.attachCoOwners(h));
  }

  async transfer(id: string, dto: TransferHorseDto, user: User): Promise<Horse> {
    const horse = await this.horseRepository.findOne({ where: { id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');

    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      throw new ForbiddenException('Solo el propietario principal puede transferir el caballo');
    }

    if (dto.new_owner_id === horse.owner_id) {
      throw new BadRequestException('El nuevo propietario es el mismo que el actual');
    }

    // Registrar al dueño anterior como horse_user con role='prev_owner' para historial
    const prevOwnerEntry = await this.horseUserRepository.findOne({
      where: { horse_id: id, user_id: horse.owner_id, role: 'owner' },
    });
    if (prevOwnerEntry) {
      prevOwnerEntry.role = 'prev_owner';
      prevOwnerEntry.percentage = null;
      await this.horseUserRepository.save(prevOwnerEntry);
    }

    const ownerAnterior = horse.owner_id;
    horse.owner_id = dto.new_owner_id;
    const saved = await this.horseRepository.save(horse);
    await this.syncHorseUsers(saved);
    await this.logMovement(saved, 'transfer_ownership',
      `Propiedad transferida del propietario anterior al nuevo propietario`, user,
      { owner_id: { antes: ownerAnterior, despues: dto.new_owner_id } });
    return saved;
  }

  async exportExpenses(id: string, user: User): Promise<string> {
    if (!puedeVerFinanzas(user)) {
      throw new ForbiddenException('No tenés acceso a la información financiera');
    }
    const horse = await this.horseRepository.findOne({ where: { id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const rows: { date: string; type: string; description: string | null; amount: string | null; currency: string | null; expense_category: string | null }[] =
      await this.horseRepository.query(
        `SELECT TO_CHAR(date, 'YYYY-MM-DD') AS date, type, description, amount::text, currency, expense_category
         FROM events
         WHERE horse_id = $1 AND deleted_at IS NULL
         ORDER BY date DESC`,
        [id],
      );

    const typeLabels: Record<string, string> = {
      salud: 'Salud',
      entrenamiento: 'Entrenamiento',
      gasto: 'Gasto',
      nota: 'Nota',
    };

    const categoryLabels: Record<string, string> = {
      alimentacion: 'Alimentación',
      veterinario: 'Veterinario',
      herradero: 'Herradero',
      entrenamiento: 'Entrenamiento',
      mantenimiento: 'Mantenimiento',
      transporte: 'Transporte',
      otros: 'Otros',
    };

    const escapeCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const header = ['Fecha', 'Tipo', 'Categoría', 'Descripción', 'Monto', 'Moneda'].map(escapeCell).join(',');
    const lines = rows.map((r) =>
      [
        escapeCell(r.date),
        escapeCell(typeLabels[r.type] ?? r.type),
        escapeCell(r.expense_category ? (categoryLabels[r.expense_category] ?? r.expense_category) : ''),
        escapeCell(r.description),
        r.amount != null ? escapeCell(parseFloat(r.amount).toFixed(2)) : '""',
        r.amount != null ? escapeCell(r.currency ?? 'ARS') : '""',
      ].join(','),
    );

    return [header, ...lines].join('\n');
  }

  async getFinancialSummary(id: string, user: User) {
    // Solo propietario, establecimiento y admin: el encargado y el veterinario no ven plata.
    if (!puedeVerFinanzas(user)) {
      throw new ForbiddenException('No tenés acceso a la información financiera');
    }
    const horse = await this.horseRepository.findOne({ where: { id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const rows: { month: string; total: string }[] = await this.horseRepository.query(
      `SELECT TO_CHAR(date, 'YYYY-MM') AS month, SUM(amount)::text AS total
       FROM events
       WHERE horse_id = $1 AND type = 'gasto' AND amount IS NOT NULL AND deleted_at IS NULL AND COALESCE(currency, 'ARS') = 'ARS'
       GROUP BY month
       ORDER BY month DESC
       LIMIT 24`,
      [id],
    );

    const byCategory: { category: string; total: string }[] = await this.horseRepository.query(
      `SELECT COALESCE(expense_category, 'otros') AS category, SUM(amount)::text AS total
       FROM events
       WHERE horse_id = $1 AND type = 'gasto' AND amount IS NOT NULL AND deleted_at IS NULL AND COALESCE(currency, 'ARS') = 'ARS'
       GROUP BY category
       ORDER BY total DESC`,
      [id],
    );

    const recentExpenses: { id: string; date: string; description: string; amount: string; currency: string | null; expense_category: string | null }[] =
      await this.horseRepository.query(
        `SELECT id, date::text AS date, description, amount::text, currency, expense_category
         FROM events
         WHERE horse_id = $1 AND type = 'gasto' AND amount IS NOT NULL AND deleted_at IS NULL
         ORDER BY date DESC
         LIMIT 10`,
        [id],
      );

    // Los totales son en pesos: sumar ARS con USD da un número sin sentido.
    // Lo cargado en dólares se informa aparte.
    const [usd]: { total: string | null }[] = await this.horseRepository.query(
      `SELECT SUM(amount)::text AS total FROM events
       WHERE horse_id = $1 AND type = 'gasto' AND amount IS NOT NULL AND deleted_at IS NULL AND currency = 'USD'`,
      [id],
    );

    const total = rows.reduce((acc, r) => acc + parseFloat(r.total), 0);
    const months = rows.length;
    const average_monthly = months > 0 ? total / months : 0;

    return {
      total: parseFloat(total.toFixed(2)),
      average_monthly: parseFloat(average_monthly.toFixed(2)),
      currency: 'ARS' as const,
      total_usd: usd?.total ? parseFloat(parseFloat(usd.total).toFixed(2)) : 0,
      by_category: byCategory.map((r) => ({ category: r.category, total: parseFloat(r.total) })),
      monthly: rows.map((r) => ({ month: r.month, total: parseFloat(r.total) })),
      recent_expenses: recentExpenses.map((r) => ({
        id: r.id,
        date: r.date,
        description: r.description,
        amount: parseFloat(r.amount),
        currency: r.currency ?? 'ARS',
        expense_category: r.expense_category,
      })),
    };
  }

  async findOne(id: string, user: User): Promise<Horse> {
    const horse = await this.horseRepository.findOne({
      where: { id },
      relations: ['owner', 'establishment', 'events', 'horseUsers', 'breed', 'activity'],
    });

    if (!horse) {
      throw new NotFoundException('Caballo no encontrado');
    }

    await this.assertAccess(horse, user);

    // Qué puede hacer este usuario acá (historial médico, finanzas, rutina).
    const enAjeno =
      user.role === 'propietario'
        ? await enEstablecimientoAjeno(this.horseRepository.manager, horse, user.id)
        : false;
    this.attachPermisos(
      horse,
      user,
      (horse.horseUsers ?? []).some((hu) => hu.role === 'vet'),
      enAjeno,
    );

    // Quien gestiona la caballeriza necesita ubicar al dueño y saber si está al
    // día: contacto y saldo resumido (lo que le facturó ESTE establecimiento;
    // el admin ve el saldo completo). No aplica a un caballo propio.
    if (rolFactura(user.role) && horse.owner_id !== user.id) {
      horse.owner_contact = horse.owner
        ? {
            id: horse.owner.id,
            name: horse.owner.name ?? null,
            phone: horse.owner.phone ?? null,
            email: horse.owner.email ?? null,
          }
        : null;
      horse.owner_balance = await saldoResumido(
        this.horseRepository.manager,
        horse.owner_id,
        user.role === 'establecimiento' ? user.id : null,
      );
    }

    // La ficha trae el historial embebido: quien no ve la plata no recibe ni
    // los gastos ni el monto que alguien haya cargado en otro tipo de evento.
    if (!puedeVerFinanzas(user) && horse.events) {
      horse.events = horse.events
        .filter((e) => e.type !== 'gasto')
        .map((e) => Object.assign(e, { amount: null, currency: null }));
    }

    // La ficha muestra el RENSPA de la caballeriza cuando el caballo no tiene uno propio.
    if (horse.organization_id) {
      const org: { renspa: string | null }[] = await this.horseRepository.query(
        `SELECT renspa FROM organizations WHERE id = $1`,
        [horse.organization_id],
      );
      horse.organizacion_renspa = org[0]?.renspa ?? null;
    }

    return this.attachCoOwners(horse);
  }

  async update(id: string, dto: UpdateHorseDto, user: User): Promise<Horse> {
    const horse = await this.horseRepository.findOne({ where: { id } });

    if (!horse) {
      throw new NotFoundException('Caballo no encontrado');
    }

    await this.assertAccess(horse, user);

    // Mudar el caballo de establecimiento le da acceso total al nuevo: lo decide
    // el dueño (o el admin), no la caballeriza ni su encargado.
    if (
      dto.establishment_id !== undefined &&
      dto.establishment_id !== horse.establishment_id &&
      user.role !== 'admin' &&
      horse.owner_id !== user.id
    ) {
      throw new ForbiddenException('Solo el propietario puede cambiar el establecimiento del caballo');
    }

    if (dto.microchip && dto.microchip !== horse.microchip) {
      await this.assertMicrochipLibre(dto.microchip, horse.id);
    }

    // Cambiar de establecimiento cambia la caballeriza (y con ella el RENSPA
    // efectivo): la organización se recalcula, nunca queda la del anterior.
    const cambia: Partial<Horse> = { ...(dto as Partial<Horse>) };
    if (dto.establishment_id !== undefined && (dto.establishment_id ?? null) !== (horse.establishment_id ?? null)) {
      cambia.organization_id = await organizacionDeEstablecimiento(this.horseRepository, dto.establishment_id);
    }

    // Lo que cambia de la identificación y de la radicación, antes de pisarlo.
    const identificacion = diferencias(horse, dto as Partial<Horse>, CAMPOS_IDENTIFICACION);
    const radicacion = diferencias(horse, cambia, ['establishment_id', 'organization_id']);

    // El número interno es único en la caballeriza: se revisa si cambia el
    // número o si el caballo se muda a otra.
    const numeroNuevo = dto.internal_number !== undefined ? dto.internal_number : horse.internal_number;
    const orgNueva = cambia.organization_id !== undefined ? cambia.organization_id : horse.organization_id;
    if (numeroNuevo !== horse.internal_number || orgNueva !== horse.organization_id) {
      await this.assertNumeroLibre(numeroNuevo, orgNueva, horse.id);
    }

    Object.assign(horse, cambia);
    let saved: Horse;
    try {
      saved = await this.horseRepository.save(horse);
    } catch (err) {
      if (err instanceof QueryFailedError && (err as any).code === '23505') {
        throw new ConflictException(mensajeDuplicado(err));
      }
      throw err;
    }

    // Re-sync if owner or establishment changed
    if (dto.establishment_id !== undefined) {
      await this.syncHorseUsers(saved);
    }

    if (Object.keys(identificacion).length > 0) {
      await this.auditoria.registrar(user, {
        entidad: 'caballo',
        accion: 'identificacion',
        entidadId: saved.id,
        horseId: saved.id,
        organizationId: saved.organization_id,
        cambios: identificacion,
      });
    }
    if (Object.keys(radicacion).length > 0) {
      await this.logMovement(
        saved,
        saved.establishment_id ? 'establishment_in' : 'establishment_out',
        saved.establishment_id ? 'Cambió de establecimiento' : 'Salió del establecimiento',
        user,
        radicacion,
      );
    }

    return saved;
  }

  async uploadImage(
    id: string,
    file: Express.Multer.File,
    user: User,
  ): Promise<Horse> {
    const horse = await this.horseRepository.findOne({ where: { id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    // Eliminar imagen anterior si existe
    if (horse.image_public_id) {
      await this.cloudinaryService.delete(horse.image_public_id);
    }

    const result = await this.cloudinaryService.upload(file);
    horse.image_url = result.secure_url;
    horse.image_public_id = result.public_id;

    return this.horseRepository.save(horse);
  }

  async removeImage(id: string, user: User): Promise<Horse> {
    const horse = await this.horseRepository.findOne({ where: { id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    if (horse.image_public_id) {
      await this.cloudinaryService.delete(horse.image_public_id);
    }

    horse.image_url = null;
    horse.image_public_id = null;

    return this.horseRepository.save(horse);
  }

  async remove(id: string, user: User): Promise<void> {
    const horse = await this.horseRepository.findOne({ where: { id } });

    if (!horse) {
      throw new NotFoundException('Caballo no encontrado');
    }

    await this.assertAccess(horse, user);
    // Borrar es definitivo y arrastra todo el historial: solo el dueño (o el
    // admin). Antes alcanzaba con tener acceso, y la caballeriza donde está
    // alojado podía borrar el caballo de un cliente.
    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      throw new ForbiddenException('Solo el propietario puede eliminar el caballo');
    }

    if (horse.image_public_id) {
      await this.cloudinaryService.delete(horse.image_public_id);
    }

    // Baja LÓGICA, no borrado: la libreta sanitaria y su historial se
    // conservan 10 años (Res. SENASA 831/2026, art. 21). El caballo deja de
    // verse en la app; el microchip sigue reservado y un admin lo puede
    // recuperar. Antes era un borrado duro que arrastraba la libreta entera.
    await this.horseRepository.softRemove(horse);
    await this.auditoria.registrar(user, {
      entidad: 'caballo',
      accion: 'baja',
      entidadId: horse.id,
      horseId: horse.id,
      organizationId: horse.organization_id,
      detalle: 'Caballo dado de baja por su propietario',
    });
  }

  // ── Ownership (tenencia) ──────────────────────────────────

  async getOwnership(
    horseId: string,
    user: User,
  ): Promise<HorseUser[]> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    return this.horseUserRepository.find({
      where: { horse_id: horseId, role: 'owner' },
    });
  }

  async updateOwnership(
    horseId: string,
    dto: UpdateOwnershipDto,
    user: User,
  ): Promise<HorseUser[]> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');

    // Solo el owner principal o admin pueden gestionar tenencia
    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      throw new ForbiddenException(
        'Solo el propietario principal puede gestionar la tenencia',
      );
    }

    // Validar que el owner principal esté incluido
    if (!dto.owners.some((o) => o.user_id === horse.owner_id)) {
      throw new BadRequestException(
        'El propietario principal debe estar incluido en la tenencia',
      );
    }

    // Validar suma = 100
    const total = dto.owners.reduce((sum, o) => sum + o.percentage, 0);
    if (total !== 100) {
      throw new BadRequestException(
        `Los porcentajes deben sumar 100% (actual: ${total}%)`,
      );
    }

    // Verificar que no haya user_ids duplicados
    const uniqueIds = new Set(dto.owners.map((o) => o.user_id));
    if (uniqueIds.size !== dto.owners.length) {
      throw new BadRequestException('No puede haber propietarios duplicados');
    }

    const tenenciaAnterior = (
      await this.horseUserRepository.find({ where: { horse_id: horseId, role: 'owner' } })
    ).map((o) => ({ user_id: o.user_id, porcentaje: o.percentage != null ? Number(o.percentage) : null }));

    // Eliminar registros de ownership actuales
    await this.horseUserRepository.delete({
      horse_id: horseId,
      role: 'owner',
    });

    // Crear nuevos registros de ownership
    const newEntries = dto.owners.map((o) =>
      this.horseUserRepository.create({
        horse_id: horseId,
        user_id: o.user_id,
        percentage: o.percentage,
        role: 'owner',
      }),
    );

    await this.horseUserRepository.save(newEntries);
    await this.auditoria.registrar(user, {
      entidad: 'caballo',
      accion: 'tenencia',
      entidadId: horseId,
      horseId,
      organizationId: horse.organization_id,
      cambios: {
        tenencia: {
          antes: tenenciaAnterior,
          despues: dto.owners.map((o) => ({ user_id: o.user_id, porcentaje: o.percentage })),
        },
      },
    });

    // Asegurar que los co-propietarios también tengan acceso
    // (ya están en horse_users con role='owner', no necesitan 'access' duplicado)

    return this.horseUserRepository.find({
      where: { horse_id: horseId, role: 'owner' },
    });
  }

  // ── Peso ─────────────────────────────────────────────────

  async getWeightRecords(horseId: string, user: User): Promise<WeightRecord[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    return this.weightRepository.find({
      where: { horse_id: horseId },
      order: { date: 'DESC' },
    });
  }

  async addWeightRecord(horseId: string, dto: CreateWeightRecordDto, user: User): Promise<WeightRecord> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const record = this.weightRepository.create({
      horse_id: horseId,
      weight_kg: parseFloat(dto.weight_kg),
      body_condition: dto.body_condition ?? null,
      date: dto.date,
      notes: dto.notes ?? null,
      recorded_by: user.id,
    });
    return this.weightRepository.save(record);
  }

  async deleteWeightRecord(horseId: string, recordId: string, user: User): Promise<void> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    const record = await this.weightRepository.findOne({ where: { id: recordId, horse_id: horseId } });
    if (!record) throw new NotFoundException('Registro no encontrado');
    await this.weightRepository.remove(record);
  }

  // ── Compartir historial ───────────────────────────────────

  async createShareToken(horseId: string, user: User): Promise<{ token: string; expires_at: Date }> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    // Limpiar tokens expirados del mismo caballo
    await this.shareTokenRepository.delete({ horse_id: horseId });

    const token = randomBytes(24).toString('hex');
    const expires_at = new Date(Date.now() + 72 * 60 * 60 * 1000); // 72 horas

    await this.shareTokenRepository.save(
      this.shareTokenRepository.create({ token, horse_id: horseId, created_by: user.id, expires_at }),
    );

    return { token, expires_at };
  }

  async getPublicHorseHistory(token: string) {
    const shareToken = await this.shareTokenRepository.findOne({ where: { token } });

    if (!shareToken || shareToken.expires_at < new Date()) {
      throw new NotFoundException('El enlace es inválido o expiró');
    }

    const horse = await this.horseRepository.findOne({
      where: { id: shareToken.horse_id },
      relations: ['owner', 'establishment', 'breed', 'activity'],
    });

    if (!horse) throw new NotFoundException('Caballo no encontrado');

    const events = await this.horseRepository.manager
      .getRepository('events')
      .find({
        where: { horse_id: horse.id },
        order: { date: 'DESC' },
        take: 50,
      } as any);

    const weights = await this.weightRepository.find({
      where: { horse_id: horse.id },
      order: { date: 'DESC' },
      take: 20,
    });

    // El link compartido no lleva login: se devuelve solo lo que muestra la
    // página del historial. Antes iba la entidad entera (email y teléfono del
    // dueño y del establecimiento, `public_token`) y los gastos con su monto.
    return {
      horse: {
        id: horse.id,
        name: horse.name,
        birth_date: horse.birth_date,
        image_url: horse.image_url,
        microchip: horse.microchip,
        sex: horse.sex,
        color: horse.color,
        breed: horse.breed ? { id: horse.breed.id, name: horse.breed.name } : null,
        activity: horse.activity ? { id: horse.activity.id, name: horse.activity.name } : null,
        owner: horse.owner ? { name: horse.owner.name } : null,
        establishment: horse.establishment ? { name: horse.establishment.name } : null,
      },
      events: (events as any[])
        .filter((e) => e.type !== 'gasto')
        .map((e) => ({ id: e.id, type: e.type, description: e.description, date: e.date, amount: null })),
      weights: weights.map((w) => ({
        id: w.id, weight_kg: w.weight_kg, body_condition: w.body_condition, date: w.date,
      })),
      expires_at: shareToken.expires_at,
    };
  }

  async getPublicProfile(publicToken: string) {
    // El token es un UUID. Sin este chequeo, cualquier basura en la URL llega a
    // Postgres, que rechaza el tipo y devuelve un 500 en vez de un 404 limpio.
    const ES_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!ES_UUID.test(publicToken)) throw new NotFoundException('Caballo no encontrado');

    const horse = await this.horseRepository.findOne({
      where: { public_token: publicToken },
      relations: ['owner', 'establishment', 'breed', 'activity'],
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');

    const events = await this.horseRepository.manager
      .getRepository('events')
      .find({
        where: { horse_id: horse.id, deleted_at: null },
        relations: ['photos'],
        order: { date: 'DESC' },
        take: 30,
      } as any);

    const weights = await this.weightRepository.find({
      where: { horse_id: horse.id },
      order: { date: 'DESC' },
      take: 10,
    });

    const medicalRecords = await this.horseRepository.manager
      .getRepository('medical_records')
      .find({
        // Lo anulado no se publica: el perfil compartido muestra lo vigente.
        where: { horse_id: horse.id, voided_at: IsNull() },
        order: { date: 'DESC' },
        take: 20,
      } as any);

    return {
      id: horse.id,
      name: horse.name,
      birth_date: horse.birth_date,
      image_url: horse.image_url,
      microchip: horse.microchip,
      breed: horse.breed ? { name: horse.breed.name } : null,
      activity: horse.activity ? { name: horse.activity.name } : null,
      owner: { name: horse.owner.name },
      establishment: horse.establishment ? { name: horse.establishment.name } : null,
      // Ficha pública, sin login: la plata del dueño no se muestra. Ni los
      // gastos ni ningún monto.
      events: events.filter((e: any) => e.type !== 'gasto').map((e: any) => ({
        id: e.id, type: e.type, description: e.description, date: e.date,
        amount: null,
        is_public: e.is_public,
        photos: (e.photos ?? [])
          .filter((p: any) => p.file_type === 'image' || p.file_type === 'video')
          .map((p: any) => ({ id: p.id, url: p.url, file_type: p.file_type })),
      })),
      weights: weights.map((w) => ({
        id: w.id, weight_kg: w.weight_kg, body_condition: w.body_condition, date: w.date,
      })),
      medical: medicalRecords.map((m: any) => ({
        id: m.id, type: m.type, name: m.name, date: m.date, next_due: m.next_due,
      })),
    };
  }

  async ensurePublicTokens(): Promise<void> {
    const { randomUUID } = await import('crypto');
    const horses = await this.horseRepository
      .createQueryBuilder('horse')
      .where('horse.public_token IS NULL')
      .getMany();
    for (const horse of horses) {
      await this.horseRepository.update(horse.id, { public_token: randomUUID() });
    }
  }

  // ── Documentos ───────────────────────────────────────────

  async getDocuments(horseId: string, user: User): Promise<HorseDocument[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);
    return this.documentRepository.find({
      where: { horse_id: horseId },
      order: { created_at: 'DESC' },
    });
  }

  async uploadDocument(
    horseId: string,
    file: Express.Multer.File,
    name: string,
    user: User,
  ): Promise<HorseDocument> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const isPdf = file.mimetype === 'application/pdf';
    const result = await this.cloudinaryService.upload(
      file,
      'handicapp/documents',
      { isPdf },
    );

    const doc = this.documentRepository.create({
      horse_id: horseId,
      name: name || file.originalname,
      url: result.secure_url,
      public_id: result.public_id,
      file_type: isPdf ? 'pdf' : 'image',
    });
    return this.documentRepository.save(doc);
  }

  async deleteDocument(horseId: string, docId: string, user: User): Promise<void> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const doc = await this.documentRepository.findOne({
      where: { id: docId, horse_id: horseId },
    });
    if (!doc) throw new NotFoundException('Documento no encontrado');

    await this.cloudinaryService.delete(
      doc.public_id,
      doc.file_type === 'pdf' ? 'raw' : 'image',
    );
    await this.documentRepository.remove(doc);
  }

  // ── Veterinarios ─────────────────────────────────────────

  async getVets(horseId: string, user: User): Promise<HorseUser[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    return this.horseUserRepository.find({
      where: { horse_id: horseId, role: 'vet' },
      relations: { user: true },
      // La ficha de Equipo muestra matrícula, sello de verificación y un botón
      // de llamar: sin estas columnas el móvil solo tenía el email para mostrar.
      select: {
        id: true,
        horse_id: true,
        user_id: true,
        role: true,
        percentage: true,
        user: {
          id: true,
          name: true,
          email: true,
          role: true,
          phone: true,
          vet_license_number: true,
          vet_license_status: true,
        },
      },
    });
  }

  async assignVet(horseId: string, dto: AssignVetDto, user: User): Promise<HorseUser> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');

    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      throw new ForbiddenException('Solo el propietario o admin puede asignar veterinarios');
    }

    const existing = await this.horseUserRepository.findOne({
      where: { horse_id: horseId, user_id: dto.user_id },
    });
    if (existing) {
      if (existing.role === 'vet') {
        throw new BadRequestException('El veterinario ya está asignado a este caballo');
      }
      existing.role = 'vet';
      return this.horseUserRepository.save(existing);
    }

    const entry = this.horseUserRepository.create({
      horse_id: horseId,
      user_id: dto.user_id,
      role: 'vet',
      percentage: null,
    });
    const saved = await this.horseUserRepository.save(entry);
    await this.logMovement(horse, 'vet_assigned', 'Veterinario asignado al caballo', user,
      { veterinario: { antes: null, despues: dto.user_id } });
    return saved;
  }

  async removeVet(horseId: string, vetUserId: string, user: User): Promise<void> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');

    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      throw new ForbiddenException('Solo el propietario o admin puede remover veterinarios');
    }

    const entry = await this.horseUserRepository.findOne({
      where: { horse_id: horseId, user_id: vetUserId, role: 'vet' },
    });
    if (!entry) throw new NotFoundException('Veterinario no asignado a este caballo');

    await this.horseUserRepository.remove(entry);
    await this.logMovement(horse, 'vet_removed', 'Veterinario desasignado del caballo', user,
      { veterinario: { antes: vetUserId, despues: null } });
  }

  // ── Asignación genérica de personas (equipo operativo) ───

  /**
   * Puede gestionar asignaciones: admin del sistema, propietario del caballo,
   * o miembro admin/staff/encargado de la organización del caballo.
   */
  private async assertCanManageAssignees(horse: Horse, user: User): Promise<void> {
    if (user.role === 'admin') return;
    if (horse.owner_id === user.id) return;

    if (horse.organization_id) {
      const rows: { role_in_org: string }[] = await this.horseRepository.query(
        `SELECT role_in_org FROM organization_members WHERE organization_id = $1 AND user_id = $2
         UNION ALL
         SELECT 'admin' AS role_in_org FROM organizations WHERE id = $1 AND owner_id = $2
         LIMIT 1`,
        [horse.organization_id, user.id],
      );
      const roleInOrg = rows[0]?.role_in_org;
      if (roleInOrg === 'admin' || roleInOrg === 'staff' || roleInOrg === 'encargado') return;
    }

    throw new ForbiddenException('No tenés permiso para asignar personas a este caballo');
  }

  /** Lista las personas asignadas (equipo operativo) al caballo. */
  async getAssignees(horseId: string, user: User): Promise<HorseUser[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    return this.horseUserRepository.find({
      where: { horse_id: horseId, role: 'assignee' },
      relations: { user: true },
      // `HorseUser.role` siempre vale 'assignee' acá: el rol que le sirve al
      // usuario (jinete / peón / encargado) es el del propio User, así que va
      // explícito en el select para que el móvil pueda rotular la fila.
      select: {
        id: true,
        horse_id: true,
        user_id: true,
        role: true,
        percentage: true,
        user: { id: true, name: true, email: true, role: true },
      },
    });
  }

  /**
   * Lista los miembros de la organización del caballo que pueden asignarse
   * como equipo operativo (jinete / peón / encargado).
   */
  async getOrgMembers(
    horseId: string,
    user: User,
  ): Promise<{ user_id: string; name: string; email: string; role_in_org: string }[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertCanManageAssignees(horse, user);

    if (!horse.organization_id) return [];

    return this.horseRepository.query(
      `SELECT om.user_id, u.name, u.email, om.role_in_org
         FROM organization_members om
         JOIN users u ON u.id = om.user_id
        WHERE om.organization_id = $1
          AND om.role_in_org IN ('jinete', 'peon', 'encargado')
        ORDER BY u.name ASC`,
      [horse.organization_id],
    );
  }

  /** Asigna un miembro de la org al caballo (role 'assignee' por defecto). */
  async assignMember(horseId: string, dto: AssignMemberDto, user: User): Promise<HorseUser> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertCanManageAssignees(horse, user);

    // Siempre 'assignee': antes el rol venía del body sin validar y un encargado
    // podía dar de alta a cualquiera como 'owner' (copropietario) del caballo.
    if (dto.role && dto.role !== 'assignee') {
      throw new BadRequestException('Solo se puede asignar equipo operativo');
    }
    const role: HorseUser['role'] = 'assignee';

    // Quien gestiona por ser de la caballeriza solo asigna gente de esa
    // caballeriza (los que lista GET :id/org-members). El dueño y el admin sí
    // pueden sumar a cualquiera a su caballo.
    if (user.role !== 'admin' && horse.owner_id !== user.id) {
      const miembro: unknown[] = horse.organization_id
        ? await this.horseRepository.query(
            `SELECT 1 FROM organization_members WHERE organization_id = $1 AND user_id = $2 LIMIT 1`,
            [horse.organization_id, dto.user_id],
          )
        : [];
      if (!miembro.length) {
        throw new BadRequestException('Esa persona no es parte de la caballeriza del caballo');
      }
    }

    const existing = await this.horseUserRepository.findOne({
      where: { horse_id: horseId, user_id: dto.user_id },
    });
    if (existing) {
      if (existing.role === 'owner' || existing.role === 'prev_owner') {
        throw new BadRequestException('Esta persona ya es propietaria del caballo');
      }
      if (existing.role === role) {
        throw new BadRequestException('La persona ya está asignada a este caballo');
      }
      existing.role = role;
      return this.horseUserRepository.save(existing);
    }

    const entry = this.horseUserRepository.create({
      horse_id: horseId,
      user_id: dto.user_id,
      role,
      percentage: null,
    });
    const saved = await this.horseUserRepository.save(entry);
    await this.logMovement(horse, 'member_assigned', 'Miembro del equipo asignado al caballo', user,
      { persona: { antes: null, despues: dto.user_id } });
    return saved;
  }

  /** Desasigna un miembro del equipo del caballo. */
  async removeMember(horseId: string, memberUserId: string, user: User): Promise<void> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertCanManageAssignees(horse, user);

    const entry = await this.horseUserRepository.findOne({
      where: { horse_id: horseId, user_id: memberUserId, role: 'assignee' },
    });
    if (!entry) throw new NotFoundException('Persona no asignada a este caballo');

    await this.horseUserRepository.remove(entry);
    await this.logMovement(horse, 'member_removed', 'Miembro del equipo desasignado del caballo', user,
      { persona: { antes: memberUserId, despues: null } });

  }

  // ── Private helpers ───────────────────────────────────────

  /**
   * Syncs the horse_users table with owner_id and establishment_id.
   * Keeps manually-added users (other roles) intact.
   */
  private async syncHorseUsers(horse: Horse): Promise<void> {
    const existing = await this.horseUserRepository.find({
      where: { horse_id: horse.id },
    });

    const existingByUserId = new Map(existing.map((hu) => [hu.user_id, hu]));

    // Ensure owner has an 'owner' role entry
    const ownerEntry = existingByUserId.get(horse.owner_id);
    if (!ownerEntry) {
      // Check if any ownership entries exist for this horse
      const hasOwnership = existing.some((hu) => hu.role === 'owner');
      await this.horseUserRepository.save(
        this.horseUserRepository.create({
          horse_id: horse.id,
          user_id: horse.owner_id,
          role: 'owner',
          percentage: hasOwnership ? null : 100,
        }),
      );
    } else if (ownerEntry.role !== 'owner') {
      // Upgrade existing access entry to owner
      const hasOtherOwners = existing.some(
        (hu) => hu.role === 'owner' && hu.user_id !== horse.owner_id,
      );
      ownerEntry.role = 'owner';
      if (!hasOtherOwners) ownerEntry.percentage = 100;
      await this.horseUserRepository.save(ownerEntry);
    }

    // Ensure establishment has an 'access' entry. Si el establecimiento es
    // también el dueño (un haras con sus propios padrillos y yeguas), ya tiene
    // la fila 'owner': una segunda fila violaba el único (horse_id, user_id) y
    // el alta respondía 409 dejando el caballo a medio crear.
    if (horse.establishment_id && horse.establishment_id !== horse.owner_id) {
      const estEntry = existingByUserId.get(horse.establishment_id);
      if (!estEntry) {
        await this.horseUserRepository.save(
          this.horseUserRepository.create({
            horse_id: horse.id,
            user_id: horse.establishment_id,
            role: 'access',
            percentage: null,
          }),
        );
      }
    }

    // El establecimiento que ya no aloja al caballo pierde el acceso. Sin esto,
    // mudar el caballo de caballeriza dejaba a la anterior viendo y editando
    // todo para siempre (su fila 'access' en horse_users nunca se borraba).
    const vencidos = existing.filter(
      (hu) => hu.role === 'access' && hu.user_id !== horse.establishment_id,
    );
    if (vencidos.length) await this.horseUserRepository.remove(vencidos);
  }

  /**
   * Quién puede ver/operar un caballo. Es pública a propósito: la agenda y
   * cualquier otro módulo que cuelgue de un caballo tienen que aplicar EXACTAMENTE
   * este criterio, no una copia (la copia de agenda ya divergió una vez y un
   * peón de la organización podía leer y editar turnos de caballos ajenos).
   */
  async assertAccess(horse: Horse, user: User): Promise<void> {
    return assertAccesoCaballo(this.horseRepository.manager, horse, user);
  }

  private attachCoOwners(horse: Horse): Horse {
    if (horse.horseUsers) {
      (horse as any).co_owners = horse.horseUsers
        .filter((hu) => hu.role === 'owner')
        .map((hu) => ({
          id: hu.id,
          user_id: hu.user_id,
          percentage: hu.percentage ? Number(hu.percentage) : null,
          user: hu.user
            ? { id: hu.user.id, name: hu.user.name, email: hu.user.email }
            : undefined,
        }));
      delete (horse as any).horseUsers;
    }
    return horse;
  }
}
