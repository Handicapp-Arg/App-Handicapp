import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { assertAccesoCaballo, ROLES_ORG_GESTION } from '../common/acceso-caballo';
import { ROLES_EQUIPO_CAMPO, rolVeReproduccion } from '../common/permisos';

/**
 * Quién ve y quién carga la reproducción de un caballo (docs/HARAS.md).
 *
 * El módulo es SOLO de quien gestiona un haras y del veterinario (decisión de
 * roles, dic-2026). Se apoya en la regla única de acceso
 * (`assertAccesoCaballo`): primero hay que poder entrar al caballo. Encima:
 *
 *  - gestion: el admin de la plataforma y quien administra el HARAS del
 *    caballo (dueño de la organización o miembro admin/staff/encargado, con
 *    org_type = 'haras'). Arma el plantel y carga, edita y borra todo.
 *  - carga: el veterinario con acceso al caballo. Carga servicios, controles
 *    y partos, certifica, y edita o borra solo lo que cargó él.
 *
 * Nadie más entra: ni el propietario de una yegua (aunque sea suya), ni el
 * establecimiento o el encargado de una caballeriza que no es haras, ni jinete
 * o peón. El nivel `lectura` queda solo para quien gestiona un haras y mira un
 * ciclo de una yegua que está fuera de él (listados).
 */
export type NivelReproduccion = 'gestion' | 'carga' | 'lectura';

export const ROLES_SIN_REPRODUCCION = ROLES_EQUIPO_CAMPO;

interface UsuarioMin {
  id: string;
  role: string;
}

interface CaballoMin {
  id: string;
  owner_id: string;
  establishment_id?: string | null;
  organization_id?: string | null;
}

const SOLO_HARAS = 'La reproducción es solo para quien gestiona un haras y para el veterinario';

/**
 * 403 si el usuario no ve el módulo. `gestionaHaras`: administra al menos un
 * haras (para propietario, establecimiento y encargado es lo que decide).
 */
export function assertRolVeReproduccion(user: UsuarioMin, gestionaHaras = false): void {
  if (!rolVeReproduccion(user.role, gestionaHaras)) {
    throw new ForbiddenException(
      (ROLES_SIN_REPRODUCCION as readonly string[]).includes(user.role)
        ? 'Tu rol no tiene acceso a la reproducción'
        : SOLO_HARAS,
    );
  }
}

/**
 * ¿El usuario administra esta organización y es un haras? Dueño de la
 * organización o miembro admin/staff/encargado. Un veterinario miembro no
 * administra (su acceso es por caballo asignado).
 */
export async function gestionaHaras(
  manager: EntityManager,
  orgId: string | null | undefined,
  user: UsuarioMin,
): Promise<boolean> {
  if (!orgId) return false;
  if (user.role === 'veterinario') return false;
  const filas: { org_type: string; rol: string | null }[] = await manager.query(
    `SELECT o.org_type,
            CASE WHEN o.owner_id = $2 THEN 'admin'
                 ELSE (SELECT om.role_in_org FROM organization_members om
                        WHERE om.organization_id = o.id AND om.user_id = $2 LIMIT 1)
            END AS rol
       FROM organizations o
      WHERE o.id = $1 AND o.status <> 'suspended'`,
    [orgId, user.id],
  );
  const f = filas[0];
  return !!f && f.org_type === 'haras' && !!f.rol && (ROLES_ORG_GESTION as readonly string[]).includes(f.rol);
}

/** Nivel del usuario sobre la reproducción de un caballo. 403 si no la ve. */
export async function nivelReproduccion(
  manager: EntityManager,
  horse: CaballoMin,
  user: UsuarioMin,
): Promise<NivelReproduccion> {
  // Filtro grueso sin tocar la base: jinete y peón nunca.
  assertRolVeReproduccion(user, true);
  await assertAccesoCaballo(manager, horse, user);
  if (user.role === 'admin') return 'gestion';
  if (await gestionaHaras(manager, horse.organization_id, user)) return 'gestion';
  if (user.role === 'veterinario') return 'carga';
  // Propietario, o establecimiento/encargado de una caballeriza que no es haras.
  throw new ForbiddenException(SOLO_HARAS);
}

export function puedeCargar(nivel: NivelReproduccion): boolean {
  return nivel === 'gestion' || nivel === 'carga';
}

/** Editar o borrar un registro: la gestión siempre; el veterinario, lo suyo. */
export function puedeModificar(
  nivel: NivelReproduccion,
  registro: { created_by: string },
  user: UsuarioMin,
): boolean {
  if (nivel === 'gestion') return true;
  return nivel === 'carga' && registro.created_by === user.id;
}
