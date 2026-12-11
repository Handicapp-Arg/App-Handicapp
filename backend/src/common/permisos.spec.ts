// El SDK de Expo es ESM y jest no lo transforma: el push no se usa acá.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { readFileSync } from 'fs';
import { join } from 'path';
import { ForbiddenException, NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AREAS_PERMISOS,
  MATRIZ_PERMISOS,
  PERFILES_PERMISOS,
  ROLES_PLATAFORMA,
  permisosBaseDe,
  puedeFirmar,
  rolCargaGastos,
  rolCargaMedico,
  rolTildaRutina,
  rolVeFinanzas,
  rolVeReproduccion,
  type NivelPermiso,
  type PerfilMatriz,
} from './permisos';
import { PermissionGuard } from './guards/permission.guard';
import { PERMISSION_KEY } from './decorators/require-permission.decorator';
import { accedePorOrganizacion, puedeVerFinanzas } from './acceso-caballo';
import { puedeModificarRegistro } from '../medical/medical.service';
import { LibretaExportService } from '../medical/libreta-export.service';
import { assertRolVeReproduccion } from '../reproduccion/permisos';
import { BillingService } from '../billing/billing.service';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { User } from '../auth/user.entity';

/**
 * La pantalla de Permisos muestra `MATRIZ_PERMISOS`. Estos tests la cruzan con
 * lo que de verdad aplican los guards y los servicios: si alguien cambia una
 * regla y no la matriz (o al revés), falla acá.
 */

const ESCRIBE: NivelPermiso[] = ['total', 'gestiona', 'carga'];
const celda = (p: PerfilMatriz, area: keyof (typeof MATRIZ_PERMISOS)['admin']) => MATRIZ_PERMISOS[p.perfil][area];
const usuario = (rol: string, extra: Partial<User> = {}) => ({ id: `u-${rol}`, role: rol, ...extra }) as User;

describe('permisos (espejo de packages/shared/src/permisos.ts)', () => {
  it('es idéntico byte a byte al módulo compartido', () => {
    const backend = readFileSync(join(__dirname, 'permisos.ts'), 'utf8');
    const shared = readFileSync(join(__dirname, '../../../packages/shared/src/permisos.ts'), 'utf8');
    expect(backend).toBe(shared);
  });

  it('la matriz cubre todos los perfiles y todas las áreas', () => {
    for (const p of PERFILES_PERMISOS) {
      expect(ROLES_PLATAFORMA).toContain(p.rol);
      for (const { area } of AREAS_PERMISOS) {
        expect(MATRIZ_PERMISOS[p.perfil][area]?.detalle).toBeTruthy();
      }
    }
    // Cada rol de plataforma aparece en la pantalla.
    for (const rol of ROLES_PLATAFORMA) {
      expect(PERFILES_PERMISOS.some((p) => p.rol === rol)).toBe(true);
    }
  });
});

describe('matriz vs PermissionGuard (caballos)', () => {
  const guard = new PermissionGuard(new Reflector());
  const puede = (rol: string, resource: string, action: string) => {
    const handler = () => undefined;
    Reflect.defineMetadata(PERMISSION_KEY, { resource, action }, handler);
    const ctx = {
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => ({ user: { role: rol } }) }),
    } as unknown as ExecutionContext;
    try {
      return guard.canActivate(ctx);
    } catch (e) {
      if (e instanceof ForbiddenException) return false;
      throw e;
    }
  };

  it.each(PERFILES_PERMISOS)('$nombre', (p) => {
    const { nivel } = celda(p, 'caballos');
    const crea = puede(p.rol, 'horses', 'create');
    const borra = puede(p.rol, 'horses', 'delete');
    const edita = puede(p.rol, 'horses', 'update');
    expect(puede(p.rol, 'horses', 'read')).toBe(nivel !== 'no');
    expect(crea && borra).toBe(nivel === 'total' || nivel === 'gestiona');
    expect(edita).toBe(ESCRIBE.includes(nivel));
  });

  it('un rol que no existe no pasa', () => {
    expect(puede('inventado', 'horses', 'read')).toBe(false);
    expect(permisosBaseDe('inventado')).toEqual([]);
  });

  it('/auth/me sigue devolviendo el mismo formato', () => {
    expect(permisosBaseDe('veterinario')).toEqual(['horses:read', 'events:create', 'events:read']);
  });

  it('el encargado ve la caballeriza entera; jinete, peón y veterinario, solo lo asignado', () => {
    expect(accedePorOrganizacion('encargado', 'encargado')).toBe(true);
    for (const rol of ['jinete', 'peon', 'veterinario']) {
      expect(accedePorOrganizacion(rol, 'admin')).toBe(false);
    }
  });
});

