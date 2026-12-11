import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  ROLES_ORG_GESTION,
  ROLES_SOLO_ASIGNADOS,
  puedeModificarMedico,
  rolCargaMedico,
  rolTildaRutina,
  rolVeFinanzas,
} from './permisos';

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

// Las listas de roles viven en `./permisos` (espejo de packages/shared): la
// pantalla de Permisos muestra lo mismo que se aplica acá.
export { ROLES_ORG_GESTION };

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

/**
 * Solo propietario, establecimiento y admin ven la plata (gastos, finanzas del
 * caballo, reportes, facturas, contratos). Veterinario, encargado, jinete y
 * peón trabajan con los caballos sin verla (decisión de roles, dic-2026).
 */
export function puedeVerFinanzas(user: Pick<UsuarioAcceso, 'role'>): boolean {
  return rolVeFinanzas(user.role);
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

/* ─── Historial médico y rutina: reglas por caballo ─── */

/** ¿El caballo tiene al menos un veterinario asignado (`horse_users.role = 'vet'`)? */
export async function tieneVeterinarioAsignado(
  manager: EntityManager,
  horseId: string,
): Promise<boolean> {
  const filas: unknown[] = await manager.query(
    `SELECT 1 FROM horse_users WHERE horse_id = $1 AND role = 'vet' LIMIT 1`,
    [horseId],
  );
  return filas.length > 0;
}

/**
 * ¿Puede cargar registros médicos (libreta, carga por foto, eventos de salud)
 * en este caballo? Supone que ya pasó `assertAccesoCaballo`. Solo consulta la
 * base cuando hace falta (rol propietario).
 */
export async function puedeCargarMedico(
  manager: EntityManager,
  horse: Pick<CaballoAcceso, 'id'>,
  user: Pick<UsuarioAcceso, 'role'>,
): Promise<boolean> {
  if (user.role !== 'propietario') return rolCargaMedico(user.role, false);
  return rolCargaMedico(user.role, await tieneVeterinarioAsignado(manager, horse.id));
}

/** 403 con el motivo si no puede cargar registros médicos en el caballo. */
export async function assertPuedeCargarMedico(
  manager: EntityManager,
  horse: Pick<CaballoAcceso, 'id'>,
  user: Pick<UsuarioAcceso, 'role'>,
): Promise<void> {
  if (await puedeCargarMedico(manager, horse, user)) return;
  throw new ForbiddenException(
    user.role === 'propietario'
      ? 'Este caballo tiene veterinario asignado: el historial médico lo carga el veterinario'
      : 'Tu rol solo puede ver el historial médico',
  );
}

/**
 * ¿Puede editar o anular/borrar ESTE registro médico o evento de salud?
 * `autorId` es quien lo cargó. Supone que ya pasó `assertAccesoCaballo`.
 */
export async function puedeModificarRegistroMedico(
  manager: EntityManager,
  horse: Pick<CaballoAcceso, 'id' | 'owner_id'>,
  user: UsuarioAcceso,
  autorId: string | null | undefined,
): Promise<boolean> {
  const conVeterinario =
    user.role === 'propietario' ? await tieneVeterinarioAsignado(manager, horse.id) : false;
  return puedeModificarMedico(user, horse, { autor_id: autorId }, conVeterinario);
}

/**
 * ¿El caballo está en una caballeriza o haras que no es del propio usuario?
 * (Tiene `establishment_id` de otro, o una organización cuyo dueño es otro.)
 */
export async function enEstablecimientoAjeno(
  manager: EntityManager,
  horse: CaballoAcceso,
  userId: string,
): Promise<boolean> {
  if (horse.establishment_id && horse.establishment_id !== userId) return true;
  if (!horse.organization_id) return false;
  const filas: { owner_id: string | null }[] = await manager.query(
    `SELECT owner_id FROM organizations WHERE id = $1 LIMIT 1`,
    [horse.organization_id],
  );
  return filas[0]?.owner_id !== userId;
}

/**
 * ¿Puede tildar la rutina de este caballo? Supone que ya pasó el acceso. El
 * propietario, solo si lo tiene por su cuenta (no en un establecimiento).
 */
export async function puedeTildarRutina(
  manager: EntityManager,
  horse: CaballoAcceso,
  user: UsuarioAcceso,
): Promise<boolean> {
  if (user.role !== 'propietario') return rolTildaRutina(user.role, false);
  return rolTildaRutina(user.role, await enEstablecimientoAjeno(manager, horse, user.id));
}
