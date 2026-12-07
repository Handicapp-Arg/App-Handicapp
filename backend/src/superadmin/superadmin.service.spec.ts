import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SuperAdminService } from './superadmin.service';
import { User } from '../auth/user.entity';
import { RefreshToken } from '../auth/refresh-token.entity';
import type { AuditoriaService } from '../auditoria/auditoria.service';

const admin = { id: 'admin-1', role: 'admin', name: 'Admin' } as User;

function armar(target: Partial<User> | null) {
  const manager = {
    update: jest.fn(async () => undefined),
    delete: jest.fn(async () => undefined),
  };
  const userRepo = {
    findOne: jest.fn(async () => (target ? { ...target } : null)),
    manager: { transaction: jest.fn(async (fn: (m: typeof manager) => Promise<unknown>) => fn(manager)) },
  };
  const orgRepo = { find: jest.fn(async () => []) };
  const memberRepo = { find: jest.fn(async () => []) };
  const auditoria = { registrar: jest.fn(async () => undefined) };
  const svc = new SuperAdminService(
    orgRepo as never,
    memberRepo as never,
    userRepo as never,
    {} as never,
    {} as never,
    auditoria as unknown as AuditoriaService,
    {} as never,
  );
  return { svc, manager, userRepo, auditoria };
}

const juan = { id: 'u-1', name: 'Juan', email: 'juan@mail.com', role: 'propietario', vet_license_status: 'none' };

describe('SuperAdminService.setUserRole', () => {
  it('solo el admin de la plataforma cambia roles', async () => {
    const { svc, manager, auditoria } = armar(juan);
    for (const role of ['propietario', 'establecimiento', 'veterinario', 'encargado', 'jinete', 'peon']) {
      await expect(svc.setUserRole({ id: 'x', role } as User, juan.id, 'encargado')).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(manager.update).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
  });

  it('rechaza un rol que no existe', async () => {
    const { svc, manager } = armar(juan);
    await expect(svc.setUserRole(admin, juan.id, 'superusuario')).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('el admin no se cambia el rol a sí mismo (no se queda afuera)', async () => {
    const { svc, manager } = armar({ ...admin, email: 'a@a.com' });
    await expect(svc.setUserRole(admin, admin.id, 'propietario')).rejects.toBeInstanceOf(BadRequestException);
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('una cuenta eliminada no existe', async () => {
    const { svc } = armar({ ...juan, email: 'eliminada-u-1@handicapp.invalid' });
    await expect(svc.setUserRole(admin, juan.id, 'encargado')).rejects.toBeInstanceOf(NotFoundException);
    const { svc: svc2 } = armar(null);
    await expect(svc2.setUserRole(admin, juan.id, 'encargado')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cambia el rol, cierra sus sesiones y lo deja en la auditoría en la misma transacción', async () => {
    const { svc, manager, auditoria, userRepo } = armar(juan);
    const res = await svc.setUserRole(admin, juan.id, 'encargado');

    expect(userRepo.manager.transaction).toHaveBeenCalledTimes(1);
    expect(manager.update).toHaveBeenCalledWith(User, juan.id, expect.objectContaining({ role: 'encargado', tokens_valid_after: expect.any(Date) }));
    expect(manager.delete).toHaveBeenCalledWith(RefreshToken, { user_id: juan.id });
    expect(auditoria.registrar).toHaveBeenCalledWith(
      admin,
      expect.objectContaining({
        entidad: 'usuario',
        accion: 'rol',
        entidadId: juan.id,
        cambios: { role: { antes: 'propietario', despues: 'encargado' } },
      }),
      manager,
    );
    expect(res).toMatchObject({ id: juan.id, role: 'encargado', organizaciones: [] });
  });

  it('mismo rol: no escribe ni audita', async () => {
    const { svc, manager, auditoria } = armar(juan);
    const res = await svc.setUserRole(admin, juan.id, 'propietario');
    expect(manager.update).not.toHaveBeenCalled();
    expect(auditoria.registrar).not.toHaveBeenCalled();
    expect(res.role).toBe('propietario');
  });
});

describe('SuperAdminService.listUsers', () => {
  it('solo el admin lista usuarios', async () => {
    const { svc } = armar(juan);
    await expect(svc.listUsers({ id: 'x', role: 'establecimiento' } as User, {})).rejects.toBeInstanceOf(ForbiddenException);
  });
});
