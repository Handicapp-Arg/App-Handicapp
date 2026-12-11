import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { gestionaHaras, nivelReproduccion, puedeCargar, puedeModificar } from './permisos';

/**
 * Manager falso con las tres consultas que hacen las reglas:
 *  - acceso al caballo (rol en `horse_users` y rol en la organización),
 *  - estado de la organización,
 *  - tipo de organización y rol de gestión (`gestionaHaras`).
 */
function manager(o: {
  rol_caballo?: string | null;
  rol_org?: string | null;
  org_type?: string;
}) {
  const query = jest.fn((sql: string) => {
    if (sql.includes('SELECT status FROM organizations')) return Promise.resolve([{ status: 'active' }]);
    if (sql.includes('o.org_type')) {
      return Promise.resolve(o.org_type ? [{ org_type: o.org_type, rol: o.rol_org ?? null }] : []);
    }
    return Promise.resolve([{ rol_caballo: o.rol_caballo ?? null, rol_org: o.rol_org ?? null }]);
  });
  return { query } as unknown as EntityManager;
}

// Yegua de María (cliente) en pensión en el haras.
const yegua = { id: 'y1', owner_id: 'maria', establishment_id: 'haras-user', organization_id: 'org-haras' };

describe('permisos de reproducción', () => {
  it('el dueño del haras gestiona la yegua de un cliente en pensión', async () => {
    const m = manager({ rol_org: 'admin', org_type: 'haras' });
    await expect(nivelReproduccion(m, yegua, { id: 'haras-user', role: 'establecimiento' })).resolves.toBe('gestion');
  });

  it('el encargado del haras también gestiona', async () => {
    const m = manager({ rol_org: 'encargado', org_type: 'haras' });
    await expect(nivelReproduccion(m, yegua, { id: 'enc', role: 'encargado' })).resolves.toBe('gestion');
  });

  it('el veterinario asignado a la yegua carga', async () => {
    const m = manager({ rol_caballo: 'vet', rol_org: 'vet', org_type: 'haras' });
    const nivel = await nivelReproduccion(m, yegua, { id: 'vet', role: 'veterinario' });
    expect(nivel).toBe('carga');
    expect(puedeCargar(nivel)).toBe(true);
  });

  it('un veterinario del haras sin la yegua asignada no entra', async () => {
    const m = manager({ rol_org: 'vet', org_type: 'haras' });
    await expect(nivelReproduccion(m, yegua, { id: 'vet2', role: 'veterinario' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('la dueña de la yegua no entra al módulo: es del haras y del veterinario', async () => {
    const m = manager({ rol_caballo: 'owner', rol_org: 'owner_role', org_type: 'haras' });
    await expect(nivelReproduccion(m, yegua, { id: 'maria', role: 'propietario' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(puedeCargar('lectura')).toBe(false);
  });

  it('otro propietario (cliente del mismo haras) NO ve la yegua ajena', async () => {
    const m = manager({ rol_org: 'owner_role', org_type: 'haras' });
    await expect(nivelReproduccion(m, yegua, { id: 'juan', role: 'propietario' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un propietario sin relación con el haras NO ve la yegua', async () => {
    const m = manager({});
    await expect(nivelReproduccion(m, yegua, { id: 'otro', role: 'propietario' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('jinete y peón no ven reproducción aunque tengan la yegua asignada', async () => {
    for (const role of ['jinete', 'peon']) {
      const m = manager({ rol_caballo: 'assignee', rol_org: role, org_type: 'haras' });
      await expect(nivelReproduccion(m, yegua, { id: 'x', role })).rejects.toBeInstanceOf(ForbiddenException);
      expect((m.query as jest.Mock)).not.toHaveBeenCalled();
    }
  });

  it('el establecimiento y el encargado de una caballeriza que NO es haras no entran', async () => {
    const m = manager({ rol_org: 'admin', org_type: 'caballeriza' });
    await expect(nivelReproduccion(m, yegua, { id: 'haras-user', role: 'establecimiento' })).rejects.toBeInstanceOf(ForbiddenException);
    const e = manager({ rol_org: 'encargado', org_type: 'caballeriza' });
    await expect(nivelReproduccion(e, yegua, { id: 'enc', role: 'encargado' })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el admin de la plataforma gestiona', async () => {
    await expect(nivelReproduccion(manager({}), yegua, { id: 'a', role: 'admin' })).resolves.toBe('gestion');
  });

  it('gestionaHaras: un veterinario miembro nunca administra', async () => {
    const m = manager({ rol_org: 'admin', org_type: 'haras' });
    await expect(gestionaHaras(m, 'org-haras', { id: 'v', role: 'veterinario' })).resolves.toBe(false);
    await expect(gestionaHaras(m, null, { id: 'v', role: 'establecimiento' })).resolves.toBe(false);
  });

  it('editar o borrar: la gestión todo; el veterinario solo lo suyo; la lectura nada', () => {
    const reg = { created_by: 'vet' };
    expect(puedeModificar('gestion', reg, { id: 'otro', role: 'establecimiento' })).toBe(true);
    expect(puedeModificar('carga', reg, { id: 'vet', role: 'veterinario' })).toBe(true);
    expect(puedeModificar('carga', reg, { id: 'vet2', role: 'veterinario' })).toBe(false);
    expect(puedeModificar('lectura', reg, { id: 'vet', role: 'propietario' })).toBe(false);
  });
});
