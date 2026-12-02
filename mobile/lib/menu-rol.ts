import { featureActiva, type Feature } from './features';

/**
 * Qué secciones ve cada rol en el móvil: fuente única de verdad.
 *
 * El menú "Más", el Perfil y cualquier otra puerta a estas secciones preguntan
 * acá con `puedeVer(rol, seccion)` en vez de repetir `role === '...'` sueltos.
 * Alcance v1 (decisión del dueño):
 *
 * - Propietario y admin: Eventos, Avisos, Facturación, Contratos, Unirme,
 *   Escanear QR, Mi plan.
 * - Establecimiento: Supervisión, Eventos, Avisos, Facturación, Contratos,
 *   Caballeriza, Escanear QR, Mi plan.
 * - Veterinario: Eventos, Avisos, Unirme, Escanear QR (la matrícula vive en
 *   Perfil). Sin Facturación.
 * - Encargado: Supervisión, Eventos, Avisos, Escanear QR. Sin Facturación.
 *
 * Jinete y peón no pasan por acá: viven en su modo de campo (ADR 0001). El
 * superadmin es solo web: no tiene ninguna puerta en el móvil.
 *
 * Las secciones "próximamente" figuran en la tabla del rol que las usaría,
 * pero solo aparecen si su flag de `lib/features.ts` está prendido (demos).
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
  | 'miPlan'
  // Depende del plan (feature 'reportes'), no solo del rol:
  | 'reportes'
  // Apagadas en v1 (dependen de su feature):
  | 'remates'
  | 'padron'
  | 'directorio'
  | 'solicitudes';

const PROPIETARIO: readonly Seccion[] = [
  'eventos', 'avisos', 'facturacion', 'contratos', 'unirme', 'escanear', 'miPlan', 'reportes',
  'remates', 'padron', 'directorio',
];

const SECCIONES_POR_ROL: Record<string, readonly Seccion[]> = {
  propietario: PROPIETARIO,
  admin: PROPIETARIO,
  establecimiento: [
    'supervision', 'eventos', 'avisos', 'facturacion', 'contratos', 'organizacion', 'escanear', 'miPlan', 'reportes',
    'remates', 'padron', 'solicitudes',
  ],
  veterinario: ['eventos', 'avisos', 'unirme', 'escanear', 'miPlan', 'padron'],
  encargado: ['supervision', 'eventos', 'avisos', 'escanear'],
};

/** Secciones que dependen de un flag de "próximamente". */
const FEATURE_DE: Partial<Record<Seccion, Feature>> = {
  remates: 'remates',
  padron: 'padron',
  directorio: 'directorio',
  solicitudes: 'solicitudes',
};

/**
 * `features` = las del plan del usuario (usePlanStatus). Reportes es una
 * función paga: el rol la habilita y el plan la prende.
 */
export function puedeVer(
  rol: string | undefined | null,
  seccion: Seccion,
  featuresDelPlan: readonly string[] = [],
): boolean {
  if (!rol) return false;
  if (seccion === 'reportes' && !featuresDelPlan.includes('reportes')) return false;
  const feature = FEATURE_DE[seccion];
  if (feature && !featureActiva(feature)) return false;
  return SECCIONES_POR_ROL[rol]?.includes(seccion) ?? false;
}
