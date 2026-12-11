import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { Event } from '../events/event.entity';
import { MedicalRecord } from '../medical/medical-record.entity';
import { DailyRoutine } from '../routines/daily-routine.entity';
import { ActivityPhoto } from '../activity-photos/activity-photo.entity';
import { TrainingMetrics } from '../events/training-metrics.entity';
import { diaEnZona, sumarDiasISO, ZONA_AR } from '../common/fechas';
import { ServiceAppointment } from '../agenda/service-appointment.entity';
import { Bill, BillStatus } from '../billing/bill.entity';
import { HorsesService } from '../horses/horses.service';
import { TAREAS_RUTINA, TAREA_INFO, type TareaRutina } from '../routines/rutina-tareas';

// ─── Hoy: la primera pantalla de la familia de gestión (docs/adr/0001) ───────
// Los tipos espejan `packages/shared/src/hoy.ts` (el build del backend no ve
// `packages/`). Si cambia uno, cambia el otro.

type HoyRol = 'admin' | 'propietario' | 'establecimiento' | 'veterinario' | 'encargado' | 'jinete' | 'peon';

interface HoyAtencionFila {
  kind: 'vacuna' | 'factura';
  id: string;
  horse_id: string | null;
  horse_name: string | null;
  photo_url: string | null;
  titulo: string;
  detalle: string;
  next_due: string | null;
  bill_id: string | null;
}

interface HoyTurno {
  id: string;
  horse_id: string;
  horse_name: string;
  photo_url: string | null;
  type: string;
  title: string;
  scheduled_at: string;
  professional: string | null;
  caballeriza: string | null;
  completed: boolean;
}

type FeedItem = {
  kind: 'rutina' | 'foto' | 'entrenamiento' | 'aviso';
  horse_id: string;
  horse_name: string;
  author_name: string | null;
  at: string;
  title: string;
  detail: string | null;
  photo_url: string | null;
  is_alert: boolean;
};

/** Algo que falta hacer HOY: la rutina sin completar de un caballo, un turno sin hacer o un aviso del día. */
interface HoyPendienteItem {
  kind: 'rutina' | 'turno' | 'aviso';
  /** Id estable para keys: `rutina-<horse_id>`, `turno-<id>`, `aviso-<id>`. */
  id: string;
  horse_id: string;
  horse_name: string;
  photo_url: string | null;
  /** rutina: "Falta: comida tarde, cepillado"; turno: su título; aviso: el motivo. */
  title: string;
  /** Solo en `rutina`: claves de las tareas sin hacer, en el orden del catálogo. */
  tareas_faltan: TareaRutina[];
  /** Solo en `rutina` (0 en el resto). */
  tareas_hechas: number;
  tareas_total: number;
  /** Solo en `turno`. */
  appointment_id: string | null;
  /** turno: cuándo es; aviso: cuándo se cargó; rutina: null. Instante ISO. */
  at: string | null;
  /** turno: quién atiende; aviso: quién avisó. */
  author_name: string | null;
}

/** Algo que se hizo HOY: tildes de rutina, fotos, entrenamientos y turnos completados. */
interface HoyHechoItem {
  kind: 'rutina' | 'foto' | 'entrenamiento' | 'turno';
  id: string;
  horse_id: string;
  horse_name: string;
  author_name: string | null;
  /** Instante ISO (de hoy en Argentina). */
  at: string;
  title: string;
  detail: string | null;
  /** Solo en `foto`: la foto subida. */
  photo_url: string | null;
  /** Solo en `turno`. */
  appointment_id: string | null;
}

/**
 * Solo lo de HOY (día calendario en Argentina), en dos listas cortas. Campo
 * nuevo y aditivo: `feed` sigue saliendo igual para los builds anteriores.
 */
interface SupervisionHoy {
  dia: string;
  pendiente: HoyPendienteItem[];
  /** Total real (la lista viene recortada a `MAX_ITEMS_HOY`). */
  pendiente_total: number;
  hecho: HoyHechoItem[];
  hecho_total: number;
}

interface Supervision {
  horses_total: number;
  activity_today: number;
  alerts_count: number;
  feed: FeedItem[];
  hoy: SupervisionHoy;
}

/** Tope de filas por lista en `hoy` (el inicio muestra 5; el resto va en "Ver todo"). */
const MAX_ITEMS_HOY = 30;

interface Campo {
  caballos_asignados: number;
  rutina: { hechas: number; total: number };
  entrenamientos_hoy: number;
  caballos: {
    horse_id: string;
    horse_name: string;
    photo_url: string | null;
    tareas_hechas: number;
    tareas_total: number;
    entrenado_hoy: boolean;
  }[];
}

type HoyBloque =
  | ({ tipo: 'supervision' } & Supervision)
  | ({ tipo: 'campo' } & Campo)
  | { tipo: 'vencimientos'; items: { horse_id: string; horse_name: string; photo_url: string | null; name: string; next_due: string }[] }
  | null;

export interface Hoy {
  role: HoyRol;
  dia: string;
  atencion: { filas: HoyAtencionFila[]; mas: number; sin_cargar_caballos: number };
  agenda_hoy: HoyTurno[];
  bloque: HoyBloque;
}

const ROLES_HOY: readonly HoyRol[] = ['admin', 'propietario', 'establecimiento', 'veterinario', 'encargado', 'jinete', 'peon'];

