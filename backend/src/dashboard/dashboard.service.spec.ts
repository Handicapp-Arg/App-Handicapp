import { DashboardService } from './dashboard.service';
import type { User } from '../auth/user.entity';
import { diaEnZona } from '../common/fechas';
import { TAREAS_RUTINA } from '../routines/rutina-tareas';

const HOY = diaEnZona(new Date());

/** Query builder encadenable que termina devolviendo lo que se le pase. */
function qb(resultado: { many?: unknown[]; raw?: unknown[] }) {
  const b: Record<string, jest.Mock> = {};
  for (const m of ['where', 'andWhere', 'select', 'addSelect', 'groupBy', 'orderBy', 'addOrderBy', 'leftJoin', 'limit']) {
    b[m] = jest.fn(() => b);
  }
  b.getMany = jest.fn().mockResolvedValue(resultado.many ?? []);
  b.getRawMany = jest.fn().mockResolvedValue(resultado.raw ?? []);
  return b;
}

function armar(horses: unknown[], opts: { rutinas?: unknown[]; entrenos?: unknown[] } = {}) {
  const routineQb = qb({ many: opts.rutinas ?? [] });
  const eventQb = qb({ raw: opts.entrenos ?? [] });
  const appointmentQb = qb({ many: [] });
  const repo = (extra: Record<string, unknown> = {}) => ({
    find: jest.fn().mockResolvedValue([]),
    query: jest.fn().mockResolvedValue([]),
    ...extra,
  });
  const billRepository = repo();
  const horsesService = { findAll: jest.fn().mockResolvedValue(horses) };
  const svc = new DashboardService(
    repo() as never, // users
    repo() as never, // horses
    repo({ createQueryBuilder: jest.fn(() => eventQb) }) as never, // events
    repo() as never, // medical
    repo({ createQueryBuilder: jest.fn(() => routineQb) }) as never, // routines
    repo() as never, // photos
    repo() as never, // metrics
    repo({ createQueryBuilder: jest.fn(() => appointmentQb) }) as never, // appointments
    billRepository as never,
    horsesService as never,
  );
  return { svc, billRepository, routineQb };
}

const caballo = (id: string, name: string, health: unknown = null) => ({
  id, name, image_url: null, organization_id: null, establishment: null, health,
});

describe('DashboardService.getHoy · jinete y peón', () => {
  it.each(['jinete', 'peon'] as const)('el %s recibe su propio bloque de campo, no el del propietario', async (rol) => {
    const { svc, billRepository } = armar(
      [
        caballo('h1', 'Malbec', { status: 'rojo', next_due: '2026-01-01', name: 'AIE', faltan: 1 }),
        caballo('h2', 'Zaino'),
      ],
      {
        rutinas: [{ horse_id: 'h1', date: HOY, morning_feed: true, water_ok: true, trained: true }],
        entrenos: [{ horse_id: 'h1', n: '2' }],
      },
    );
    const hoy = await svc.getHoy({ id: 'u1', role: rol } as User);

    expect(hoy.role).toBe(rol);
    // No ven la libreta ni la plata: Atención vacía y sin facturas.
    expect(hoy.atencion).toEqual({ filas: [], mas: 0, sin_cargar_caballos: 0 });
    expect(billRepository.find).not.toHaveBeenCalled();

    expect(hoy.bloque?.tipo).toBe('campo');
    if (hoy.bloque?.tipo !== 'campo') return;
    expect(hoy.bloque.caballos_asignados).toBe(2);
    // El total sale del catálogo de tareas (no de un número fijo: la lista cambia).
    const porCaballo = TAREAS_RUTINA.length;
    expect(hoy.bloque.rutina).toEqual({ hechas: 3, total: 2 * porCaballo });
    expect(hoy.bloque.entrenamientos_hoy).toBe(2);
    expect(hoy.bloque.caballos).toEqual([
      { horse_id: 'h1', horse_name: 'Malbec', photo_url: null, tareas_hechas: 3, tareas_total: porCaballo, entrenado_hoy: true },
      { horse_id: 'h2', horse_name: 'Zaino', photo_url: null, tareas_hechas: 0, tareas_total: porCaballo, entrenado_hoy: false },
    ]);
  });

  it('sin caballos asignados: bloque de campo vacío', async () => {
    const { svc, routineQb } = armar([]);
    const hoy = await svc.getHoy({ id: 'u1', role: 'peon' } as User);
    expect(hoy.bloque).toEqual({
      tipo: 'campo', caballos_asignados: 0, rutina: { hechas: 0, total: 0 }, entrenamientos_hoy: 0, caballos: [],
    });
    expect(routineQb.getMany).not.toHaveBeenCalled();
  });

  it('el propietario sigue sin bloque y con sus vencidas', async () => {
    const { svc } = armar([caballo('h1', 'Malbec', { status: 'rojo', next_due: '2026-01-01', name: 'AIE', faltan: 0 })]);
    const hoy = await svc.getHoy({ id: 'u1', role: 'propietario' } as User);
    expect(hoy.role).toBe('propietario');
    expect(hoy.bloque).toBeNull();
    expect(hoy.atencion.filas).toHaveLength(1);
  });
});

