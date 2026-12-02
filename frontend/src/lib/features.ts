/**
 * Secciones que existen en el código pero están apagadas en la v1.
 *
 * Única fuente de verdad: los menús, la paleta de comandos y el guard de rutas
 * del dashboard leen de acá. Apagadas por defecto; se prenden por entorno:
 *
 *   NEXT_PUBLIC_FEATURES="muro,remates"
 *
 * (Next inlinea NEXT_PUBLIC_* en el build: cambiar la variable requiere rebuild.)
 */

export const FEATURES = ['muro', 'remates', 'directorio', 'solicitudes', 'padron', 'arbol'] as const;
export type Feature = (typeof FEATURES)[number];

/** Nombre visible de cada sección (para la página "Próximamente"). */
export const FEATURE_LABEL: Record<Feature, string> = {
  muro: 'Muro',
  remates: 'Remates',
  directorio: 'Directorio',
  solicitudes: 'Solicitudes de pensión',
  padron: 'Padrón',
  arbol: 'Árbol genealógico',
};

/** Ruta raíz de cada sección: todo lo que cuelga de acá queda bajo el flag. */
export const FEATURE_ROUTE: Record<Feature, string> = {
  muro: '/muro',
  remates: '/remates',
  directorio: '/directorio',
  solicitudes: '/solicitudes',
  padron: '/padron',
  arbol: '/arbol',
};

const encendidas: ReadonlySet<string> = new Set(
  (process.env.NEXT_PUBLIC_FEATURES ?? '')
    .split(',')
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean),
);

export function isFeatureEnabled(feature: Feature): boolean {
  return encendidas.has(feature);
}

/** Si la ruta pertenece a una sección apagada, devuelve cuál; si no, null. */
export function featureApagadaEnRuta(pathname: string): Feature | null {
  for (const f of FEATURES) {
    const base = FEATURE_ROUTE[f];
    if ((pathname === base || pathname.startsWith(base + '/')) && !isFeatureEnabled(f)) return f;
  }
  return null;
}
