// expo-server-sdk es ESM y jest no lo transforma; el push no se usa acá.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  RoutinesService,
  calcularSupervision,
  esFechaISO,
  horaTilde,
  tildesDe,
} from './routines.service';
import type { DailyRoutine } from './daily-routine.entity';
import type { User } from '../auth/user.entity';
import { diaEnZona } from '../common/fechas';

const HOY = diaEnZona(new Date());

function rutina(p: Partial<DailyRoutine>): DailyRoutine {
  return {
    id: 'r1',
    horse_id: 'h1',
    date: HOY,
    morning_feed: false,
    afternoon_feed: false,
    evening_feed: false,
    water_ok: false,
    paddock: false,
    trained: false,
    health_check: false,
    box_cleaned: false,
    groomed: false,
    observations: null,
    task_log: {},
    filled_by: 'u0',
    created_at: new Date('2026-12-03T10:00:00Z'),
    updated_at: new Date('2026-12-03T10:00:00Z'),
    ...p,
  } as DailyRoutine;
}

function armar(
  opts: {
    prev?: boolean | null;
    horse?: Record<string, unknown>;
    orgOwner?: string;
  } = {},
) {
  const horse = {
    id: 'h1',
    name: 'Malbec',
    owner_id: 'owner',
    organization_id: null,
    ...opts.horse,
  };
  const routineRepository = {
    query: jest.fn().mockResolvedValue([{ prev: opts.prev ?? null }]),
    findOne: jest.fn().mockResolvedValue(rutina({ morning_feed: true })),
    find: jest.fn().mockResolvedValue([]),
  };
  const horseRepository = {
    findOne: jest.fn().mockResolvedValue(horse),
    query: jest.fn().mockResolvedValue([]),
    // enEstablecimientoAjeno: dueño de la organización del caballo.
    manager: {
      query: jest.fn().mockResolvedValue([{ owner_id: opts.orgOwner ?? 'otro' }]),
    },
  };
  const horseUserRepository = { findOne: jest.fn().mockResolvedValue(null) };
  const horsesService = {
    assertAccess: jest.fn().mockResolvedValue(undefined),
    findAll: jest.fn().mockResolvedValue([]),
  };
  const notificationsService = {
    upsertTopic: jest.fn().mockResolvedValue({
      notification: { id: 'n1' },
      notify: true,
      push: true,
    }),
  };
  const gateway = { sendToUser: jest.fn().mockResolvedValue(undefined) };
  const svc = new RoutinesService(
    routineRepository as never,
    horseRepository as never,
    horseUserRepository as never,
    horsesService as never,
    notificationsService as never,
    gateway as never,
  );
  return {
    svc,
    routineRepository,
    horseUserRepository,
    horsesService,
    notificationsService,
    gateway,
  };
}

const peon = { id: 'p1', name: 'Juan', role: 'peon' } as User;

