import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { HorsesService } from './horses.service';
import type { User } from '../auth/user.entity';

const caballo = {
  id: 'h1',
  owner_id: 'dueno',
  establishment_id: 'haras',
  organization_id: 'org1',
  image_public_id: null,
};

function servicio() {
  const auditoria = { registrar: jest.fn(() => Promise.resolve()) };
  const horseRepository = {
    findOne: jest.fn(() => Promise.resolve({ ...caballo })),
    remove: jest.fn(() => Promise.resolve()),
    softRemove: jest.fn(() => Promise.resolve()),
    save: jest.fn((h: unknown) => Promise.resolve(h)),
    query: jest.fn<Promise<unknown[]>, [string]>(() => Promise.resolve([])),
    manager: { query: jest.fn(() => Promise.resolve([{ status: 'active' }])) },
  };
  const horseUserRepository = {
    findOne: jest.fn(() => Promise.resolve(null)),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
    create: jest.fn((x: unknown) => x),
  };
  const svc = new HorsesService(
    horseRepository as never,
    horseUserRepository as never,
    {} as never,
    {} as never,
    {} as never,
    { save: jest.fn(), create: jest.fn((x: unknown) => x) } as never,
    { delete: jest.fn() } as never,
    {} as never,
    auditoria as never,
  );
  return { svc, horseRepository, horseUserRepository, auditoria };
}

const haras = { id: 'haras', role: 'establecimiento' } as User;

