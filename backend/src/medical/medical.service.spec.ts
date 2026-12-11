import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  MedicalService,
  puedeModificarRegistro,
  MOTIVO_SIN_DETALLE,
} from './medical.service';
import { MedicalRecord } from './medical-record.entity';
import { AuditEvent } from '../auditoria/audit-event.entity';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { User } from '../auth/user.entity';

const caballo = {
  id: 'h1',
  owner_id: 'dueno',
  establishment_id: null,
  organization_id: null,
};
const registro = () => ({
  id: 'r1',
  horse_id: 'h1',
  type: 'vacuna',
  name: 'Influenza',
  date: '2026-11-01',
  next_due: '2027-01-30',
  brand: null,
  batch: null,
  notes: null,
  recorded_by: 'vet',
  voided_at: null,
  voided_by: null,
  void_reason: null,
});

function servicio(
  rec: Record<string, unknown> | null = registro(),
  rolCaballo: string | null = 'vet',
  // ¿El caballo tiene un veterinario asignado? (regla del propietario)
  conVeterinario = false,
) {
  const guardados: { entidad: unknown; valor: Record<string, unknown> }[] = [];
  const manager = {
    save: jest.fn((entidad: unknown, valor: Record<string, unknown>) => {
      guardados.push({ entidad, valor });
      return Promise.resolve({ id: valor.id ?? 'nuevo', ...valor });
    }),
    // La auditoría solo inserta (nunca `save`), dentro de la misma transacción.
    insert: jest.fn((entidad: unknown, filas: Record<string, unknown>[]) => {
      for (const valor of filas) guardados.push({ entidad, valor });
      return Promise.resolve();
    }),
  };
  const recordRepository = {
    findOne: jest.fn(() => Promise.resolve(rec)),
    find: jest.fn(() => Promise.resolve([])),
    create: jest.fn((x: unknown) => x),
    manager: {
      transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)),
    },
  };
  // Fuera de una transacción, la auditoría no debería escribirse en estos casos.
  const auditoria = new AuditoriaService({
    manager: { insert: jest.fn(() => Promise.reject(new Error('fuera de la transacción'))) },
  } as never);
  const horseRepository = {
    findOne: jest.fn(() => Promise.resolve({ ...caballo })),
    // assertAccesoCaballo: fila en horse_users (veterinario asignado, jinete, etc.).
    manager: {
      query: jest.fn((sql: string) =>
        sql.includes("role = 'vet'")
          ? Promise.resolve(conVeterinario ? [{ '?column?': 1 }] : [])
          : Promise.resolve([{ rol_caballo: rolCaballo, rol_org: null }]),
      ),
    },
  };
  const svc = new MedicalService(
    recordRepository as never,
    auditoria,
    horseRepository as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const auditorias = () =>
    guardados
      .filter((g) => g.entidad === AuditEvent)
      .map((g) => g.valor);
  const registros = () =>
    guardados.filter((g) => g.entidad === MedicalRecord).map((g) => g.valor);
  return { svc, recordRepository, auditorias, registros };
}

const u = (id: string, role: string) =>
  ({ id, role, name: `Usuario ${id}` }) as User;

describe('puedeModificarRegistro', () => {
  const horse = { owner_id: 'dueno' };
  const rec = { recorded_by: 'vet' };

  it('el propietario con veterinario asignado no modifica nada, ni lo suyo', () => {
    const dueno = u('dueno', 'propietario');
    expect(puedeModificarRegistro(dueno, horse, rec, true)).toBe(false);
    expect(puedeModificarRegistro(dueno, horse, { recorded_by: 'dueno' }, true)).toBe(false);
    // Sin veterinario, como siempre.
    expect(puedeModificarRegistro(dueno, horse, rec, false)).toBe(true);
    // Al veterinario, al establecimiento y al admin no les cambia nada.
    expect(puedeModificarRegistro(u('vet', 'veterinario'), horse, rec, true)).toBe(true);
    expect(puedeModificarRegistro(u('est', 'establecimiento'), horse, { recorded_by: 'est' }, true)).toBe(true);
    expect(puedeModificarRegistro(u('x', 'admin'), horse, rec, true)).toBe(true);
  });

  it('el establecimiento corrige solo lo que cargó, aunque el caballo sea suyo', () => {
    const est = u('dueno', 'establecimiento');
    expect(puedeModificarRegistro(est, horse, rec)).toBe(false);
    expect(puedeModificarRegistro(est, horse, { recorded_by: 'dueno' })).toBe(true);
  });

  it('el encargado nunca, aunque lo haya cargado él', () => {
    expect(puedeModificarRegistro(u('enc', 'encargado'), horse, { recorded_by: 'enc' })).toBe(false);
  });

  it('quien lo cargó, el dueño y el admin pueden', () => {
    expect(puedeModificarRegistro(u('vet', 'veterinario'), horse, rec)).toBe(
      true,
    );
    expect(puedeModificarRegistro(u('dueno', 'propietario'), horse, rec)).toBe(
      true,
    );
    expect(puedeModificarRegistro(u('x', 'admin'), horse, rec)).toBe(true);
  });

  it('otro veterinario o la caballeriza, no', () => {
    expect(puedeModificarRegistro(u('otro', 'veterinario'), horse, rec)).toBe(
      false,
    );
    expect(
      puedeModificarRegistro(u('haras', 'establecimiento'), horse, rec),
    ).toBe(false);
    expect(puedeModificarRegistro(u('enc', 'encargado'), horse, rec)).toBe(
      false,
    );
  });

  it('jinete y peón nunca, aunque lo hayan cargado ellos', () => {
    expect(
      puedeModificarRegistro(u('j', 'jinete'), horse, { recorded_by: 'j' }),
    ).toBe(false);
    expect(
      puedeModificarRegistro(u('p', 'peon'), horse, { recorded_by: 'p' }),
    ).toBe(false);
  });
});

