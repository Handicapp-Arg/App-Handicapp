import { cobrosActivos, tieneFeature, type PlanStatus } from '../hooks/use-plan';
import type { AccesoReproduccion } from '../../packages/shared/src';

/**
 * Qué secciones ve cada rol en el móvil: fuente única de verdad.
 *
 * El Perfil, la pantalla de Hoy y cualquier otra puerta a estas secciones
 * preguntan acá con `puedeVer(rol, seccion, plan)` en vez de repetir
 * `role === '...'` sueltos. Alcance v1 (decisión del dueño):
 *
 * - Propietario y admin: Eventos, Avisos, Facturación, Contratos, Unirme,
 *   Escanear QR, Reportes y Mi plan.
 * - Establecimiento: Supervisión, Eventos, Avisos, Facturación, Contratos,
 *   Caballeriza, Escanear QR, Reportes y Mi plan.
 * - Veterinario: Eventos, Avisos, Unirme, Escanear QR y Mi plan (la matrícula
 *   vive en Perfil). Sin Facturación.
 * - Encargado: Supervisión, Eventos, Avisos, Escanear QR. Sin Facturación.
 *
 * Mi plan solo aparece con los cobros prendidos (`cobros_activos`); Reportes,
 * si el plan la incluye (con cobros apagados, siempre).
 *
 * Reproducción (docs/HARAS.md) existe para propietario, establecimiento,
 * veterinario y encargado, pero solo se muestra si `GET /reproduccion/acceso`
 * dice que la ve (administra un haras, o atiende o es dueño de una yegua con
 * datos reproductivos). Se pasa como `acceso` (`useAccesoReproduccion`).
 *
 * Jinete y peón no pasan por acá: viven en su modo de campo (ADR 0001). El
 * superadmin es solo web: no tiene ninguna puerta en el móvil.
 */
export type Seccion =
  | 'supervision'
  | 'eventos'
  | 'avisos'
  | 'facturacion'
  | 'contratos'
  | 'organizacion'
  | 'unirme'
  | 'escanear'
  // Depende del acceso reproductivo, no solo del rol:
  | 'reproduccion'
  // Dependen del plan, no solo del rol:
  | 'miPlan'
  | 'reportes';

const PROPIETARIO: readonly Seccion[] = [
  'eventos', 'avisos', 'reproduccion', 'facturacion', 'contratos', 'unirme', 'escanear', 'miPlan', 'reportes',
];

const SECCIONES_POR_ROL: Record<string, readonly Seccion[]> = {
  propietario: PROPIETARIO,
  admin: PROPIETARIO,
  establecimiento: [
    'supervision', 'eventos', 'avisos', 'reproduccion', 'facturacion', 'contratos', 'organizacion', 'escanear', 'miPlan', 'reportes',
  ],
  veterinario: ['eventos', 'avisos', 'reproduccion', 'unirme', 'escanear', 'miPlan'],
  encargado: ['supervision', 'eventos', 'avisos', 'reproduccion', 'escanear'],
};

/**
 * Solo el rol, sin mirar el plan: si la sección existe para ese rol. Para
 * cerrarle la puerta a quien llega por un enlace a una pantalla de otro rol.
 */
export function rolVe(rol: string | undefined | null, seccion: Seccion): boolean {
  return !!rol && (SECCIONES_POR_ROL[rol]?.includes(seccion) ?? false);
}

/**
 * `plan` = el estado del plan del usuario (usePlanStatus). `acceso` = el
 * acceso reproductivo (useAccesoReproduccion): sin él, 'reproduccion' no se ve.
 */
export function puedeVer(
  rol: string | undefined | null,
  seccion: Seccion,
  plan?: PlanStatus | null,
  acceso?: AccesoReproduccion | null,
): boolean {
  if (!rol) return false;
  if (seccion === 'miPlan' && !cobrosActivos(plan)) return false;
  if (seccion === 'reportes' && !tieneFeature(plan, 'reportes')) return false;
  if (seccion === 'reproduccion' && !acceso?.ve) return false;
  return SECCIONES_POR_ROL[rol]?.includes(seccion) ?? false;
}
