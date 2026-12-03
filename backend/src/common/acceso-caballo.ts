import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';

/**
 * LA regla de quién puede ver y operar un caballo. Vive en un solo lugar porque
 * cada módulo que cuelga de un caballo (eventos, libreta, rutinas, fotos,
 * pedigrí, agenda, búsqueda) tenía su propia copia y cada copia divergió:
 * en algunas un jinete o un peón de la caballeriza veía TODOS los caballos de la
 * organización, en otras el dueño anterior seguía entrando después de vender.
 *
 * Un usuario accede a un caballo si:
 *  - es admin de la plataforma;
 *  - es el dueño (`owner_id`);
 *  - es el establecimiento donde está (`establishment_id`);
 *  - tiene una fila en `horse_users` (copropietario, veterinario asignado,
 *    equipo asignado, acceso del establecimiento) que NO sea `prev_owner`:
 *    el dueño anterior queda en el historial, pero ya no entra al caballo;
 *  - administra la caballeriza del caballo: es su dueño (`organizations.owner_id`,
 *    cuenta como admin aunque no figure en `organization_members`) o es miembro
 *    de su organización con rol `admin`, `staff` o `encargado`. Los demás roles de la organización
 *    (propietario invitado, veterinario, jinete, peón) ven SOLO lo suyo o lo
 *    que les asignaron, nunca la caballeriza entera.
 */

/** Roles dentro de la organización que ven todos los caballos de la caballeriza. */
export const ROLES_ORG_GESTION = ['admin', 'staff', 'encargado'] as const;

/** Roles de plataforma que solo ven caballos asignados explícitamente. */
export const ROLES_SOLO_ASIGNADOS = ['jinete', 'peon', 'veterinario'] as const;

interface UsuarioAcceso {
  id: string;
  role: string;
}

interface CaballoAcceso {
  id: string;
  owner_id: string;
  establishment_id?: string | null;
  organization_id?: string | null;
}

/** ¿Este usuario, con este rol en la organización, ve la caballeriza entera? */
export function accedePorOrganizacion(
  rolPlataforma: string,
  rolEnOrg: string | null | undefined,
): boolean {
  if (!rolEnOrg) return false;
  if ((ROLES_SOLO_ASIGNADOS as readonly string[]).includes(rolPlataforma))
    return false;
  return (ROLES_ORG_GESTION as readonly string[]).includes(rolEnOrg);
}

/** Jinete y peón trabajan con los caballos pero no ven la plata (decisión de roles, jul-2026). */
export function puedeVerFinanzas(user: Pick<UsuarioAcceso, 'role'>): boolean {
  return user.role !== 'jinete' && user.role !== 'peon';
}

async function assertOrgActiva(
  manager: EntityManager,
  orgId: string,
): Promise<void> {
  const rows: { status: string }[] = await manager.query(
    `SELECT status FROM organizations WHERE id = $1 LIMIT 1`,
    [orgId],
  );
  if (rows[0]?.status === 'suspended') {
    throw new ForbiddenException(
      'Esta organización está suspendida. Contactá al administrador de HandicApp para reactivarla.',
    );
  }
}

/**
 * Lanza 403 si el usuario no puede operar el caballo. Si entra como gestor de
 * una caballeriza suspendida, también se le corta (los que escriben son ellos).
 */
export async function assertAccesoCaballo(
  manager: EntityManager,
  horse: CaballoAcceso,
  user: UsuarioAcceso,
): Promise<void> {
  if (user.role === 'admin') return;
  if (horse.owner_id === user.id) return;

  if (user.role === 'establecimiento' && horse.establishment_id === user.id) {
    if (horse.organization_id)
      await assertOrgActiva(manager, horse.organization_id);
    return;
  }

  const filas: { rol_caballo: string | null; rol_org: string | null }[] =
    await manager.query(
      `SELECT
       (SELECT hu.role FROM horse_users hu
         WHERE hu.horse_id = $1 AND hu.user_id = $2 LIMIT 1) AS rol_caballo,
       -- El dueño de la organización es su admin aunque no tenga fila en
       -- organization_members (la crea el onboarding o el seed sin membresía).
       COALESCE(
         (SELECT 'admin' FROM organizations o WHERE o.id = $3 AND o.owner_id = $2),
         (SELECT om.role_in_org FROM organization_members om
           WHERE om.organization_id = $3 AND om.user_id = $2 LIMIT 1)
       ) AS rol_org`,
      [horse.id, user.id, horse.organization_id ?? null],
    );
  const fila = filas[0];

  if (fila?.rol_caballo && fila.rol_caballo !== 'prev_owner') return;

  if (
    horse.organization_id &&
    accedePorOrganizacion(user.role, fila?.rol_org)
  ) {
    if (fila?.rol_org === 'admin' || fila?.rol_org === 'staff') {
      await assertOrgActiva(manager, horse.organization_id);
    }
    return;
  }

  throw new ForbiddenException('No tenés acceso a este caballo');
}

/**
 * La misma regla, como condición SQL para filtrar listados (agenda, eventos,
 * búsqueda). `alias` es el alias del caballo en la consulta. Devuelve la
 * condición YA entre paréntesis: un `OR` suelto mezclado con otros `andWhere`
 * de TypeORM se come los filtros que vienen después.
 */
export function condicionAccesoCaballo(
  alias: string,
  user: UsuarioAcceso,
): { sql: string; params: Record<string, unknown> } {
  if (user.role === 'admin') return { sql: '(1 = 1)', params: {} };

  const partes = [
    `${alias}.owner_id = :accUid`,
    `EXISTS (SELECT 1 FROM horse_users acc_hu
              WHERE acc_hu.horse_id = ${alias}.id
                AND acc_hu.user_id = :accUid
                AND acc_hu.role <> 'prev_owner')`,
  ];
  if (user.role === 'establecimiento') {
    partes.push(`${alias}.establishment_id = :accUid`);
  }
  if (!(ROLES_SOLO_ASIGNADOS as readonly string[]).includes(user.role)) {
    partes.push(
      `${alias}.organization_id IN (SELECT acc_om.organization_id FROM organization_members acc_om
                                     WHERE acc_om.user_id = :accUid
                                       AND acc_om.role_in_org IN (:...accRolesOrg))
       OR ${alias}.organization_id IN (SELECT acc_o.id FROM organizations acc_o
                                        WHERE acc_o.owner_id = :accUid)`,
    );
  }
  return {
    sql: `(${partes.join(' OR ')})`,
    params: { accUid: user.id, accRolesOrg: [...ROLES_ORG_GESTION] },
  };
}