describe('MedicalService: anulación', () => {
  it('anula sin borrar: guarda motivo, quién y cuándo, y deja auditoría', async () => {
    const { svc, registros, auditorias } = servicio();
    const r = await svc.anular(
      'h1',
      'r1',
      'Cargada en el caballo equivocado',
      u('vet', 'veterinario'),
    );

    expect(r.voided_at).toBeInstanceOf(Date);
    expect(r.voided_by).toBe('vet');
    expect(r.void_reason).toBe('Cargada en el caballo equivocado');
    expect(registros()).toHaveLength(1);
    expect(auditorias()).toEqual([
      expect.objectContaining({
        entity_type: 'registro_sanitario',
        entity_id: 'r1',
        horse_id: 'h1',
        action: 'anulacion',
        actor_id: 'vet',
        actor_role: 'veterinario',
        detail: 'Cargada en el caballo equivocado',
        changes: expect.objectContaining({
          void_reason: {
            antes: null,
            despues: 'Cargada en el caballo equivocado',
          },
        }),
      }),
    ]);
  });

  it('el dueño de un caballo SIN veterinario asignado puede anular un registro', async () => {
    const { svc } = servicio();
    await expect(
      svc.anular('h1', 'r1', 'Duplicado', u('dueno', 'propietario')),
    ).resolves.toBeDefined();
  });

  it('el dueño de un caballo CON veterinario asignado no anula ni edita', async () => {
    const { svc, registros } = servicio(registro(), 'vet', true);
    await expect(
      svc.anular('h1', 'r1', 'Duplicado', u('dueno', 'propietario')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      svc.update('h1', 'r1', { notes: 'x' }, u('dueno', 'propietario')),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(registros()).toHaveLength(0);
  });

  it('jinete y peón no pueden anular', async () => {
    for (const rol of ['jinete', 'peon']) {
      const { svc, registros } = servicio(registro(), 'rider');
      await expect(
        svc.anular('h1', 'r1', 'Error', u('x', rol)),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(registros()).toHaveLength(0);
    }
  });

  it('otro usuario con acceso al caballo que no lo cargó no puede anular', async () => {
    const { svc } = servicio(registro(), 'vet');
    await expect(
      svc.anular('h1', 'r1', 'Error', u('otro-vet', 'veterinario')),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('no se anula dos veces', async () => {
    const { svc } = servicio({ ...registro(), voided_at: new Date() });
    await expect(
      svc.anular('h1', 'r1', 'Error', u('vet', 'veterinario')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el DELETE de las apps viejas anula con un motivo genérico, no borra', async () => {
    const { svc, registros } = servicio();
    await svc.remove('h1', 'r1', u('vet', 'veterinario'));
    expect(registros()[0]).toMatchObject({
      void_reason: MOTIVO_SIN_DETALLE,
      voided_by: 'vet',
    });
  });
});

describe('MedicalService: auditoría de alta y edición', () => {
  it('el alta guarda quién y los valores cargados', async () => {
    const { svc, auditorias } = servicio();
    await svc.create(
      'h1',
      { type: 'vacuna' as never, name: 'Influenza', date: '2026-11-01' },
      u('vet', 'veterinario'),
    );
    const [a] = auditorias();
    expect(a).toMatchObject({
      action: 'alta',
      actor_id: 'vet',
      actor_name: 'Usuario vet',
      // Sin solicitud HTTP en curso: lo hizo "el sistema" (en producción, ios/web).
      platform: 'sistema',
    });

    expect(a.changes).toMatchObject({
      name: { antes: null, despues: 'Influenza' },
      // Vencimiento calculado solo (Influenza, 90 días).
      next_due: { antes: null, despues: '2027-01-30' },
    });
  });

  it('la edición guarda solo lo que cambió, con valor anterior y nuevo', async () => {
    const { svc, auditorias } = servicio();
    await svc.update(
      'h1',
      'r1',
      { name: 'Influenza equina', next_due: '2027-01-30' },
      u('vet', 'veterinario'),
    );
    expect(auditorias()).toEqual([
      expect.objectContaining({
        action: 'edicion',
        changes: { name: { antes: 'Influenza', despues: 'Influenza equina' } },
      }),
    ]);
  });

  it('sin cambios no guarda nada', async () => {
    const { svc, auditorias, registros } = servicio();
    await svc.update(
      'h1',
      'r1',
      { name: 'Influenza' },
      u('vet', 'veterinario'),
    );
    expect(auditorias()).toHaveLength(0);
    expect(registros()).toHaveLength(0);
  });

  it('corregir la fecha recalcula el vencimiento automático', async () => {
    const { svc, auditorias } = servicio();
    await svc.update('h1', 'r1', { date: '2026-11-10' }, u('vet', 'veterinario'));
    expect(auditorias()[0].changes).toEqual({
      date: { antes: '2026-11-01', despues: '2026-11-10' },
      next_due: { antes: '2027-01-30', despues: '2027-02-08' },
    });
  });

  it('un vencimiento puesto a mano no se pisa al corregir la fecha', async () => {
    const { svc, auditorias } = servicio({ ...registro(), next_due: '2027-03-01' });
    await svc.update('h1', 'r1', { date: '2026-11-10' }, u('vet', 'veterinario'));
    expect(auditorias()[0].changes).toEqual({
      date: { antes: '2026-11-01', despues: '2026-11-10' },
    });
  });

  it('un registro anulado no se edita', async () => {
    const { svc } = servicio({ ...registro(), voided_at: new Date() });
    await expect(
      svc.update('h1', 'r1', { name: 'X' }, u('vet', 'veterinario')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('MedicalService: quién carga', () => {
  const dto = { type: 'vacuna', name: 'Influenza', date: '2026-11-01' } as never;

  it('veterinario, establecimiento y admin cargan', async () => {
    for (const rol of ['veterinario', 'establecimiento', 'admin']) {
      const { svc, registros } = servicio(registro(), 'vet', true);
      await svc.create('h1', dto, u('x', rol));
      expect(registros()).toHaveLength(1);
    }
  });

  it('encargado, jinete y peón solo leen: no cargan, ni a mano ni por foto', async () => {
    for (const rol of ['encargado', 'jinete', 'peon']) {
      const { svc, registros } = servicio(registro(), 'assignee');
      await expect(svc.create('h1', dto, u('x', rol))).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.assertPuedeCargarPorFoto('h1', u('x', rol))).rejects.toBeInstanceOf(ForbiddenException);
      expect(registros()).toHaveLength(0);
    }
  });

  it('el propietario carga si el caballo no tiene veterinario asignado', async () => {
    const { svc, registros } = servicio(registro(), null, false);
    await svc.create('h1', dto, u('dueno', 'propietario'));
    expect(registros()).toHaveLength(1);
    await expect(svc.assertPuedeCargarPorFoto('h1', u('dueno', 'propietario'))).resolves.toBeDefined();
  });

  it('el propietario NO carga si el caballo tiene veterinario asignado', async () => {
    const { svc, registros } = servicio(registro(), null, true);
    await expect(svc.create('h1', dto, u('dueno', 'propietario'))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.assertPuedeCargarPorFoto('h1', u('dueno', 'propietario'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(registros()).toHaveLength(0);
  });

  it('GET permisos: puede_cargar_medico, tiene_veterinario y los registros editables', async () => {
    const conVet = servicio(registro(), 'vet', true);
    conVet.recordRepository.find.mockResolvedValue([{ id: 'r1', recorded_by: 'vet' }] as never);
    await expect(conVet.svc.permisos('h1', u('dueno', 'propietario'))).resolves.toEqual({
      puede_cargar_medico: false, tiene_veterinario: true, editables: [],
    });
    await expect(conVet.svc.permisos('h1', u('vet', 'veterinario'))).resolves.toEqual({
      puede_cargar_medico: true, tiene_veterinario: true, editables: ['r1'],
    });

    const sinVet = servicio(registro(), null, false);
    sinVet.recordRepository.find.mockResolvedValue([{ id: 'r1', recorded_by: 'otro' }] as never);
    await expect(sinVet.svc.permisos('h1', u('dueno', 'propietario'))).resolves.toEqual({
      puede_cargar_medico: true, tiene_veterinario: false, editables: ['r1'],
    });
  });
});