/** Cuántas filas de Atención llevan nombre; el resto se cuenta. */
const FILAS_CON_NOMBRE = 3;

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "12 sep" a partir de YYYY-MM-DD, sin pasar por Date (no hay zona que corra el día). */
function diaCorto(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MES_CORTO[m - 1] ?? ''}`.trim();
}

function formatoMonto(total: number, currency: string): string {
  const n = Math.round(Number(total) || 0).toLocaleString('es-AR');
  return currency === 'USD' ? `US$ ${n}` : `$ ${n}`;
}

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(MedicalRecord)
    private readonly medicalRepository: Repository<MedicalRecord>,
    @InjectRepository(DailyRoutine)
    private readonly routineRepository: Repository<DailyRoutine>,
    @InjectRepository(ActivityPhoto)
    private readonly photoRepository: Repository<ActivityPhoto>,
    @InjectRepository(TrainingMetrics)
    private readonly metricsRepository: Repository<TrainingMetrics>,
    @InjectRepository(ServiceAppointment)
    private readonly appointmentRepository: Repository<ServiceAppointment>,
    @InjectRepository(Bill)
    private readonly billRepository: Repository<Bill>,
    private readonly horsesService: HorsesService,
  ) {}

  /**
   * Hoy (docs/adr/0001): tres bloques máximo.
   *  1. Atención: vencidas y facturas sin pagar, hasta tres con nombre y el
   *     resto contado; al final, los caballos con vacunas sin cargar (gris).
   *  2. Hoy en agenda: TODOS los turnos del día, por hora, con quién atiende.
   *  3. Bloque del rol: supervisión (encargado y establecimiento), vencimientos
   *     próximos (veterinario), campo (jinete y peón: sus caballos asignados,
   *     la rutina de hoy y los entrenamientos), nada (propietario y admin).
   *
   * Jinete y peón no ven la libreta ni la plata: su Atención va vacía.
   *
   * Los caballos y su semáforo salen de `HorsesService.findAll`, o sea del
   * MISMO cálculo que el listado y la libreta: Hoy no puede contradecirlos.
   */
  async getHoy(user: User): Promise<Hoy> {
    const role = ROLES_HOY.find((r) => r === user.role) ?? 'propietario';
    const esCampo = role === 'jinete' || role === 'peon';
    const ahora = new Date();
    const dia = diaEnZona(ahora);

    const horses = await this.horsesService.findAll(user);
    const porId = new Map(horses.map((h) => [h.id, h]));
    const horseIds = horses.map((h) => h.id);

    // ── Atención ──
    const vencidas: HoyAtencionFila[] = horses
      .filter((h) => !esCampo && h.health?.status === 'rojo')
      .sort((a, b) => (a.health!.next_due ?? '').localeCompare(b.health!.next_due ?? ''))
      .map((h) => ({
        kind: 'vacuna',
        id: `vacuna-${h.id}`,
        horse_id: h.id,
        horse_name: h.name,
        photo_url: h.image_url,
        titulo: `${h.name}, ${h.health!.name ?? 'vacuna'} vencida`,
        detalle: h.health!.next_due ? `venció el ${diaCorto(h.health!.next_due)}` : 'fecha ilegible',
        next_due: h.health!.next_due,
        bill_id: null,
      }));

    // Facturas enviadas y sin responder: al propietario le llegan, el
    // establecimiento las emitió. Otros roles no facturan.
    let facturas: HoyAtencionFila[] = [];
    if (role === 'propietario' || role === 'establecimiento') {
      const bills = await this.billRepository.find({
        where: role === 'propietario'
          ? { owner_id: user.id, status: BillStatus.SENT }
          : { establishment_id: user.id, status: BillStatus.SENT },
        relations: ['horse'],
        order: { year: 'DESC', month: 'DESC' },
      });
      facturas = bills.map((b) => ({
        kind: 'factura',
        id: `factura-${b.id}`,
        horse_id: b.horse_id ?? null,
        horse_name: b.horse?.name ?? null,
        photo_url: b.horse?.image_url ?? null,
        titulo: `Factura de ${MES_LARGO[b.month - 1] ?? ''} ${b.year}`,
        detalle: [b.horse?.name, formatoMonto(b.total, b.currency)].filter(Boolean).join(' · '),
        next_due: null,
        bill_id: b.id,
      }));
    }

    const todas = [...vencidas, ...facturas];
    const atencion = {
      filas: todas.slice(0, FILAS_CON_NOMBRE),
      mas: Math.max(0, todas.length - FILAS_CON_NOMBRE),
      sin_cargar_caballos: esCampo ? 0 : horses.filter((h) => (h.health?.faltan ?? 0) > 0).length,
    };

    // ── Hoy en agenda ──
    let agenda_hoy: HoyTurno[] = [];
    if (horseIds.length) {
      // Los límites del día en hora argentina, convertidos a instantes.
      const [y, m, d] = dia.split('-').map(Number);
      const desde = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + offsetMs(ahora));
      const hasta = new Date(desde.getTime() + 86_400_000);
      const turnos = await this.appointmentRepository
        .createQueryBuilder('a')
        .where('a.horse_id IN (:...ids)', { ids: horseIds })
        .andWhere('a.scheduled_at >= :desde AND a.scheduled_at < :hasta', { desde, hasta })
        .orderBy('a.scheduled_at', 'ASC')
        .getMany();

      // Nombre de la caballeriza: la organización del caballo o, si no tiene,
      // el establecimiento (legacy). Una sola consulta para todos.
      const orgIds = [...new Set(horses.map((h) => h.organization_id).filter((x): x is string => !!x))];
      const orgNames = new Map<string, string>();
      if (orgIds.length) {
        const rows: { id: string; name: string }[] = await this.userRepository.query(
          `SELECT id, name FROM organizations WHERE id = ANY($1::uuid[])`, [orgIds],
        );
        for (const r of rows) orgNames.set(r.id, r.name);
      }

      agenda_hoy = turnos.map((t) => {
        const h = porId.get(t.horse_id);
        return {
          id: t.id,
          horse_id: t.horse_id,
          horse_name: h?.name ?? '',
          photo_url: h?.image_url ?? null,
          type: t.type,
          title: t.title,
          scheduled_at: t.scheduled_at.toISOString(),
          professional: t.professional ?? null,
          caballeriza: (h?.organization_id && orgNames.get(h.organization_id)) || h?.establishment?.name || null,
          completed: t.completed,
        };
      });
    }

    // ── Bloque del rol ──
    let bloque: HoyBloque = null;
    if (role === 'encargado' || role === 'establecimiento') {
      const orgIds = await this.orgIdsDe(user);
      bloque = { tipo: 'supervision', ...(await this.buildSupervision(orgIds)) };
    } else if (esCampo) {
      bloque = { tipo: 'campo', ...(await this.buildCampo(horses, dia)) };
    } else if (role === 'veterinario') {
      bloque = {
        tipo: 'vencimientos',
        items: horses
          .filter((h) => h.health?.status === 'amarillo' && h.health.next_due && h.health.name)
          .sort((a, b) => a.health!.next_due!.localeCompare(b.health!.next_due!))
          .map((h) => ({
            horse_id: h.id, horse_name: h.name, photo_url: h.image_url,
            name: h.health!.name!, next_due: h.health!.next_due!,
          })),
      };
    }

    return { role, dia, atencion, agenda_hoy, bloque };
  }

  /**
   * Campo (jinete y peón): sus caballos asignados (los mismos que les muestra
   * `HorsesService.findAll`), la rutina de hoy tarea por tarea y los
   * entrenamientos cargados hoy. Es lo que ven en la pestaña Caballos.
   */
  private async buildCampo(
    horses: { id: string; name: string; image_url?: string | null }[],
    dia: string,
  ): Promise<Campo> {
    const ids = horses.map((h) => h.id);
    const tareasPorCaballo = TAREAS_RUTINA.length;
    if (!ids.length) {
      return { caballos_asignados: 0, rutina: { hechas: 0, total: 0 }, entrenamientos_hoy: 0, caballos: [] };
    }
    const [rutinas, entrenamientos] = await Promise.all([
      this.routineRepository
        .createQueryBuilder('r')
        .where('r.horse_id IN (:...ids)', { ids })
        .andWhere('r.date = :dia', { dia })
        .getMany(),
      this.eventRepository
        .createQueryBuilder('e')
        .select('e.horse_id', 'horse_id')
        .addSelect('COUNT(*)', 'n')
        .where('e.horse_id IN (:...ids)', { ids })
        .andWhere('e.type = :type', { type: 'entrenamiento' })
        .andWhere('e.deleted_at IS NULL')
        .andWhere('e.date = :dia', { dia })
        .groupBy('e.horse_id')
        .getRawMany<{ horse_id: string; n: string }>(),
    ]);
    const rutinaDe = new Map(rutinas.map((r) => [r.horse_id, r]));
    const entrenosDe = new Map(entrenamientos.map((e) => [e.horse_id, Number(e.n) || 0]));

    const caballos = horses.map((h) => {
      const r = rutinaDe.get(h.id);
      const hechas = r ? TAREAS_RUTINA.filter((t) => r[t] === true).length : 0;
      return {
        horse_id: h.id,
        horse_name: h.name,
        photo_url: h.image_url ?? null,
        tareas_hechas: hechas,
        tareas_total: tareasPorCaballo,
        entrenado_hoy: (entrenosDe.get(h.id) ?? 0) > 0,
      };
    });
    return {
      caballos_asignados: horses.length,
      rutina: {
        hechas: caballos.reduce((acc, c) => acc + c.tareas_hechas, 0),
        total: caballos.length * tareasPorCaballo,
      },
      entrenamientos_hoy: [...entrenosDe.values()].reduce((a, b) => a + b, 0),
      caballos,
    };
  }

  /** Caballerizas del usuario: las que administra como dueño y las que integra. */
  private async orgIdsDe(user: User): Promise<string[]> {
    const rows: { organization_id: string }[] = await this.userRepository.query(
      `SELECT organization_id FROM organization_members WHERE user_id = $1
       UNION SELECT id AS organization_id FROM organizations WHERE owner_id = $1`,
      [user.id],
    );
    return rows.map((r) => r.organization_id).filter((id) => id != null);
  }

  async getForUser(user: User) {
    if (user.role === 'admin') return this.getAdminDashboard();
    if (user.role === 'propietario') return this.getPropietarioDashboard(user.id);
    if (user.role === 'establecimiento') return this.getEstablecimientoDashboard(user);
    if (user.role === 'veterinario') return this.getVeterinarioDashboard(user.id);
    if (user.role === 'encargado') return this.getEncargadoDashboard(user.id);
    return {};
  }

  private async getAdminDashboard() {
    const [propietarios, establecimientos, caballos, recentEvents] = await Promise.all([
      this.userRepository.count({ where: { role: 'propietario' } }),
      this.userRepository.count({ where: { role: 'establecimiento' } }),
      this.horseRepository.count(),
      this.eventRepository
        .createQueryBuilder('e')
        .leftJoin('e.horse', 'horse')
        .addSelect(['horse.id', 'horse.name'])
        .orderBy('e.created_at', 'DESC')
        .limit(5)
        .getMany(),
    ]);

    return {
      role: 'admin',
      stats: { propietarios, establecimientos, caballos },
      recent_events: recentEvents,
    };
  }

  private async getPropietarioDashboard(userId: string) {
    const firstOfMonth = primerDiaDelMes(diaEnZona(new Date()));

    const [horses, recentEvents, monthlySpend, spendByHorse, spendByCategory, recentExpenses] = await Promise.all([
      this.horseRepository.find({
        where: { owner_id: userId },
        relations: ['breed', 'activity', 'establishment'],
        order: { created_at: 'DESC' },
      }),
      this.eventRepository
        .createQueryBuilder('e')
        .leftJoin('e.horse', 'horse')
        .addSelect(['horse.id', 'horse.name'])
        .where('horse.owner_id = :uid', { uid: userId })
        .orderBy('e.date', 'DESC')
        .limit(10)
        .getMany(),
      this.eventRepository
        .createQueryBuilder('e')
        .select('SUM(e.amount)', 'total')
        .leftJoin('e.horse', 'horse')
        .where('horse.owner_id = :uid', { uid: userId })
        .andWhere('e.type = :type', { type: 'gasto' })
        .andWhere('e.date >= :from', { from: firstOfMonth })
        .andWhere('e.amount IS NOT NULL')
        .getRawOne<{ total: string | null }>(),
      this.eventRepository
        .createQueryBuilder('e')
        .select('horse.id', 'horse_id')
        .addSelect('horse.name', 'horse_name')
        .addSelect('SUM(e.amount)', 'total')
        .leftJoin('e.horse', 'horse')
        .where('horse.owner_id = :uid', { uid: userId })
        .andWhere('e.type = :type', { type: 'gasto' })
        .andWhere('e.date >= :from', { from: firstOfMonth })
        .andWhere('e.amount IS NOT NULL')
        .groupBy('horse.id')
        .addGroupBy('horse.name')
        .orderBy('SUM(e.amount)', 'DESC')
        .getRawMany<{ horse_id: string; horse_name: string; total: string }>(),
      this.eventRepository
        .createQueryBuilder('e')
        .select('e.expense_category', 'category')
        .addSelect('SUM(e.amount)', 'total')
        .leftJoin('e.horse', 'horse')
        .where('horse.owner_id = :uid', { uid: userId })
        .andWhere('e.type = :type', { type: 'gasto' })
        .andWhere('e.date >= :from', { from: firstOfMonth })
        .andWhere('e.amount IS NOT NULL')
        .groupBy('e.expense_category')
        .orderBy('SUM(e.amount)', 'DESC')
        .getRawMany<{ category: string | null; total: string }>(),
      this.eventRepository
        .createQueryBuilder('e')
        .leftJoin('e.horse', 'horse')
        .addSelect(['horse.id', 'horse.name'])
        .where('horse.owner_id = :uid', { uid: userId })
        .andWhere('e.type = :type', { type: 'gasto' })
        .andWhere('e.amount IS NOT NULL')
        .orderBy('e.date', 'DESC')
        .limit(6)
        .getMany(),
    ]);

    return {
      role: 'propietario',
      horses,
      recent_events: recentEvents,
      monthly_spend: parseFloat(monthlySpend?.total ?? '0') || 0,
      spend_by_horse: spendByHorse.map((r) => ({
        horse_id: r.horse_id,
        horse_name: r.horse_name,
        total: parseFloat(r.total) || 0,
      })),
      spend_by_category: spendByCategory.map((r) => ({
        category: r.category ?? 'otros',
        total: parseFloat(r.total) || 0,
      })),
      recent_expenses: recentExpenses,
    };
  }

  /**
   * Panel del establecimiento. Los caballos salen del MISMO listado que la
   * pantalla Caballos y que Hoy (`HorsesService.findAll`): antes se filtraba
   * solo por `establishment_id` y los caballos de su caballeriza cargados por
   * organización no aparecían ("Caballos en pensión: 0" con 3 caballos en Hoy).
   */
  private async getEstablecimientoDashboard(user: User) {
    const firstOfMonth = primerDiaDelMes(diaEnZona(new Date()));

    const horses = await this.horsesService.findAll(user);
    const ids = horses.map((h) => h.id);
    if (!ids.length) {
      return { role: 'establecimiento', horses: [], recent_events: [], monthly_events_count: 0 };
    }

    const [recentEvents, monthlyEvents] = await Promise.all([
      this.eventRepository
        .createQueryBuilder('e')
        .leftJoin('e.horse', 'horse')
        .addSelect(['horse.id', 'horse.name'])
        .where('e.horse_id IN (:...ids)', { ids })
        .andWhere('e.deleted_at IS NULL')
        .orderBy('e.date', 'DESC')
        .limit(10)
        .getMany(),
      this.eventRepository
        .createQueryBuilder('e')
        .where('e.horse_id IN (:...ids)', { ids })
        .andWhere('e.deleted_at IS NULL')
        .andWhere('e.date >= :from', { from: firstOfMonth })
        .getCount(),
    ]);

    return {
      role: 'establecimiento',
      horses,
      recent_events: recentEvents,
      monthly_events_count: monthlyEvents,
    };
  }

  private async getVeterinarioDashboard(userId: string) {
    const assignments: { horse_id: string }[] = await this.userRepository.query(
      `SELECT horse_id FROM horse_users WHERE user_id = $1 AND role = 'vet'`,
      [userId],
    );
    const horseIds = assignments.map((a) => a.horse_id);

    if (!horseIds.length) {
      return {
        role: 'veterinario', horses: [], recent_health_events: [],
        upcoming_medical: [], total_horses: 0, total_salud_events: 0,
      };
    }

    // Días en hora argentina (el servidor corre en UTC).
    const today = diaEnZona(new Date());
    const in30DaysISO = sumarDiasISO(today, 30);

    const [horses, recentHealthEvents, upcomingMedical, totalSalud] = await Promise.all([
      this.horseRepository.find({
        where: horseIds.map((id) => ({ id })),
        relations: ['owner', 'breed', 'activity'],
        order: { name: 'ASC' },
      }),
      this.eventRepository
        .createQueryBuilder('e')
        .where('e.horse_id IN (:...ids)', { ids: horseIds })
        .andWhere("e.type = 'salud'")
        .andWhere('e.deleted_at IS NULL')
        .orderBy('e.date', 'DESC')
        .limit(8)
        .getMany(),
      this.medicalRepository
        .createQueryBuilder('m')
        .where('m.horse_id IN (:...ids)', { ids: horseIds })
        .andWhere('m.voided_at IS NULL')
        .andWhere('m.next_due IS NOT NULL')
        .andWhere('m.next_due >= :today', { today })
        .andWhere('m.next_due <= :in30Days', { in30Days: in30DaysISO })
        .orderBy('m.next_due', 'ASC')
        .limit(10)
        .getMany(),
      this.eventRepository
        .createQueryBuilder('e')
        .where('e.horse_id IN (:...ids)', { ids: horseIds })
        .andWhere("e.type = 'salud'")
        .andWhere('e.deleted_at IS NULL')
        .getCount(),
    ]);

    return {
      role: 'veterinario',
      total_horses: horseIds.length,
      total_salud_events: totalSalud,
      horses,
      recent_health_events: recentHealthEvents,
      upcoming_medical: upcomingMedical,
    };
  }

  // Dashboard del encargado (capataz): feed consolidado de la actividad
  // reciente de TODOS los caballos de su(s) organización(es). Solo lectura.
  private async getEncargadoDashboard(userId: string) {
    const orgRows: { organization_id: string }[] = await this.userRepository.query(
      `SELECT organization_id FROM organization_members WHERE user_id = $1`,
      [userId],
    );
    const orgIds = orgRows.map((r) => r.organization_id).filter((id) => id != null);
    return { role: 'encargado' as const, ...(await this.buildSupervision(orgIds)) };
  }

  /**
   * Supervisión: lo que pasó hoy en esas caballerizas (rutinas, fotos,
   * entrenamientos y avisos), mezclado en orden cronológico. Lo usan el panel
   * del encargado y el bloque de Hoy del encargado y del establecimiento.
   */
  private async buildSupervision(orgIds: string[]): Promise<Supervision> {
    const ahora = new Date();
    // `today` en fecha local de Argentina, consistente con las fechas de
    // evento (columna `date`, que son locales AR). Usar UTC acá desfasaba el
    // contador: tras la medianoche UTC una alerta/actividad de "hoy" en AR no se
    // contaba. La zona vive en `common/fechas`, la misma que usa la agenda.
    const today = diaEnZona(ahora);
    const emptyResult: Supervision = {
      horses_total: 0,
      activity_today: 0,
      alerts_count: 0,
      feed: [],
      hoy: { dia: today, pendiente: [], pendiente_total: 0, hecho: [], hecho_total: 0 },
    };
    if (!orgIds.length) return emptyResult;

    // 2) Caballos de esas orgs
    const horses = await this.horseRepository
      .createQueryBuilder('h')
      .select(['h.id AS id', 'h.name AS name', 'h.image_url AS image_url'])
      .where('h.organization_id IN (:...orgIds)', { orgIds })
      .andWhere('h.deleted_at IS NULL')
      .getRawMany<{ id: string; name: string; image_url?: string | null }>();

    const horseIds = horses.map((h) => h.id);
    const horseNameById = new Map(horses.map((h) => [h.id, h.name]));
    if (!horseIds.length) {
      return { ...emptyResult, horses_total: 0 };
    }

    // 3) Las 4 fuentes de actividad, en paralelo
    const [routines, photos, trainings, alerts] = await Promise.all([
      // Rutinas diarias
      this.routineRepository
        .createQueryBuilder('r')
        .where('r.horse_id IN (:...horseIds)', { horseIds })
        .orderBy('r.updated_at', 'DESC')
        .limit(15)
        .getMany(),
      // Fotos de actividad
      this.photoRepository
        .createQueryBuilder('p')
        .where('p.horse_id IN (:...horseIds)', { horseIds })
        .orderBy('p.taken_at', 'DESC')
        .limit(15)
        .getMany(),
      // Entrenamientos (evento + métricas), patrón de getTrainingHistory
      this.eventRepository
        .createQueryBuilder('event')
        .leftJoin(TrainingMetrics, 'tm', 'tm.event_id = event.id')
        .leftJoin('event.author', 'author')
        .select('event.id', 'id')
        .addSelect('event.horse_id', 'horse_id')
        .addSelect('event.date', 'date')
        .addSelect('event.event_time', 'event_time')
        .addSelect('event.description', 'description')
        .addSelect('author.name', 'author_name')
        .addSelect('tm.distance_km', 'distance_km')
        .addSelect('tm.duration_min', 'duration_min')
        .addSelect('tm.discipline', 'discipline')
        .where('event.horse_id IN (:...horseIds)', { horseIds })
        .andWhere('event.type = :type', { type: 'entrenamiento' })
        .andWhere('event.deleted_at IS NULL')
        .orderBy('event.date', 'DESC')
        .addOrderBy('event.event_time', 'DESC')
        .limit(15)
        .getRawMany<{
          id: string;
          horse_id: string;
          date: string;
          event_time: string | null;
          description: string;
          author_name: string | null;
          distance_km: string | null;
          duration_min: number | null;
          discipline: string | null;
        }>(),
      // Avisos: tipo 'aviso' (nuevo) o legacy 'tarea' con prefijo ⚠️
      this.eventRepository
        .createQueryBuilder('event')
        .leftJoin('event.author', 'author')
        .select('event.id', 'id')
        .addSelect('event.horse_id', 'horse_id')
        .addSelect('event.date', 'date')
        .addSelect('event.event_time', 'event_time')
        .addSelect('event.description', 'description')
        .addSelect('author.name', 'author_name')
        .where('event.horse_id IN (:...horseIds)', { horseIds })
        .andWhere(
          "(event.type = 'aviso' OR (event.type = 'tarea' AND event.description LIKE '⚠️%'))",
        )
        .andWhere('event.deleted_at IS NULL')
        .orderBy('event.date', 'DESC')
        .addOrderBy('event.event_time', 'DESC')
        .limit(15)
        .getRawMany<{
          id: string;
          horse_id: string;
          date: string;
          event_time: string | null;
          description: string;
          author_name: string | null;
        }>(),
    ]);

    // Helper: combinar date + event_time en ISO. El driver puede devolver `date`
    // como Date o string, y `time` como 'HH:MM' o 'HH:MM:SS' → normalizamos ambos.
    const eventAt = (date: string | Date, time: string | null): string => {
      const d = date instanceof Date
        ? date.toISOString().split('T')[0]
        : String(date).split('T')[0];
      const t = time ? String(time).slice(0, 5) : '00:00';
      const dt = new Date(`${d}T${t}:00`);
      return isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
    };

    const feed: FeedItem[] = [];

    // Rutinas → FeedItem
    for (const r of routines) {
      const done: string[] = [];
      if (TAREAS_RUTINA.some((t) => t.endsWith('_feed') && r[t] === true)) done.push('Comida');
      if (r.water_ok) done.push('Agua');
      if (r.box_cleaned) done.push('Box limpio');
      if (r.paddock) done.push('Paddock');
      if (r.groomed) done.push('Cepillado');
      feed.push({
        kind: 'rutina',
        horse_id: r.horse_id,
        horse_name: horseNameById.get(r.horse_id) ?? '',
        // Con la rutina tarea por tarea, lo que importa es la ÚLTIMA tilde:
        // quién y cuándo. Sin tildes registradas, quien creó el día.
        author_name: ultimaTilde(r)?.by_name ?? r.filler?.name ?? null,
        at: ultimaTilde(r)?.at ?? (r.updated_at ?? r.created_at).toISOString(),
        title: done.length ? done.join(', ') : 'Rutina',
        detail: r.observations ?? null,
        photo_url: null,
        is_alert: false,
      });
    }

    // Fotos → FeedItem
    for (const p of photos) {
      feed.push({
        kind: 'foto',
        horse_id: p.horse_id,
        horse_name: horseNameById.get(p.horse_id) ?? '',
        author_name: p.photographer?.name ?? null,
        at: p.taken_at.toISOString(),
        title: `Foto · ${p.activity_type}`,
        detail: p.caption ?? null,
        photo_url: p.url,
        is_alert: false,
      });
    }

    // Entrenamientos → FeedItem
    for (const t of trainings) {
      const dist = t.distance_km != null ? Number(t.distance_km) : null;
      const disc = t.discipline ?? 'Entrenamiento';
      const title = dist != null ? `${disc} · ${dist} km` : disc;
      feed.push({
        kind: 'entrenamiento',
        horse_id: t.horse_id,
        horse_name: horseNameById.get(t.horse_id) ?? '',
        author_name: t.author_name ?? null,
        at: eventAt(t.date, t.event_time),
        title,
        detail: t.description ?? null,
        photo_url: null,
        is_alert: false,
      });
    }

    // Avisos → FeedItem
    for (const a of alerts) {
      const reason = a.description.replace(/^⚠️\s*/, '');
      feed.push({
        kind: 'aviso',
        horse_id: a.horse_id,
        horse_name: horseNameById.get(a.horse_id) ?? '',
        author_name: a.author_name ?? null,
        at: eventAt(a.date, a.event_time),
        title: reason,
        detail: null,
        photo_url: null,
        is_alert: true,
      });
    }

    // Merge cronológico DESC + límite
    feed.sort((x, y) => new Date(y.at).getTime() - new Date(x.at).getTime());
    const merged = feed.slice(0, 40);

    // Contadores (sobre el feed completo, no solo el recorte de 40)
    const activityToday = feed.filter((f) => f.at.split('T')[0] === today).length;
    const alertsToday = feed.filter(
      (f) => f.is_alert && f.at.split('T')[0] === today,
    ).length;

    return {
      horses_total: horseIds.length,
      activity_today: activityToday,
      alerts_count: alertsToday,
      feed: merged,
      hoy: await this.buildSupervisionHoy(horses, today, ahora),
    };
  }

  /**
   * Lo de HOY (día calendario en Argentina) de esos caballos, en dos listas:
   *  - `pendiente`: avisos del día, turnos de hoy sin completar (por hora) y
   *    caballos con la rutina sin terminar (primero a los que más les falta).
   *  - `hecho`: rutinas con alguna tilde, fotos, entrenamientos y turnos
   *    completados, del más reciente al más viejo.
   * Nada de días anteriores. Las tareas salen del catálogo (`TAREAS_RUTINA`):
   * si se agrega o se saca una, esto la sigue sin tocar nada.
   */
  private async buildSupervisionHoy(
    horses: { id: string; name: string; image_url?: string | null }[],
    dia: string,
    ahora: Date,
  ): Promise<SupervisionHoy> {
    const ids = horses.map((h) => h.id);
    const porId = new Map(horses.map((h) => [h.id, h]));
    const nombre = (id: string) => porId.get(id)?.name ?? '';
    const foto = (id: string) => porId.get(id)?.image_url ?? null;

    // Límites del día argentino como instantes (para columnas timestamp).
    const [y, m, d] = dia.split('-').map(Number);
    const corrimiento = offsetMs(ahora);
    const desde = new Date(Date.UTC(y, m - 1, d, 0, 0, 0) + corrimiento);
    const hasta = new Date(desde.getTime() + 86_400_000);

    type EventoHoy = {
      id: string;
      horse_id: string;
      event_time: string | null;
      created_at: Date | string | null;
      description: string | null;
      author_name: string | null;
      distance_km?: string | null;
      discipline?: string | null;
    };

    const [rutinas, fotos, entrenos, avisos, turnos] = await Promise.all([
      this.routineRepository
        .createQueryBuilder('r')
        .where('r.horse_id IN (:...ids)', { ids })
        .andWhere('r.date = :dia', { dia })
        .getMany(),
      this.photoRepository
        .createQueryBuilder('p')
        .where('p.horse_id IN (:...ids)', { ids })
        .andWhere('p.taken_at >= :desde AND p.taken_at < :hasta', { desde, hasta })
        .orderBy('p.taken_at', 'DESC')
        .limit(MAX_ITEMS_HOY)
        .getMany(),
      this.eventRepository
        .createQueryBuilder('event')
        .leftJoin(TrainingMetrics, 'tm', 'tm.event_id = event.id')
        .leftJoin('event.author', 'author')
        .select('event.id', 'id')
        .addSelect('event.horse_id', 'horse_id')
        .addSelect('event.event_time', 'event_time')
        .addSelect('event.created_at', 'created_at')
        .addSelect('event.description', 'description')
        .addSelect('author.name', 'author_name')
        .addSelect('tm.distance_km', 'distance_km')
        .addSelect('tm.discipline', 'discipline')
        .where('event.horse_id IN (:...ids)', { ids })
        .andWhere('event.type = :type', { type: 'entrenamiento' })
        .andWhere('event.deleted_at IS NULL')
        .andWhere('event.date = :dia', { dia })
        .getRawMany<EventoHoy>(),
      this.eventRepository
        .createQueryBuilder('event')
        .leftJoin('event.author', 'author')
        .select('event.id', 'id')
        .addSelect('event.horse_id', 'horse_id')
        .addSelect('event.event_time', 'event_time')
        .addSelect('event.created_at', 'created_at')
        .addSelect('event.description', 'description')
        .addSelect('author.name', 'author_name')
        .where('event.horse_id IN (:...ids)', { ids })
        .andWhere(
          "(event.type = 'aviso' OR (event.type = 'tarea' AND event.description LIKE '⚠️%'))",
        )
        .andWhere('event.deleted_at IS NULL')
        .andWhere('event.date = :dia', { dia })
        .getRawMany<EventoHoy>(),
      this.appointmentRepository
        .createQueryBuilder('a')
        .where('a.horse_id IN (:...ids)', { ids })
        .andWhere('a.scheduled_at >= :desde AND a.scheduled_at < :hasta', { desde, hasta })
        .orderBy('a.scheduled_at', 'ASC')
        .getMany(),
    ]);

    // `date` + `event_time` son hora argentina: se pasan a instante con el
    // corrimiento de la zona. Sin hora cargada, vale cuándo se creó el evento.
    const instante = (e: EventoHoy): string => {
      const hm = e.event_time ? /^(\d{1,2}):(\d{2})/.exec(String(e.event_time)) : null;
      if (hm) return new Date(Date.UTC(y, m - 1, d, Number(hm[1]), Number(hm[2])) + corrimiento).toISOString();
      const creado = e.created_at ? new Date(e.created_at) : null;
      return creado && !isNaN(creado.getTime()) ? creado.toISOString() : desde.toISOString();
    };

    const pendiente: HoyPendienteItem[] = [];
    const hecho: HoyHechoItem[] = [];

    // ── Avisos de hoy: lo primero que hay que mirar ──
    for (const a of [...avisos].sort((p, q) => instante(q).localeCompare(instante(p)))) {
      pendiente.push({
        kind: 'aviso',
        id: `aviso-${a.id}`,
        horse_id: a.horse_id,
        horse_name: nombre(a.horse_id),
        photo_url: foto(a.horse_id),
        title: (a.description ?? '').replace(/^⚠️\s*/, '') || 'Aviso',
        tareas_faltan: [],
        tareas_hechas: 0,
        tareas_total: 0,
        appointment_id: null,
        at: instante(a),
        author_name: a.author_name ?? null,
      });
    }

    // ── Turnos de hoy: sin hacer → pendiente (por hora); completados → hecho ──
    for (const t of turnos) {
      if (t.completed) {
        hecho.push({
          kind: 'turno',
          id: `turno-${t.id}`,
          horse_id: t.horse_id,
          horse_name: nombre(t.horse_id),
          author_name: t.professional ?? null,
          at: t.scheduled_at.toISOString(),
          title: t.title?.trim() || 'Turno',
          detail: null,
          photo_url: null,
          appointment_id: t.id,
        });
      } else {
        pendiente.push({
          kind: 'turno',
          id: `turno-${t.id}`,
          horse_id: t.horse_id,
          horse_name: nombre(t.horse_id),
          photo_url: foto(t.horse_id),
          title: t.title?.trim() || 'Turno',
          tareas_faltan: [],
          tareas_hechas: 0,
          tareas_total: 0,
          appointment_id: t.id,
          at: t.scheduled_at.toISOString(),
          author_name: t.professional ?? null,
        });
      }
    }

    // ── Rutina de hoy, caballo por caballo ──
    const rutinaDe = new Map(rutinas.map((r) => [r.horse_id, r]));
    const total = TAREAS_RUTINA.length;
    const sinTerminar: HoyPendienteItem[] = [];
    for (const h of horses) {
      const r = rutinaDe.get(h.id);
      const faltan = TAREAS_RUTINA.filter((t) => !r || r[t] !== true);
      const hechas = total - faltan.length;
      if (faltan.length > 0) {
        sinTerminar.push({
          kind: 'rutina',
          id: `rutina-${h.id}`,
          horse_id: h.id,
          horse_name: h.name,
          photo_url: h.image_url ?? null,
          title: textoFalta(faltan),
          tareas_faltan: faltan,
          tareas_hechas: hechas,
          tareas_total: total,
          appointment_id: null,
          at: null,
          author_name: null,
        });
      }
      if (r && hechas > 0) {
        const ultima = ultimaTilde(r);
        hecho.push({
          kind: 'rutina',
          id: `rutina-${h.id}`,
          horse_id: h.id,
          horse_name: h.name,
          author_name: ultima?.by_name ?? r.filler?.name ?? null,
          at: ultima?.at ?? (r.updated_at ?? r.created_at ?? desde).toISOString(),
          title: faltan.length === 0 ? 'Rutina completa' : `Rutina: ${hechas} de ${total}`,
          detail: r.observations ?? null,
          photo_url: null,
          appointment_id: null,
        });
      }
    }
    // Primero a los que más les falta; a igualdad, por nombre.
    sinTerminar.sort((a, b) =>
      b.tareas_faltan.length - a.tareas_faltan.length || a.horse_name.localeCompare(b.horse_name, 'es'));
    pendiente.push(...sinTerminar);

    for (const p of fotos) {
      hecho.push({
        kind: 'foto',
        id: `foto-${p.id}`,
        horse_id: p.horse_id,
        horse_name: nombre(p.horse_id),
        author_name: p.photographer?.name ?? null,
        at: p.taken_at.toISOString(),
        title: 'Foto',
        detail: p.caption ?? null,
        photo_url: p.url,
        appointment_id: null,
      });
    }

    for (const t of entrenos) {
      const dist = t.distance_km != null ? Number(t.distance_km) : null;
      const disc = t.discipline ?? 'Entrenamiento';
      hecho.push({
        kind: 'entrenamiento',
        id: `entrenamiento-${t.id}`,
        horse_id: t.horse_id,
        horse_name: nombre(t.horse_id),
        author_name: t.author_name ?? null,
        at: instante(t),
        title: dist != null && Number.isFinite(dist) ? `${disc} · ${dist} km` : disc,
        detail: t.description ?? null,
        photo_url: null,
        appointment_id: null,
      });
    }

    hecho.sort((a, b) => b.at.localeCompare(a.at));

    return {
      dia,
      pendiente: pendiente.slice(0, MAX_ITEMS_HOY),
      pendiente_total: pendiente.length,
      hecho: hecho.slice(0, MAX_ITEMS_HOY),
      hecho_total: hecho.length,
    };
  }
}

/** Cuántas tareas se nombran en "Falta: …" antes de contar el resto. */
const TAREAS_NOMBRADAS = 3;

/** "Falta: comida tarde, cepillado y 2 más" a partir de las tareas sin hacer. */
function textoFalta(faltan: readonly TareaRutina[]): string {
  const nombres = faltan.slice(0, TAREAS_NOMBRADAS).map((t) => (TAREA_INFO[t]?.label ?? t).toLowerCase());
  const resto = faltan.length - nombres.length;
  return `Falta: ${nombres.join(', ')}${resto > 0 ? ` y ${resto} más` : ''}`;
}

/** La tilde más reciente de la rutina, si hay alguna. */
function ultimaTilde(r: DailyRoutine): { by_name: string | null; at: string } | null {
  let ultima: { by_name: string | null; at: string } | null = null;
  for (const t of Object.values(r.task_log ?? {})) {
    if (t && (!ultima || t.at > ultima.at)) ultima = t;
  }
  return ultima;
}

/** "YYYY-MM-01" del mes de ese día. */
function primerDiaDelMes(dia: string): string {
  return `${dia.slice(0, 7)}-01`;
}

/** Diferencia (ms) entre UTC y la hora argentina en ese instante. */
function offsetMs(instante: Date): number {
  const enZona = new Date(instante.toLocaleString('en-US', { timeZone: ZONA_AR }));
  const enUtc = new Date(instante.toLocaleString('en-US', { timeZone: 'UTC' }));
  return enUtc.getTime() - enZona.getTime();
}