describe('HorsesService: acciones reservadas al dueño', () => {
  it('la caballeriza donde está alojado no puede borrar el caballo de un cliente', async () => {
    const { svc, horseRepository } = servicio();
    await expect(svc.remove('h1', haras)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(horseRepository.remove).not.toHaveBeenCalled();
  });

  it('el dueño sí puede darlo de baja: es lógica y queda en la auditoría', async () => {
    const { svc, horseRepository, auditoria } = servicio();
    await svc.remove('h1', { id: 'dueno', role: 'propietario' } as User);
    // La libreta se conserva 10 años: nunca un borrado duro.
    expect(horseRepository.softRemove).toHaveBeenCalled();
    expect(horseRepository.remove).not.toHaveBeenCalled();
    expect(auditoria.registrar).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'dueno' }),
      expect.objectContaining({ entidad: 'caballo', accion: 'baja', horseId: 'h1' }),
    );
  });

  it('un cambio de microchip o RENSPA queda en la auditoría con valor anterior y nuevo', async () => {
    const { svc, horseRepository, auditoria } = servicio();
    horseRepository.findOne.mockResolvedValue({
      ...caballo,
      microchip: '032001234567890',
      renspa: null,
    } as never);
    const dueno = { id: 'dueno', role: 'propietario' } as User;
    await svc.update('h1', { microchip: '032001234567891', renspa: '06.882.0.00395/00' }, dueno);
    expect(auditoria.registrar).toHaveBeenCalledWith(dueno, expect.objectContaining({
      entidad: 'caballo',
      accion: 'identificacion',
      cambios: {
        microchip: { antes: '032001234567890', despues: '032001234567891' },
        renspa: { antes: null, despues: '06.882.0.00395/00' },
      },
    }));
  });

  it('guardar sin cambios de identificación no ensucia la auditoría', async () => {
    const { svc, auditoria } = servicio();
    await svc.update('h1', { height_cm: 160 }, { id: 'dueno', role: 'propietario' } as User);
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });


  it('la caballeriza no puede mudar el caballo a otro establecimiento', async () => {
    const { svc } = servicio();
    await expect(
      svc.update('h1', { establishment_id: 'otro-haras' }, haras),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('HorsesService.update · radicación', () => {
  const dueno = { id: 'dueno', role: 'propietario' } as User;

  function conOrg(orgDelNuevo: string | null) {
    const ctx = servicio();
    (ctx.horseUserRepository as unknown as { find: jest.Mock }).find = jest.fn(() => Promise.resolve([]));
    ctx.horseRepository.query.mockImplementation((sql: string) =>
      Promise.resolve(sql.includes('FROM organizations WHERE owner_id') && orgDelNuevo ? [{ id: orgDelNuevo }] : []),
    );
    return ctx;
  }

  it('mudar de establecimiento cambia la caballeriza (y el RENSPA efectivo) y lo audita', async () => {
    const { svc, horseRepository, auditoria } = conOrg('org2');
    const saved = await svc.update('h1', { establishment_id: 'haras-2' }, dueno);

    expect(saved.organization_id).toBe('org2');
    expect(horseRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ establishment_id: 'haras-2', organization_id: 'org2' }),
    );
    expect(auditoria.registrar).toHaveBeenCalledWith(dueno, expect.objectContaining({
      entidad: 'caballo',
      accion: 'radicacion',
      organizationId: 'org2',
      cambios: {
        establishment_id: { antes: 'haras', despues: 'haras-2' },
        organization_id: { antes: 'org1', despues: 'org2' },
      },
    }));
  });

  it('un establecimiento sin caballeriza deja al caballo sin organización (no la del anterior)', async () => {
    const { svc } = conOrg(null);
    const saved = await svc.update('h1', { establishment_id: 'haras-sin-org' }, dueno);
    expect(saved.organization_id).toBeNull();
  });

  it('sacarlo del establecimiento lo saca de la caballeriza', async () => {
    const { svc, auditoria } = conOrg('org-que-no-aplica');
    const saved = await svc.update('h1', { establishment_id: null }, dueno);
    expect(saved.organization_id).toBeNull();
    expect(auditoria.registrar).toHaveBeenCalledWith(dueno, expect.objectContaining({
      accion: 'radicacion',
      cambios: {
        establishment_id: { antes: 'haras', despues: null },
        organization_id: { antes: 'org1', despues: null },
      },
    }));
  });

  it('mandar el mismo establecimiento no toca la organización', async () => {
    const { svc, horseRepository } = conOrg('org2');
    const saved = await svc.update('h1', { establishment_id: 'haras', height_cm: 150 }, dueno);
    expect(saved.organization_id).toBe('org1');
    expect(horseRepository.query).not.toHaveBeenCalledWith(expect.stringContaining('FROM organizations'), expect.anything());
  });
});

describe('HorsesService.assignMember', () => {
  it('no deja asignar a alguien como copropietario por la puerta de "equipo"', async () => {
    const { svc } = servicio();
    await expect(
      svc.assignMember('h1', { user_id: 'x', role: 'owner' }, {
        id: 'dueno',
        role: 'propietario',
      } as User),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el encargado solo asigna gente de la caballeriza', async () => {
    const { svc, horseRepository } = servicio();
    // assertCanManageAssignees: es encargado de la org; la persona NO es miembro.
    horseRepository.query.mockImplementation((sql: string) =>
      Promise.resolve(
        sql.includes('SELECT role_in_org')
          ? [{ role_in_org: 'encargado' }]
          : [],
      ),
    );
    await expect(
      svc.assignMember('h1', { user_id: 'extrano' }, {
        id: 'enc',
        role: 'encargado',
      } as User),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('HorsesService.syncHorseUsers (alta)', () => {
  it('un establecimiento dueño de su propio caballo queda con UNA fila (owner), sin la de acceso', async () => {
    const { svc, horseUserRepository } = servicio();
    (horseUserRepository as unknown as { find: jest.Mock }).find = jest.fn(() => Promise.resolve([]));
    (horseUserRepository as unknown as { remove: jest.Mock }).remove = jest.fn();
    await (svc as unknown as { syncHorseUsers: (h: unknown) => Promise<void> }).syncHorseUsers({
      id: 'h9', owner_id: 'haras', establishment_id: 'haras',
    });
    const filas = horseUserRepository.save.mock.calls.map((c) => c[0] as { user_id: string; role: string });
    expect(filas).toEqual([expect.objectContaining({ user_id: 'haras', role: 'owner' })]);
  });
});

describe('HorsesService: finanzas', () => {
  it('veterinario, encargado, jinete y peón no ven el resumen financiero ni exportan gastos', async () => {
    for (const role of ['veterinario', 'encargado', 'jinete', 'peon']) {
      const { svc, horseRepository } = servicio();
      const u = { id: 'x', role } as User;
      await expect(svc.getFinancialSummary('h1', u)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(svc.exportExpenses('h1', u)).rejects.toBeInstanceOf(ForbiddenException);
      // Se corta por rol, antes de tocar la base.
      expect(horseRepository.findOne).not.toHaveBeenCalled();
    }
  });

  it('propietario, establecimiento y admin sí', async () => {
    for (const u of [{ id: 'dueno', role: 'propietario' }, haras, { id: 'a', role: 'admin' }] as User[]) {
      const { svc } = servicio();
      await expect(svc.getFinancialSummary('h1', u)).resolves.toMatchObject({ total: 0, currency: 'ARS' });
    }
  });
});

describe('HorsesService.findOne · permisos y datos del dueño', () => {
  // La ficha con un veterinario asignado y dos eventos (uno es un gasto).
  function ficha(extra: Record<string, unknown> = {}) {
    const s = servicio();
    s.horseRepository.findOne.mockImplementation(() =>
      Promise.resolve({
        ...caballo,
        owner: { id: 'dueno', name: 'María', phone: '1155', email: 'm@x.com' },
        horseUsers: [{ role: 'vet', user_id: 'vet' }],
        events: [{ type: 'gasto', amount: 10 }, { type: 'nota', amount: 5 }],
        ...extra,
      } as never),
    );
    s.horseRepository.manager.query.mockImplementation(((sql: string) => {
      if (sql.includes('FROM bills')) {
        return Promise.resolve([{ currency: 'ARS', facturado: '300.00', pagado: '100.00', observado: '0' }]);
      }
      if (sql.includes('SELECT owner_id FROM organizations')) return Promise.resolve([{ owner_id: 'haras' }]);
      return Promise.resolve([{ status: 'active', rol_caballo: 'vet', rol_org: 'encargado' }]);
    }) as never);
    return s;
  }

  it('propietario con veterinario asignado y caballo en un establecimiento: solo lee médico y rutina', async () => {
    const h = await ficha().svc.findOne('h1', { id: 'dueno', role: 'propietario' } as User);
    expect(h).toMatchObject({
      tiene_veterinario: true,
      puede_cargar_medico: false,
      puede_ver_finanzas: true,
      puede_tildar_rutina: false,
      tareas_rutina: [],
    });
    // Sus propios datos no se le repiten como "contacto del dueño".
    expect(h.owner_contact).toBeUndefined();
    expect(h.owner_balance).toBeUndefined();
  });

  it('propietario sin veterinario y con el caballo por su cuenta: carga y tilda', async () => {
    const h = await ficha({ horseUsers: [], establishment_id: null, organization_id: null })
      .svc.findOne('h1', { id: 'dueno', role: 'propietario' } as User);
    expect(h).toMatchObject({ tiene_veterinario: false, puede_cargar_medico: true, puede_tildar_rutina: true });
    expect(h.tareas_rutina).toContain('trained');
    expect(h.tareas_rutina).not.toContain('evening_feed');
  });

  it('el establecimiento recibe contacto y saldo del dueño', async () => {
    const h = await ficha().svc.findOne('h1', haras);
    expect(h.owner_contact).toEqual({ id: 'dueno', name: 'María', phone: '1155', email: 'm@x.com' });
    expect(h.owner_balance).toEqual({
      al_dia: false,
      saldos: [{ currency: 'ARS', facturado: 300, pagado: 100, observado: 0, debe: 200 }],
    });
    expect(h).toMatchObject({ puede_cargar_medico: true, puede_ver_finanzas: true, puede_tildar_rutina: true });
  });

  it('el encargado no ve gastos, montos, contacto ni saldo, y no carga médico', async () => {
    const h = await ficha().svc.findOne('h1', { id: 'enc', role: 'encargado' } as User);
    expect(h.events).toEqual([{ type: 'nota', amount: null, currency: null }]);
    expect(h).toMatchObject({ puede_ver_finanzas: false, puede_cargar_medico: false, puede_tildar_rutina: true });
    expect(h.owner_contact).toBeUndefined();
    expect(h.owner_balance).toBeUndefined();
  });

  it('el jinete solo tilda Entrenamiento', async () => {
    const h = await ficha().svc.findOne('h1', { id: 'j', role: 'jinete' } as User);
    expect(h.tareas_rutina).toEqual(['trained']);
    expect(h.puede_cargar_medico).toBe(false);
  });
});

describe('HorsesService · número interno', () => {
  it('no se repite dentro de la caballeriza', async () => {
    const { svc, horseRepository } = servicio();
    horseRepository.query.mockImplementation((sql: string) =>
      Promise.resolve(sql.includes('lower(internal_number)') ? [{ x: 1 }] : []),
    );
    await expect(
      svc.update('h1', { internal_number: '214' }, { id: 'dueno', role: 'propietario' } as User),
    ).rejects.toThrow('ese número');
    expect(horseRepository.save).not.toHaveBeenCalled();
  });

  it('se guarda junto con campo y lote', async () => {
    const { svc, horseRepository } = servicio();
    const h = await svc.update(
      'h1',
      { internal_number: 'A-12', field_name: 'La Loma', lot_name: 'Lote 3' },
      { id: 'dueno', role: 'propietario' } as User,
    );
    expect(h).toMatchObject({ internal_number: 'A-12', field_name: 'La Loma', lot_name: 'Lote 3' });
    expect(horseRepository.save).toHaveBeenCalled();
  });
});
