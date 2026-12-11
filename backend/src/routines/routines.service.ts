import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DailyRoutine } from './daily-routine.entity';
import { UpsertRoutineDto } from './dto/upsert-routine.dto';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { HorsesService } from '../horses/horses.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/notification.entity';
import { diaEnZona, sumarDiasISO } from '../common/fechas';
import { ROLES_RUTINA, ROLES_SUPERVISION } from '../common/permisos';
import { enEstablecimientoAjeno } from '../common/acceso-caballo';
import {
  CATEGORIAS_RUTINA,
  TAREA_INFO,
  TAREAS_RUTINA,
  avance,
  esTareaRetirada,
  esTareaRutina,
  rolTildaTarea,
  type CategoriaRutina,
  type SupervisionRutina,
  type TareaRutina,
  type TildeRutina,
} from './rutina-tareas';

/** Hasta cuántos días atrás se acepta tildar (la cola offline del celular). */
const DIAS_ATRAS_MAX = 30;

/** Tema del aviso "se cargó la rutina": uno por caballo y destinatario. */
const TEMA_RUTINA = 'rutina:';

@Injectable()
export class RoutinesService {
  private readonly logger = new Logger(RoutinesService.name);

  constructor(
    @InjectRepository(DailyRoutine)
    private readonly routineRepository: Repository<DailyRoutine>,
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    private readonly horsesService: HorsesService,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async findByHorse(
    horseId: string,
    user: User,
    limit = 30,
  ): Promise<DailyRoutine[]> {
    const horse = await this.getHorse(horseId);
    await this.horsesService.assertAccess(horse, user);
    const take = Math.min(Math.max(Number.isFinite(limit) ? limit : 30, 1), 90);
    return this.routineRepository.find({
      where: { horse_id: horseId },
      order: { date: 'DESC' },
      take,
    });
  }

  /**
   * Tilda o destilda UNA tarea del día. Idempotente: tildar algo ya tildado
   * no cambia el autor ni la hora originales; destildar algo sin tildar no
   * hace nada. Es una sola sentencia (INSERT … ON CONFLICT) para que dos
   * personas tildando tareas distintas del mismo caballo a la vez no se pisen.
   *
   * `at` es la hora en que se tildó en el celular (la cola offline puede
   * mandarla tarde). Se acepta si está dentro de las últimas 48 horas y no en
   * el futuro; si no, vale la hora del servidor.
   */
  async setTask(
    horseId: string,
    date: string,
    task: string,
    done: boolean,
    user: User,
    at?: string,
  ): Promise<DailyRoutine> {
    const retirada = esTareaRetirada(task);
    if (!retirada && !esTareaRutina(task))
      throw new BadRequestException('Tarea de rutina desconocida');
    this.assertDate(date);
    const horse = await this.getHorse(horseId);
    await this.assertCanFill(horse, user);

    if (retirada || !esTareaRutina(task)) {
      // Una tarea que ya no existe ("Comida noche"): las apps instaladas (y su
      // cola offline) todavía la mandan. Se acepta sin guardar nada.
      await this.routineRepository.query(
        `INSERT INTO daily_routines (horse_id, date, filled_by) VALUES ($1, $2, $3)
         ON CONFLICT (horse_id, date) DO NOTHING`,
        [horseId, date, user.id],
      );
      return this.getRoutine(horseId, date);
    }
    this.assertTildaTarea(task, user);

    const { changed } = await this.writeTask(
      horseId,
      date,
      task,
      done,
      user,
      horaTilde(at),
    );
    const routine = await this.getRoutine(horseId, date);

    if (done && changed) {
      // No frena la respuesta: el aviso es secundario a guardar la tilde.
      void this.notifyRoutine(horse, user, routine).catch((err) =>
        this.logger.warn(`Aviso de rutina falló: ${String(err)}`),
      );
    }
    return routine;
  }

  /**
   * Carga varias cosas del día a la vez (el endpoint viejo). Ahora cada tarea
   * pasa por `setTask`, así también queda registrado quién y cuándo.
   */
  async upsert(
    horseId: string,
    dto: UpsertRoutineDto,
    user: User,
  ): Promise<DailyRoutine> {
    this.assertDate(dto.date);
    const horse = await this.getHorse(horseId);
    await this.assertCanFill(horse, user);

    const ahora = new Date();
    let algunaNueva = false;
    // Primero se valida todo: no queda una carga a medias si una tarea no le toca.
    for (const task of TAREAS_RUTINA) {
      if (typeof dto[task] === 'boolean') this.assertTildaTarea(task, user);
    }
    for (const task of TAREAS_RUTINA) {
      const v = dto[task];
      if (typeof v !== 'boolean') continue;
      const { changed } = await this.writeTask(
        horseId,
        dto.date,
        task,
        v,
        user,
        ahora,
      );
      if (v && changed) algunaNueva = true;
    }

    if (dto.observations !== undefined) {
      await this.routineRepository.query(
        `INSERT INTO daily_routines (horse_id, date, observations, filled_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (horse_id, date) DO UPDATE
           SET observations = EXCLUDED.observations, updated_at = now()`,
        [horseId, dto.date, dto.observations || null, user.id],
      );
    } else if (!algunaNueva) {
      // Nada que tildar ni nota: igual se garantiza que el día exista.
      await this.routineRepository.query(
        `INSERT INTO daily_routines (horse_id, date, filled_by) VALUES ($1, $2, $3)
         ON CONFLICT (horse_id, date) DO NOTHING`,
        [horseId, dto.date, user.id],
      );
    }

    const routine = await this.getRoutine(horseId, dto.date);
    if (algunaNueva) {
      void this.notifyRoutine(horse, user, routine).catch((err) =>
        this.logger.warn(`Aviso de rutina falló: ${String(err)}`),
      );
    }
    return routine;
  }

  /**
   * Supervisión del día: avance por categoría (comida, cuidados, trabajo),
   * por caballo y por persona, a partir de las tildes. Los caballos son los
   * que el usuario ve en su listado (mismo criterio que la pantalla Caballos).
   */
  async supervision(user: User, dia?: string): Promise<SupervisionRutina> {
    if (!ROLES_SUPERVISION.includes(user.role)) {
      throw new ForbiddenException('No tenés acceso a la supervisión');
    }
    const fecha = dia ?? diaEnZona(new Date());
    if (!esFechaISO(fecha))
      throw new BadRequestException('Fecha inválida (YYYY-MM-DD)');

    const horses = await this.horsesService.findAll(user);
    const ids = horses.map((h) => h.id);
    const routines = ids.length
      ? await this.routineRepository.find({
          where: { horse_id: In(ids), date: fecha },
        })
      : [];

    const supervision = calcularSupervision(
      fecha,
      horses.map((h) => ({
        id: h.id,
        name: h.name,
        image_url: h.image_url ?? null,
      })),
      routines,
    );

    // El rol de cada persona ("Por persona" muestra si es peón, jinete...).
    const idsPersonas = supervision.personas.map((p) => p.user_id);
    if (idsPersonas.length) {
      const filas: { id: string; role: string }[] =
        await this.routineRepository.query(
          `SELECT id, role FROM users WHERE id = ANY($1::uuid[])`,
          [idsPersonas],
        );
      const roles = new Map(filas.map((f) => [f.id, f.role]));
      for (const p of supervision.personas) p.role = roles.get(p.user_id) ?? null;
    }
    return supervision;
  }

  // ─── Internos ──────────────────────────────────────────────────────────────

  private async writeTask(
    horseId: string,
    date: string,
    task: TareaRutina,
    done: boolean,
    user: User,
    at: Date,
  ): Promise<{ changed: boolean }> {
    const tilde: TildeRutina = {
      by: user.id,
      by_name: user.name ?? null,
      at: at.toISOString(),
    };
    // `task` viene de la lista blanca TAREAS_RUTINA: es seguro como identificador.
    const col = `"${task}"`;
    const rows: { prev: boolean | null }[] = await this.routineRepository.query(
      `WITH prev AS (
         SELECT ${col} AS v FROM daily_routines WHERE horse_id = $1 AND date = $2
       )
       INSERT INTO daily_routines (horse_id, date, ${col}, task_log, filled_by)
       VALUES ($1, $2, $3,
               CASE WHEN $3 THEN jsonb_build_object($4::text, $5::jsonb) ELSE '{}'::jsonb END,
               $6)
       ON CONFLICT (horse_id, date) DO UPDATE SET
         ${col} = EXCLUDED.${col},
         task_log = CASE
           WHEN NOT EXCLUDED.${col} THEN daily_routines.task_log - $4::text
           WHEN daily_routines.${col} AND daily_routines.task_log ? $4::text THEN daily_routines.task_log
           ELSE daily_routines.task_log || jsonb_build_object($4::text, $5::jsonb)
         END,
         updated_at = CASE WHEN daily_routines.${col} = EXCLUDED.${col}
                           THEN daily_routines.updated_at ELSE now() END
       RETURNING (SELECT v FROM prev) AS prev`,
      [horseId, date, done, task, JSON.stringify(tilde), user.id],
    );
    const prev = rows[0]?.prev ?? false;
    return { changed: prev !== done };
  }

  private async getRoutine(
    horseId: string,
    date: string,
  ): Promise<DailyRoutine> {
    const r = await this.routineRepository.findOne({
      where: { horse_id: horseId, date },
    });
    if (!r) throw new NotFoundException('Rutina no encontrada');
    return r;
  }

  private async getHorse(horseId: string): Promise<Horse> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    return horse;
  }

