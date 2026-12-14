import { NOMBRE_ROL, ROLES_PLATAFORMA, type RolPlataforma } from '../../packages/shared/src';

/**
 * Roles que se configuran en "Notificaciones por tipo de evento" (solo admin).
 * El backend decide a quién avisar por el rol de plataforma del usuario
 * (`users.role`, ver `event-created.listener.ts`), así que la lista es la de
 * `ROLES_PLATAFORMA`: una sola fuente para la lista y para el detalle por rol.
 */
export const ROLES_NOTIFICACION: readonly RolPlataforma[] = ROLES_PLATAFORMA;

/** "Peón", "Encargado"…; un rol desconocido se muestra tal cual. */
export function nombreRolNotificacion(rol: string | null | undefined): string {
  if (!rol) return '';
  return (NOMBRE_ROL as Record<string, string>)[rol] ?? rol;
}
