/**
 * Pestañas de la barra nativa por rol (SPEC "Barra de pestañas por perfil").
 * Fuente única: el layout de pestañas, el "+" y las redirecciones preguntan acá.
 */
export type Pestana = 'inicio' | 'caballos' | 'agenda' | 'perfil' | 'nuevo';

/** Roles "de campo": viven en Caballos, sin Hoy. */
export function esRolDeCampo(rol: string | null | undefined): boolean {
  return rol === 'peon' || rol === 'jinete';
}

export function pestanasDelRol(rol: string | null | undefined): Pestana[] {
  // Peón: sus caballos (ficha + rutina del día) y su perfil. Nada de turnos.
  if (rol === 'peon') return ['caballos', 'perfil'];
  if (rol === 'jinete') return ['caballos', 'agenda', 'perfil', 'nuevo'];
  return ['inicio', 'caballos', 'agenda', 'perfil', 'nuevo'];
}

/** Pestaña con la que arranca cada rol. */
export function pestanaInicial(rol: string | null | undefined): string {
  return esRolDeCampo(rol) ? '/(tabs)/caballos' : '/(tabs)/inicio';
}

/**
 * Hoja que abre el "+" según el rol:
 * jinete → nuevo entrenamiento · veterinario → certificar / evento sanitario ·
 * el resto → nuevo evento.
 */
export function hojaDelMas(rol: string | null | undefined, opts?: { reproduccion?: boolean }): string {
  if (rol === 'jinete') return '/nuevo-entrenamiento';
  // Quien carga reproducción (haras o veterinario de yeguas) elige qué cargar:
  // lo de su rol, o un servicio, un control o un parto (docs/HARAS.md).
  if (opts?.reproduccion) return '/nuevo-registro';
  if (rol === 'veterinario') return '/certificar';
  return '/nuevo-evento';
}

let ultima: Pestana | null = null;
export function recordarPestana(p: Pestana) { ultima = p; }

/** Pestaña a la que vuelve la barra después del "+": la última visitada, o la inicial del rol. */
export function pestanaDeRegreso(rol: string | null | undefined): Pestana {
  if (ultima && ultima !== 'nuevo' && pestanasDelRol(rol).includes(ultima)) return ultima;
  return esRolDeCampo(rol) ? 'caballos' : 'inicio';
}