  /**
   * Pueden tildar peón, jinete, encargado, establecimiento y propietario en
   * los caballos a los que tienen acceso (el peón y el jinete, solo en los
   * asignados: eso ya lo resuelve `assertAccess`). El propietario, solo en
   * los suyos o de los que es co-dueño, y solo si los tiene por su cuenta: si
   * el caballo está en una caballeriza o un haras, la rutina la carga el
   * equipo del lugar y él la mira.
   */
  private async assertCanFill(horse: Horse, user: User): Promise<void> {
    if (!ROLES_RUTINA.includes(user.role)) {
      throw new ForbiddenException('Tu rol no carga la rutina diaria');
    }
    if (user.role === 'propietario') {
      if (horse.owner_id !== user.id) {
        const coDueno = await this.horseUserRepository.findOne({
          where: { horse_id: horse.id, user_id: user.id, role: 'owner' },
        });
        if (!coDueno)
          throw new ForbiddenException('No tenés acceso a este caballo');
      }
      if (await enEstablecimientoAjeno(this.horseRepository.manager, horse, user.id)) {
        throw new ForbiddenException(
          'La rutina de este caballo la carga el establecimiento donde está',
        );
      }
      return;
    }
    await this.horsesService.assertAccess(horse, user);
  }

  /** El jinete solo tilda el Entrenamiento; el resto de los roles, todas. */
  private assertTildaTarea(task: TareaRutina, user: User): void {
    if (!rolTildaTarea(user.role, task)) {
      throw new ForbiddenException(
        `Tu rol no tilda "${TAREA_INFO[task].label}" en la rutina`,
      );
    }
  }

