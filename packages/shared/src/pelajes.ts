/**
 * Pelajes del caballo criollo / argentino, en el orden en que se usan más.
 * Única lista para la web y el móvil. Se guardan en minúscula ("zaino
 * colorado"), como venían escribiéndose; la ficha los muestra con mayúscula
 * inicial.
 */
export const PELAJES = [
  'alazán', 'alazán tostado', 'zaino', 'zaino colorado', 'zaino negro', 'tordillo',
  'tordillo mora', 'moro', 'oscuro', 'negro', 'colorado', 'bayo', 'gateado', 'lobuno',
  'overo', 'tobiano', 'rosillo', 'picazo', 'ruano', 'pangaré', 'doradillo', 'blanco',
] as const;

/** ¿El valor guardado es uno de la lista? (vacío cuenta como "de la lista") */
export function pelajeEnLista(valor: string | null | undefined): boolean {
  const v = (valor ?? '').trim().toLowerCase();
  return !v || (PELAJES as readonly string[]).includes(v);
}

export const pelajeConMayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