describe('matriz vs libreta sanitaria', () => {
  it.each(PERFILES_PERMISOS)('$nombre', (p) => {
    const { nivel } = celda(p, 'libreta');
    const u = usuario(p.rol);
    const ajeno = { owner_id: 'otro' };
    const soloLee = ['encargado', 'jinete', 'peon'].includes(p.rol);
    // Cargar (en un caballo sin veterinario asignado) y corregir lo que cargó él mismo.
    expect(rolCargaMedico(p.rol, false)).toBe(ESCRIBE.includes(nivel));
    expect(puedeModificarRegistro(u, ajeno, { recorded_by: u.id })).toBe(!soloLee);
    // Un registro de otro en un caballo de otro: solo el admin.
    expect(puedeModificarRegistro(u, ajeno, { recorded_by: 'otro' })).toBe(nivel === 'total');
    expect(soloLee).toBe(nivel === 'lectura');
  });

  it('con veterinario asignado, el propietario queda en solo lectura; el resto, igual', () => {
    expect(rolCargaMedico('propietario', true)).toBe(false);
    const dueno = usuario('propietario');
    expect(puedeModificarRegistro(dueno, { owner_id: dueno.id }, { recorded_by: dueno.id }, true)).toBe(false);
    expect(puedeModificarRegistro(dueno, { owner_id: dueno.id }, { recorded_by: 'otro' }, false)).toBe(true);
    for (const rol of ['veterinario', 'establecimiento', 'admin']) {
      expect(rolCargaMedico(rol, true)).toBe(true);
    }
  });
});

describe('matriz vs rutina y gastos', () => {
  it('el propietario tilda la rutina solo si tiene el caballo por su cuenta', () => {
    expect(rolTildaRutina('propietario', false)).toBe(true);
    expect(rolTildaRutina('propietario', true)).toBe(false);
    for (const rol of ['peon', 'jinete', 'encargado', 'establecimiento', 'admin']) {
      expect(rolTildaRutina(rol, true)).toBe(true);
    }
    expect(rolTildaRutina('veterinario', false)).toBe(false);
  });

  it('los gastos los carga y los ve solo quien ve finanzas', () => {
    for (const rol of ROLES_PLATAFORMA) {
      const ve = ['propietario', 'establecimiento', 'admin'].includes(rol);
      expect(rolVeFinanzas(rol)).toBe(ve);
      expect(rolCargaGastos(rol)).toBe(ve);
    }
  });
});

describe('matriz vs firma', () => {
  it.each(PERFILES_PERMISOS)('$nombre', (p) => {
    const { nivel } = celda(p, 'firma');
    // La firma la da el rol + matrícula aprobada (certificado y reproducción usan `puedeFirmar`).
    expect(puedeFirmar({ role: p.rol, vet_license_status: 'approved' })).toBe(nivel !== 'no');
    expect(puedeFirmar({ role: p.rol, vet_license_status: 'pending' })).toBe(false);
  });
});