  /** Fecha YYYY-MM-DD válida, no más de un día en el futuro ni de 30 atrás (hora AR). */
  private assertDate(date: string): void {
    if (!esFechaISO(date))
      throw new BadRequestException('Fecha inválida (YYYY-MM-DD)');
    const hoy = diaEnZona(new Date());
    if (
      date > sumarDiasISO(hoy, 1) ||
      date < sumarDiasISO(hoy, -DIAS_ATRAS_MAX)
    ) {
      throw new BadRequestException(
        'La fecha de la rutina está fuera de rango',
      );
    }
  }

  /**
   * Aviso al propietario y a los encargados de la caballeriza cuando otro
   * carga la rutina. UNO por caballo (tema `rutina:<horse>`), que se
   * actualiza con cada tilde; vuelve a no leído cuando empieza un día nuevo.
   */
  private async notifyRoutine(
    horse: Horse,
    user: User,
    routine: DailyRoutine,
  ): Promise<void> {
    if (horse.owner_id === user.id) return;
    const recipientIds = await this.resolveRecipients(horse, user);
    const summary = buildSummary(routine);
    for (const recipient_id of recipientIds) {
      const r = await this.notificationsService.upsertTopic({
        type: NotificationType.ROUTINE_FILLED,
        title: `Rutina diaria — ${horse.name}`,
        message: `${user.name} cargó la rutina de ${horse.name}: ${summary}`,
        recipient_id,
        topic_key: `${TEMA_RUTINA}${horse.id}`,
        relevance_key: routine.date,
        actor_id: user.id,
        horse_id: horse.id,
        ref_id: routine.id,
      });
      if (r.notify)
        void this.gateway.sendToUser(recipient_id, r.notification, {
          push: r.push,
        });
    }
  }

  /**
   * El propietario del caballo más los encargados de su organización, sin
   * repetir y sin quien hizo la acción.
   */
  private async resolveRecipients(horse: Horse, user: User): Promise<string[]> {
    const recipients = new Set<string>();
    if (horse.owner_id) recipients.add(horse.owner_id);

    if (horse.organization_id) {
      const encargados: { user_id: string }[] =
        await this.horseRepository.query(
          `SELECT om.user_id
           FROM organization_members om
          WHERE om.organization_id = $1
            AND om.role_in_org = 'encargado'`,
          [horse.organization_id],
        );
      for (const e of encargados) recipients.add(e.user_id);
    }

    recipients.delete(user.id);
    return [...recipients];
  }
}

// ─── Funciones puras (testeables sin base) ───────────────────────────────────