describe('DashboardService.getHoy · supervisión: solo lo de hoy', () => {
  /** Instante de hoy a esa hora argentina (UTC-3 fijo). */
  const hoyALas = (hhmm: string) => new Date(`${HOY}T${hhmm}:00-03:00`);

  function armarSupervision() {
    const caballos = [
      { id: 'h1', name: 'Malbec', image_url: 'malbec.jpg' },
      { id: 'h2', name: 'Zaino', image_url: null },
      { id: 'h3', name: 'Alazán', image_url: null },
    ];
    const todas = Object.fromEntries(TAREAS_RUTINA.map((t) => [t, true]));
    const rutinasHoy = [
      // Malbec: completa.
      {
        horse_id: 'h1', date: HOY, ...todas, observations: null,
        task_log: { water_ok: { by: 'u9', by_name: 'Juan', at: hoyALas('08:30').toISOString() } },
        updated_at: hoyALas('08:30'), created_at: hoyALas('07:00'),
      },
      // Zaino: solo el agua.
      {
        horse_id: 'h2', date: HOY, water_ok: true, observations: null, task_log: {},
        updated_at: hoyALas('07:15'), created_at: hoyALas('07:15'),
      },
    ];
    const turnosHoy = [
      { id: 't1', horse_id: 'h2', type: 'herrero', title: 'Herrero', scheduled_at: hoyALas('16:00'), professional: 'Pérez', completed: false },
      { id: 't2', horse_id: 'h1', type: 'veterinario', title: 'Control', scheduled_at: hoyALas('09:00'), professional: null, completed: true },
    ];
    const entrenosHoy = [
      { id: 'e1', horse_id: 'h1', event_time: '10:00:00', created_at: hoyALas('10:05'), description: 'Suave', author_name: 'Ana', distance_km: '4', discipline: 'Galope' },
    ];
    const avisosHoy = [
      { id: 'a1', horse_id: 'h3', event_time: null, created_at: hoyALas('11:00'), description: '⚠️ Renguea', author_name: 'Juan' },
    ];

    const repo = (extra: Record<string, unknown> = {}) => ({
      find: jest.fn().mockResolvedValue([]),
      query: jest.fn().mockResolvedValue([]),
      ...extra,
    });
    const secuencia = (...qbs: ReturnType<typeof qb>[]) => {
      const f = jest.fn();
      for (const q of qbs) f.mockReturnValueOnce(q);
      return f;
    };
    // Orden de las consultas: feed histórico primero, después lo de hoy.
    const rutinaHoyQb = qb({ many: rutinasHoy });
    const fotoHoyQb = qb({ many: [] });
    const entrenoHoyQb = qb({ raw: entrenosHoy });
    const avisoHoyQb = qb({ raw: avisosHoy });
    const svc = new DashboardService(
      repo({ query: jest.fn().mockResolvedValue([{ organization_id: 'o1' }]) }) as never, // users
      repo({ createQueryBuilder: jest.fn(() => qb({ raw: caballos })) }) as never, // horses
      repo({ createQueryBuilder: secuencia(qb({}), qb({}), entrenoHoyQb, avisoHoyQb) }) as never, // events
      repo() as never, // medical
      repo({ createQueryBuilder: secuencia(qb({}), rutinaHoyQb) }) as never, // routines
      repo({ createQueryBuilder: secuencia(qb({}), fotoHoyQb) }) as never, // photos
      repo() as never, // metrics
      repo({ createQueryBuilder: secuencia(qb({ many: turnosHoy })) }) as never, // appointments
      repo() as never, // bills
      { findAll: jest.fn().mockResolvedValue([]) } as never,
    );
    return { svc, rutinaHoyQb, entrenoHoyQb, fotoHoyQb };
  }

  it('separa Pendiente y Hecho, filtra por el día argentino y conserva el feed anterior', async () => {
    const { svc, rutinaHoyQb, entrenoHoyQb, fotoHoyQb } = armarSupervision();
    const hoy = await svc.getHoy({ id: 'u1', role: 'establecimiento' } as User);

    expect(hoy.bloque?.tipo).toBe('supervision');
    if (hoy.bloque?.tipo !== 'supervision') return;
    // Compatibilidad: los campos de siempre siguen estando.
    expect(hoy.bloque).toEqual(expect.objectContaining({ horses_total: 3, feed: [] }));

    // Las consultas de hoy filtran por fecha.
    expect(rutinaHoyQb.andWhere).toHaveBeenCalledWith('r.date = :dia', { dia: HOY });
    expect(entrenoHoyQb.andWhere).toHaveBeenCalledWith('event.date = :dia', { dia: HOY });
    expect(fotoHoyQb.andWhere).toHaveBeenCalledWith(
      'p.taken_at >= :desde AND p.taken_at < :hasta',
      { desde: hoyALas('00:00'), hasta: new Date(hoyALas('00:00').getTime() + 86_400_000) },
    );

    const { pendiente, hecho, pendiente_total, hecho_total, dia } = hoy.bloque.hoy;
    expect(dia).toBe(HOY);

    // Pendiente: aviso, turno sin hacer y rutinas sin terminar (primero la que más falta).
    expect(pendiente.map((p) => p.id)).toEqual(['aviso-a1', 'turno-t1', 'rutina-h3', 'rutina-h2']);
    expect(pendiente_total).toBe(4);
    expect(pendiente[0]).toEqual(expect.objectContaining({ kind: 'aviso', title: 'Renguea', author_name: 'Juan', at: hoyALas('11:00').toISOString() }));
    expect(pendiente[1]).toEqual(expect.objectContaining({ kind: 'turno', appointment_id: 't1', at: hoyALas('16:00').toISOString(), author_name: 'Pérez' }));
    const zaino = pendiente[3];
    expect(zaino.tareas_hechas).toBe(1);
    expect(zaino.tareas_total).toBe(TAREAS_RUTINA.length);
    expect(zaino.tareas_faltan).toEqual(TAREAS_RUTINA.filter((t) => t !== 'water_ok'));
    expect(zaino.title).toMatch(/^Falta: /);
    // Malbec terminó: no está en pendiente.
    expect(pendiente.some((p) => p.horse_id === 'h1' && p.kind === 'rutina')).toBe(false);

    // Hecho: del más reciente al más viejo; la hora del evento es hora argentina.
    expect(hecho.map((h) => h.id)).toEqual(['entrenamiento-e1', 'turno-t2', 'rutina-h1', 'rutina-h2']);
    expect(hecho_total).toBe(4);
    expect(hecho[0]).toEqual(expect.objectContaining({ title: 'Galope · 4 km', at: hoyALas('10:00').toISOString() }));
    expect(hecho[2]).toEqual(expect.objectContaining({ title: 'Rutina completa', author_name: 'Juan' }));
    expect(hecho[3].title).toBe(`Rutina: 1 de ${TAREAS_RUTINA.length}`);
  });

  it('sin caballerizas: listas vacías', async () => {
    const { svc } = armar([]);
    const hoy = await svc.getHoy({ id: 'u1', role: 'encargado' } as User);
    expect(hoy.bloque).toEqual({
      tipo: 'supervision', horses_total: 0, activity_today: 0, alerts_count: 0, feed: [],
      hoy: { dia: HOY, pendiente: [], pendiente_total: 0, hecho: [], hecho_total: 0 },
    });
  });
});
