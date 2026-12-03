import { format } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Fecha corta de dato fijo de la ficha: "14 oct 2018" (o "1 sep" sin año).
 * Para presentación. Ante una fecha inválida devuelve '' (nunca "Invalid Date").
 * Complementa `lib/fechas` (que da "lun 1 sep" para eventos).
 */
export function fechaDia(iso: string | null | undefined, conAnio = true): string {
  if (!iso) return '';
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const d = new Date(soloFecha ? `${iso}T12:00:00` : iso);
  if (isNaN(d.getTime())) return '';
  return format(d, conAnio ? 'd MMM yyyy' : 'd MMM', { locale: es });
}
