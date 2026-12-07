import { DashboardService } from './dashboard.service';
import type { User } from '../auth/user.entity';
import { diaEnZona } from '../common/fechas';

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
    expect(hoy.bloque.rutina).toEqual({ hechas: 3, total: 18 });
    expect(hoy.bloque.entrenamientos_hoy).toBe(2);
    expect(hoy.bloque.caballos).toEqual([
      { horse_id: 'h1', horse_name: 'Malbec', photo_url: null, tareas_hechas: 3, tareas_total: 9, entrenado_hoy: true },
      { horse_id: 'h2', horse_name: 'Zaino', photo_url: null, tareas_hechas: 0, tareas_total: 9, entrenado_hoy: false },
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
