import { format } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Convierte el dato del servidor en una fecha REAL, o null.
 *
 * Además de lo ilegible, descarta la época 0 y cualquier año anterior a 1971:
 * un `null` serializado como `0` o `'1970-01-01T00:00:00Z'` se veía como
 * "vencida desde el 31 dic 1969" (en Argentina, UTC-3). Ninguna fecha de un
 * caballo (nacimiento, vacuna, vencimiento) puede ser tan vieja.
 */
export function fechaReal(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const soloMes = /^\d{4}-\d{2}$/.test(iso);
  const d = new Date(soloFecha ? `${iso}T12:00:00` : soloMes ? `${iso}-01T12:00:00` : iso);
  if (isNaN(d.getTime())) return null;
  if (d.getUTCFullYear() < 1971) return null;
  return d;
}

/** ¿Hay una fecha real para mostrar? (ver `fechaReal`). */
export function esFechaReal(iso: string | null | undefined): boolean {
  return fechaReal(iso) != null;
}

/**
 * Fecha corta de dato fijo de la ficha: "14 oct 2018" (o "1 sep" sin año).
 * Para presentación. Ante una fecha inválida devuelve '' (nunca "Invalid Date").
 * Complementa `lib/fechas` (que da "lun 1 sep" para eventos).
 */
export function fechaDia(iso: string | null | undefined, conAnio = true): string {
  const d = fechaReal(iso);
  if (!d) return '';
  return format(d, conAnio ? 'd MMM yyyy' : 'd MMM', { locale: es });
}