describe('RoutinesService.setTask', () => {
  it('tilda una tarea con una sola sentencia atómica y devuelve la rutina', async () => {
    const { svc, routineRepository, horsesService } = armar();
    const r = await svc.setTask('h1', HOY, 'morning_feed', true, peon);
    expect(horsesService.assertAccess).toHaveBeenCalled();
    const [sql, params] = routineRepository.query.mock.calls[0] as [
      string,
      unknown[],
    ];
    expect(sql).toContain('ON CONFLICT (horse_id, date) DO UPDATE');
    expect(sql).toContain('"morning_feed"');
    expect(params[2]).toBe(true);
    expect(params[3]).toBe('morning_feed');
    expect(JSON.parse(params[4] as string)).toMatchObject({
      by: 'p1',
      by_name: 'Juan',
    });
    expect(r.morning_feed).toBe(true);
  });

  it('avisa al propietario solo cuando la tilde es nueva (idempotente)', async () => {
    const nueva = armar({ prev: false });
    await nueva.svc.setTask('h1', HOY, 'water_ok', true, peon);
    await new Promise((r) => setImmediate(r));
    expect(nueva.notificationsService.upsertTopic).toHaveBeenCalledWith(
      expect.objectContaining({
        recipient_id: 'owner',
        topic_key: 'rutina:h1',
        relevance_key: HOY,
      }),
    );

    const repetida = armar({ prev: true });
    await repetida.svc.setTask('h1', HOY, 'water_ok', true, peon);
    await new Promise((r) => setImmediate(r));
    expect(repetida.notificationsService.upsertTopic).not.toHaveBeenCalled();
  });

  it('el veterinario no tilda', async () => {
    const { svc } = armar();
    await expect(
      svc.setTask('h1', HOY, 'water_ok', true, {
        id: 'v',
        role: 'veterinario',
      } as User),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('jinete, encargado y establecimiento pasan por assertAccess', async () => {
    for (const role of ['jinete', 'encargado', 'establecimiento']) {
      const { svc, horsesService } = armar();
      await svc.setTask('h1', HOY, 'trained', true, {
        id: 'x',
        name: 'X',
        role,
      } as User);
      expect(horsesService.assertAccess).toHaveBeenCalled();
    }
  });

  it('el jinete solo tilda Entrenamiento', async () => {
    const jinete = { id: 'j', name: 'Ana', role: 'jinete' } as User;
    for (const task of ['paddock', 'morning_feed', 'water_ok', 'health_check']) {
      const { svc, routineRepository } = armar();
      await expect(
        svc.setTask('h1', HOY, task, true, jinete),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(routineRepository.query).not.toHaveBeenCalled();
    }
    // Por el endpoint viejo tampoco: no queda una carga a medias.
    const viejo = armar();
    await expect(
      viejo.svc.upsert('h1', { date: HOY, trained: true, paddock: true }, jinete),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(viejo.routineRepository.query).not.toHaveBeenCalled();

    const ok = armar();
    await ok.svc.upsert('h1', { date: HOY, trained: true }, jinete);
    expect(ok.routineRepository.query).toHaveBeenCalled();
  });

  it('el propietario con el caballo en un establecimiento solo mira', async () => {
    const dueno = { id: 'owner', name: 'Dueño', role: 'propietario' } as User;
    const enCaballeriza = armar({ horse: { establishment_id: 'haras' } });
    await expect(
      enCaballeriza.svc.setTask('h1', HOY, 'water_ok', true, dueno),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(enCaballeriza.routineRepository.query).not.toHaveBeenCalled();

    // Sin establishment_id pero en la organización de otro: tampoco.
    const enOrg = armar({ horse: { organization_id: 'org1' }, orgOwner: 'haras' });
    await expect(
      enOrg.svc.setTask('h1', HOY, 'water_ok', true, dueno),
    ).rejects.toBeInstanceOf(ForbiddenException);

    // Por su cuenta (sin establecimiento ni organización): tilda.
    const solo = armar();
    await solo.svc.setTask('h1', HOY, 'water_ok', true, dueno);
    expect(solo.routineRepository.query).toHaveBeenCalled();
  });

  it('"Comida noche" ya no existe: las apps viejas no reciben error y no se guarda', async () => {
    const { svc, routineRepository, notificationsService } = armar();
    await svc.setTask('h1', HOY, 'evening_feed', true, peon);
    const sqls = routineRepository.query.mock.calls.map((c) => String(c[0]));
    expect(sqls).toHaveLength(1);
    expect(sqls[0]).not.toContain('evening_feed');
    expect(sqls[0]).toContain('DO NOTHING');
    expect(notificationsService.upsertTopic).not.toHaveBeenCalled();
  });

  it('el propietario solo tilda sus caballos o los que co-posee', async () => {
    const ajeno = armar();
    await expect(
      ajeno.svc.setTask('h1', HOY, 'paddock', true, {
        id: 'otro',
        role: 'propietario',
      } as User),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const propio = armar();
    await propio.svc.setTask('h1', HOY, 'paddock', true, {
      id: 'owner',
      role: 'propietario',
    } as User);
    expect(propio.routineRepository.query).toHaveBeenCalled();
  });

  it('rechaza tareas desconocidas y fechas fuera de rango', async () => {
    const { svc, routineRepository } = armar();
    await expect(
      svc.setTask('h1', HOY, 'drop table', true, peon),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.setTask('h1', '2020-01-01', 'water_ok', true, peon),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      svc.setTask('h1', '2026-02-30', 'water_ok', true, peon),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(routineRepository.query).not.toHaveBeenCalled();
  });
});

describe('funciones de rutina', () => {
  it('esFechaISO', () => {
    expect(esFechaISO('2026-12-03')).toBe(true);
    expect(esFechaISO('2026-02-30')).toBe(false);
    expect(esFechaISO('3/12/2026')).toBe(false);
  });

  it('horaTilde acepta la hora del celular solo si es creíble', () => {
    const ahora = new Date('2026-12-03T15:00:00Z');
    expect(horaTilde('2026-12-03T14:00:00Z', ahora).toISOString()).toBe(
      '2026-12-03T14:00:00.000Z',
    );
    expect(horaTilde('2026-11-01T14:00:00Z', ahora)).toBe(ahora);
    expect(horaTilde('2026-12-04T14:00:00Z', ahora)).toBe(ahora);
    expect(horaTilde('basura', ahora)).toBe(ahora);
    expect(horaTilde(undefined, ahora)).toBe(ahora);
  });

  it('tildesDe atribuye las tareas viejas sin registro a quien creó la rutina', () => {
    const r = rutina({
      water_ok: true,
      paddock: true,
      task_log: {
        paddock: { by: 'j1', by_name: 'Ana', at: '2026-12-03T12:00:00.000Z' },
      },
      filler: { name: 'Pedro' } as User,
    });
    const t = tildesDe(r);
    expect(t).toEqual([
      {
        task: 'water_ok',
        tilde: { by: 'u0', by_name: 'Pedro', at: '2026-12-03T10:00:00.000Z' },
      },
      {
        task: 'paddock',
        tilde: { by: 'j1', by_name: 'Ana', at: '2026-12-03T12:00:00.000Z' },
      },
    ]);
  });
});

describe('calcularSupervision', () => {
  const horses = [
    { id: 'h1', name: 'Malbec', image_url: null },
    { id: 'h2', name: 'Tordillo', image_url: 'x.jpg' },
  ];

  it('avance por categoría, por caballo y por persona', () => {
    const r1 = rutina({
      horse_id: 'h1',
      morning_feed: true,
      water_ok: true,
      box_cleaned: true,
      trained: true,
      task_log: {
        morning_feed: {
          by: 'p1',
          by_name: 'Juan',
          at: '2026-12-03T10:00:00.000Z',
        },
        water_ok: { by: 'p1', by_name: 'Juan', at: '2026-12-03T10:05:00.000Z' },
        box_cleaned: {
          by: 'p1',
          by_name: 'Juan',
          at: '2026-12-03T11:00:00.000Z',
        },
        trained: { by: 'j1', by_name: 'Ana', at: '2026-12-03T13:00:00.000Z' },
      },
    });
    const s = calcularSupervision('2026-12-03', horses, [r1]);

    // 8 tareas por caballo: "Comida noche" ya no cuenta.
    expect(s.total).toEqual({ hechas: 4, total: 16, pct: 25 });
    expect(s.categorias).toEqual([
      { key: 'comida', label: 'Comida', hechas: 2, total: 6, pct: 33 },
      { key: 'cuidados', label: 'Cuidados', hechas: 1, total: 6, pct: 17 },
      { key: 'trabajo', label: 'Trabajo', hechas: 1, total: 4, pct: 25 },
    ]);
    // El más atrasado primero.
    expect(s.caballos.map((c) => c.horse_id)).toEqual(['h2', 'h1']);
    const malbec = s.caballos[1];
    expect(malbec.avance).toEqual({ hechas: 4, total: 8, pct: 50 });
    expect(malbec.por_categoria.comida).toEqual({
      hechas: 2,
      total: 3,
      pct: 67,
    });
    expect(malbec.ultima).toBe('2026-12-03T13:00:00.000Z');
    expect(s.caballos[0].ultima).toBeNull();

    expect(s.personas).toEqual([
      {
        user_id: 'p1',
        name: 'Juan',
        role: null,
        tildes: 3,
        por_categoria: { comida: 2, cuidados: 1, trabajo: 0 },
        caballos: 1,
        ultima: '2026-12-03T11:00:00.000Z',
      },
      {
        user_id: 'j1',
        name: 'Ana',
        role: null,
        tildes: 1,
        por_categoria: { comida: 0, cuidados: 0, trabajo: 1 },
        caballos: 1,
        ultima: '2026-12-03T13:00:00.000Z',
      },
    ]);
  });

  it('una "Comida noche" cargada antes del cambio queda en la base pero no suma', () => {
    const vieja = rutina({ horse_id: 'h1', morning_feed: true, evening_feed: true });
    const s = calcularSupervision('2026-12-03', [horses[0]], [vieja]);
    expect(vieja.evening_feed).toBe(true);
    expect(s.total).toEqual({ hechas: 1, total: 8, pct: 13 });
    expect(tildesDe(vieja).map((t) => t.task)).toEqual(['morning_feed']);
  });

  it('sin caballos: todo en cero, sin dividir por cero', () => {
    const s = calcularSupervision('2026-12-03', [], []);
    expect(s.total).toEqual({ hechas: 0, total: 0, pct: 0 });
    expect(s.caballos).toEqual([]);
    expect(s.personas).toEqual([]);
  });
});
