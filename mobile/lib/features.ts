/**
 * Secciones "Próximamente": fuente única de verdad.
 *
 * El código de estas secciones existe entero, pero en la v1 están apagadas: no
 * aparecen en ninguna navegación y si alguien llega a la ruta directo (un deep
 * link, un aviso viejo) ve la pantalla `Proximamente`.
 *
 * Para una demo se prenden sin tocar código, con la variable de entorno:
 *   EXPO_PUBLIC_FEATURES="muro,remates"
 * (`EXPO_PUBLIC_*` se resuelve al armar el bundle: hace falta reiniciar Metro o
 * publicar un update nuevo para que cambie.)
 */
export type Feature = 'muro' | 'remates' | 'directorio' | 'solicitudes' | 'padron';

const PRENDIDAS = new Set(
  String(process.env.EXPO_PUBLIC_FEATURES ?? '')
    .split(',')
    .map((f: string) => f.trim().toLowerCase())
    .filter(Boolean),
);

/** Todas apagadas por defecto. */
export const FEATURES: Readonly<Record<Feature, boolean>> = {
  muro: PRENDIDAS.has('muro'),
  remates: PRENDIDAS.has('remates'),
  directorio: PRENDIDAS.has('directorio'),
  solicitudes: PRENDIDAS.has('solicitudes'),
  padron: PRENDIDAS.has('padron'),
};

export function featureActiva(f: Feature): boolean {
  return FEATURES[f];
}