describe('matriz vs exportación', () => {
  const svc = new LibretaExportService(
    { findOne: async () => null } as never,
    {} as never,
    {} as never,
    {} as never,
  );

  it.each(PERFILES_PERMISOS)('$nombre', async (p) => {
    const { nivel } = celda(p, 'exportacion');
    const r = svc.deCaballo('h1', usuario(p.rol), 'json');
    if (ESCRIBE.includes(nivel)) {
      // Pasa el filtro de rol y recién ahí busca el caballo.
      await expect(r).rejects.toBeInstanceOf(NotFoundException);
    } else {
      await expect(r).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});

describe('matriz vs reproducción', () => {
  it.each(PERFILES_PERMISOS)('$nombre', (p) => {
    const { nivel } = celda(p, 'reproduccion');
    // "Haras" es el mismo rol (establecimiento) gestionando una caballeriza de cría.
    const gestionaHaras = p.perfil === 'haras';
    const ve = (() => {
      try {
        assertRolVeReproduccion(usuario(p.rol), gestionaHaras);
        return true;
      } catch {
        return false;
      }
    })();
    expect(ve).toBe(nivel !== 'no');
    expect(rolVeReproduccion(p.rol, gestionaHaras)).toBe(nivel !== 'no');
  });

  it('solo el haras, el veterinario y el admin', () => {
    expect(PERFILES_PERMISOS.filter((p) => celda(p, 'reproduccion').nivel !== 'no').map((p) => p.perfil))
      .toEqual(['haras', 'veterinario', 'admin']);
    // El encargado y el propietario la ven solo si gestionan un haras.
    expect(rolVeReproduccion('encargado', true)).toBe(true);
    expect(rolVeReproduccion('encargado', false)).toBe(false);
    expect(rolVeReproduccion('propietario', false)).toBe(false);
    // Jinete y peón, ni así.
    expect(rolVeReproduccion('jinete', true)).toBe(false);
    expect(rolVeReproduccion('peon', true)).toBe(false);
  });
});

describe('matriz vs facturación', () => {
  const svc = new BillingService({} as never, {} as never, {} as never);

  it.each(PERFILES_PERMISOS)('$nombre', async (p) => {
    const { nivel } = celda(p, 'facturacion');
    const r = svc.create({ owner_id: 'o', horse_id: 'h', month: 1, year: 2026, items: [] } as never, usuario(p.rol));
    if (nivel === 'total' || nivel === 'gestiona') {
      // Pasa el filtro de rol (después falla por los repos de mentira).
      await expect(r).rejects.not.toBeInstanceOf(ForbiddenException);
    } else {
      await expect(r).rejects.toBeInstanceOf(ForbiddenException);
    }
    // Ver la plata (gastos, reportes, facturas, contratos): quien factura o recibe facturas.
    expect(puedeVerFinanzas(usuario(p.rol))).toBe(nivel !== 'no');
  });
});

describe('matriz vs auditoría del caballo', () => {
  const svc = (dueño: string) =>
    new AuditoriaService({
      manager: { query: async () => [{ owner_id: dueño, es_copropietario: false }] },
      createQueryBuilder: () => {
        const qb = {
          andWhere: () => qb,
          orderBy: () => qb,
          addOrderBy: () => qb,
          take: () => qb,
          skip: () => qb,
          getManyAndCount: async () => [[], 0],
        };
        return qb;
      },
    } as never);

  it.each(PERFILES_PERMISOS)('$nombre', async (p) => {
    const { nivel } = celda(p, 'auditoria');
    const u = usuario(p.rol);
    // De un caballo ajeno: solo el admin.
    const ajeno = svc('otro').deCaballo('h1', u);
    if (nivel === 'total') await expect(ajeno).resolves.toBeDefined();
    else await expect(ajeno).rejects.toBeInstanceOf(ForbiddenException);
    // De un caballo propio: cualquiera que sea el dueño.
    await expect(svc(u.id).deCaballo('h1', u)).resolves.toBeDefined();
  });

  it('nadie sin el rol de admin consulta la auditoría completa', () => {
    expect(PERFILES_PERMISOS.filter((p) => celda(p, 'auditoria').nivel === 'total').map((p) => p.rol)).toEqual(['admin']);
  });
});
