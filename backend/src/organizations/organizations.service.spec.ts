// expo-server-sdk es ESM y jest no lo transforma: el push no se usa en estas pruebas.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OrganizationsService } from './organizations.service';
import type { User } from '../auth/user.entity';

type Fila = Record<string, unknown>;

function servicio(
  miembros: Fila[],
  orgs: Fila[] = [],
  invitaciones: Fila[] = [],
) {
  const buscar = (filas: Fila[]) => (opts: { where: Fila }) =>
    Promise.resolve(
      filas.find((f) =>
        Object.entries(opts.where).every(([k, v]) => f[k] === v),
      ) ?? null,
    );
  const memberRepo = {
    findOne: jest.fn(buscar(miembros)),
    save: jest.fn((m: Fila) => Promise.resolve(m)),
  };
  const orgRepo = { findOne: jest.fn(buscar(orgs)) };
  const inviteRepo = {
    find: jest.fn(() => Promise.resolve(invitaciones.map((i) => ({ ...i })))),
  };
  const svc = new OrganizationsService(
    orgRepo as never,
    memberRepo as never,
    inviteRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { registrar: jest.fn() } as never,
  );
  return { svc, memberRepo };

}

const atacante = { id: 'u-atacante', role: 'establecimiento' } as User;

describe('OrganizationsService.changeMemberRole', () => {
  const miembros = [
    // admin de SU caballeriza A
    {
      id: 'm-a',
      organization_id: 'org-A',
      user_id: 'u-atacante',
      role_in_org: 'admin',
    },
    // y jinete en la caballeriza B, ajena
    {
      id: 'm-b',
      organization_id: 'org-B',
      user_id: 'u-atacante',
      role_in_org: 'jinete',
    },
    {
      id: 'm-dueno',
      organization_id: 'org-A',
      user_id: 'u-dueno',
      role_in_org: 'admin',
    },
  ];

  it('no deja cambiar el rol de una membresía de otra organización', async () => {
    const { svc, memberRepo } = servicio(miembros, [
      { id: 'org-A', owner_id: 'u-dueno' },
    ]);
    await expect(
      svc.changeMemberRole('org-A', 'm-b', 'admin', atacante),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(memberRepo.save).not.toHaveBeenCalled();
  });

  it('no deja degradar al dueño de la organización', async () => {
    const { svc } = servicio(miembros, [{ id: 'org-A', owner_id: 'u-dueno' }]);
    await expect(
      svc.changeMemberRole('org-A', 'm-dueno', 'peon', atacante),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('OrganizationsService.listInvitations', () => {
  const inv = [
    { id: 'i1', email: 'x@y.com', token: 'secreto', organization_id: 'org-A' },
  ];

  it('un miembro que no es admin no recibe el token de la invitación', async () => {
    const { svc } = servicio(
      [
        {
          id: 'm',
          organization_id: 'org-A',
          user_id: 'j',
          role_in_org: 'jinete',
        },
      ],
      [],
      inv,
    );
    const out = await svc.listInvitations('org-A', {
      id: 'j',
      role: 'jinete',
    } as User);
    expect(out[0].token).toBeUndefined();
  });

  it('el admin sí', async () => {
    const { svc } = servicio(
      [
        {
          id: 'm',
          organization_id: 'org-A',
          user_id: 'a',
          role_in_org: 'admin',
        },
      ],
      [],
      inv,
    );
    const out = await svc.listInvitations('org-A', {
      id: 'a',
      role: 'establecimiento',
    } as User);
    expect(out[0].token).toBe('secreto');
  });
});
