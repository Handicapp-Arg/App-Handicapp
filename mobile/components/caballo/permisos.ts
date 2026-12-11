import { ROLES_RUTINA, rolVeFinanzas, tareasQueTilda, type Horse } from '../../../packages/shared/src';

type Usuario = { id: string; role: string } | null | undefined;

/**
 * Reglas de la ficha del caballo por rol (pedido de simplificación, dic-2026).
 * Son las mismas que aplica el backend: lo que el servidor rechaza no se
 * muestra. Lo sanitario vive en `hooks/use-medical.ts` (`puedeCargarMedico`).
 *
 * El servidor resuelve por caballo qué puede hacer ESTE usuario
 * (`puede_ver_finanzas`, `puede_tildar_rutina`, `tareas_rutina`): cuando el
 * dato viene, manda. El cálculo de acá es el respaldo para un servidor
 * anterior o para cuando el caballo todavía no cargó.
 */

/**
 * Dueño del caballo o admin: los únicos que asignan o quitan veterinarios,
 * cambian "Dónde está" y editan el pedigrí. El establecimiento y el encargado
 * editan la ficha, pero eso no (el servidor les responde 403).
 */
export function esDuenioOAdmin(user: Usuario, horse: Pick<Horse, 'owner_id'> | null | undefined): boolean {
  if (!user || !horse) return false;
  return user.role === 'admin' || horse.owner_id === user.id;
}

/** El equipo de trabajo (jinetes, peones) lo arma la caballeriza, no el dueño. */
export function gestionaEquipo(user: Usuario): boolean {
  return user?.role === 'establecimiento' || user?.role === 'encargado' || user?.role === 'admin';
}

/** El caballo está parado en una caballeriza o haras (establecimiento u organización). */
export function estaEnEstablecimiento(horse: Pick<Horse, 'establishment_id' | 'organization_id'> | null | undefined): boolean {
  return !!horse && (!!horse.establishment_id || !!horse.organization_id);
}

/**
 * La rutina la hace quien cuida al caballo. El propietario la tilda solo si el
 * caballo no está en ningún establecimiento; si está, mira lo que se va haciendo.
 */
export function propietarioSoloMiraRutina(user: Usuario, horse: Pick<Horse, 'establishment_id' | 'organization_id'> | null | undefined): boolean {
  return user?.role === 'propietario' && estaEnEstablecimiento(horse);
}

/**
 * ¿Tilda la rutina de este caballo? El propietario, solo si lo tiene por su
 * cuenta; el veterinario, nunca.
 */
export function puedeTildarRutina(
  user: Usuario,
  horse: Pick<Horse, 'establishment_id' | 'organization_id' | 'puede_tildar_rutina'> | null | undefined,
): boolean {
  if (!user) return false;
  if (typeof horse?.puede_tildar_rutina === 'boolean') return horse.puede_tildar_rutina;
  return ROLES_RUTINA.includes(user.role) && !propietarioSoloMiraRutina(user, horse);
}

/** Qué tareas de la rutina puede tildar en este caballo ([] si ninguna). El jinete, solo Entrenamiento. */
export function tareasQueTildaEn(
  user: Usuario,
  horse: Pick<Horse, 'establishment_id' | 'organization_id' | 'puede_tildar_rutina' | 'tareas_rutina'> | null | undefined,
): readonly string[] {
  if (!user) return [];
  if (Array.isArray(horse?.tareas_rutina)) return horse.tareas_rutina;
  return puedeTildarRutina(user, horse) ? tareasQueTilda(user.role) : [];
}

/**
 * Gastos y Finanzas del caballo: solo propietario, establecimiento y admin
 * (ni el veterinario ni el encargado ni el equipo de campo).
 */
export function veFinanzasDelCaballo(
  rol: string | null | undefined,
  horse?: Pick<Horse, 'puede_ver_finanzas'> | null,
): boolean {
  if (typeof horse?.puede_ver_finanzas === 'boolean') return horse.puede_ver_finanzas;
  return !!rol && rolVeFinanzas(rol);
}

/** Ve los datos de contacto del dueño y su cuenta corriente desde la ficha. */
export function veCuentaDelDuenio(user: Usuario): boolean {
  return user?.role === 'establecimiento' || user?.role === 'admin';
}
