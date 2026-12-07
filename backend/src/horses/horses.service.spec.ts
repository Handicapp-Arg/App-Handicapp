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
