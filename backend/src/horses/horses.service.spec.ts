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
  const horseRepository = {
    findOne: jest.fn(() => Promise.resolve({ ...caballo })),
    remove: jest.fn(() => Promise.resolve()),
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
  );
  return { svc, horseRepository, horseUserRepository };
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

  it('el dueño sí puede borrarlo', async () => {
    const { svc, horseRepository } = servicio();
    await svc.remove('h1', { id: 'dueno', role: 'propietario' } as User);
    expect(horseRepository.remove).toHaveBeenCalled();
  });

  it('la caballeriza no puede mudar el caballo a otro establecimiento', async () => {
    const { svc } = servicio();
    await expect(
      svc.update('h1', { establishment_id: 'otro-haras' }, haras),
    ).rejects.toBeInstanceOf(ForbiddenException);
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