export function esFechaISO(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/** Hora de la tilde: la del celular si es creíble (últimas 48 h), si no ahora. */
export function horaTilde(
  at: string | undefined,
  ahora: Date = new Date(),
): Date {
  if (!at) return ahora;
  const t = new Date(at);
  if (isNaN(t.getTime())) return ahora;
  const diff = ahora.getTime() - t.getTime();
  if (diff < -60_000 || diff > 48 * 3_600_000) return ahora;
  return t;
}

function buildSummary(r: DailyRoutine): string {
  const items: string[] = [];
  if (r.morning_feed || r.afternoon_feed) items.push('comió');
  if (r.water_ok) items.push('tomó agua');
  if (r.box_cleaned) items.push('box limpio');
  if (r.groomed) items.push('cepillado');
  if (r.paddock) items.push('salió al paddock');
  if (r.trained) items.push('entrenó');
  if (r.health_check) items.push('revisión de salud');
  return items.length ? items.join(', ') : 'rutina registrada';
}

/**
 * Las tildes de una rutina, con su autor. Si una tarea figura hecha pero no
 * tiene entrada en `task_log` (cargas anteriores a este modelo que la
 * migración no alcanzó), se atribuye a quien creó la rutina, a su hora.
 */
export function tildesDe(
  r: DailyRoutine,
): { task: TareaRutina; tilde: TildeRutina }[] {
  const out: { task: TareaRutina; tilde: TildeRutina }[] = [];
  for (const task of TAREAS_RUTINA) {
    if (!r[task]) continue;
    const t = r.task_log?.[task];
    out.push({
      task,
      tilde: t ?? {
        by: r.filled_by,
        by_name: r.filler?.name ?? null,
        at: new Date(r.created_at).toISOString(),
      },
    });
  }
  return out;
}

const vacioPorCategoria = <T>(f: () => T): Record<CategoriaRutina, T> => ({
  comida: f(),
  cuidados: f(),
  trabajo: f(),
});

const TOTAL_POR_CATEGORIA: Record<CategoriaRutina, number> =
  TAREAS_RUTINA.reduce(
    (acc, t) => {
      acc[TAREA_INFO[t].categoria] += 1;
      return acc;
    },
    vacioPorCategoria(() => 0),
  );

export function calcularSupervision(
  dia: string,
  horses: { id: string; name: string; image_url: string | null }[],
  routines: DailyRoutine[],
): SupervisionRutina {
  const porCaballo = new Map(routines.map((r) => [r.horse_id, r]));
  const hechasCat = vacioPorCategoria(() => 0);
  const personas = new Map<
    string,
    SupervisionRutina['personas'][number] & { _caballos: Set<string> }
  >();

  const caballos = horses.map((h) => {
    const r = porCaballo.get(h.id);
    const tildes = r ? tildesDe(r) : [];
    const cat = vacioPorCategoria(() => 0);
    let ultima: string | null = null;

    for (const { task, tilde } of tildes) {
      const c = TAREA_INFO[task].categoria;
      cat[c] += 1;
      hechasCat[c] += 1;
      if (!ultima || tilde.at > ultima) ultima = tilde.at;

      let p = personas.get(tilde.by);
      if (!p) {
        p = {
          user_id: tilde.by,
          name: tilde.by_name,
          role: null,
          tildes: 0,
          por_categoria: vacioPorCategoria(() => 0),
          caballos: 0,
          ultima: tilde.at,
          _caballos: new Set(),
        };
        personas.set(tilde.by, p);
      }
      p.tildes += 1;
      p.por_categoria[c] += 1;
      p._caballos.add(h.id);
      if (tilde.at > p.ultima) p.ultima = tilde.at;
      if (!p.name && tilde.by_name) p.name = tilde.by_name;
    }

    const hechas = tildes.length;
    return {
      horse_id: h.id,
      horse_name: h.name,
      photo_url: h.image_url,
      avance: avance(hechas, TAREAS_RUTINA.length),
      por_categoria: {
        comida: avance(cat.comida, TOTAL_POR_CATEGORIA.comida),
        cuidados: avance(cat.cuidados, TOTAL_POR_CATEGORIA.cuidados),
        trabajo: avance(cat.trabajo, TOTAL_POR_CATEGORIA.trabajo),
      },
      ultima,
    };
  });

  // Los que van más atrasados primero: es lo que el encargado tiene que mirar.
  caballos.sort(
    (a, b) =>
      a.avance.pct - b.avance.pct || a.horse_name.localeCompare(b.horse_name),
  );

  const n = horses.length;
  const categorias = CATEGORIAS_RUTINA.map((c) => ({
    ...c,
    ...avance(hechasCat[c.key], TOTAL_POR_CATEGORIA[c.key] * n),
  }));
  const totalHechas = hechasCat.comida + hechasCat.cuidados + hechasCat.trabajo;

  return {
    dia,
    total: avance(totalHechas, TAREAS_RUTINA.length * n),
    categorias,
    caballos,
    personas: [...personas.values()]
      .map(({ _caballos, ...p }) => ({ ...p, caballos: _caballos.size }))
      .sort(
        (a, b) =>
          b.tildes - a.tildes || (a.name ?? '').localeCompare(b.name ?? ''),
      ),
  };
}
