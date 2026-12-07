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
      query: jest.fn(() =>
        Promise.resolve([{ rol_caballo: rolCaballo, rol_org: null }]),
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

  it('el dueño del caballo puede anular lo que cargó el veterinario', async () => {
    const { svc } = servicio();
    await expect(
      svc.anular('h1', 'r1', 'Duplicado', u('dueno', 'propietario')),
    ).resolves.toBeDefined();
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
