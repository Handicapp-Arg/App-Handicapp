import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { hora } from '../../lib/fechas';

/**
 * Fecha corta de lista: "1 sep" (con año si no es el actual: "1 sep 2025").
 * Nunca "01-sept" ni "Invalid Date": ante una fecha inválida devuelve ''.
 * Se apoya en la misma convención que `lib/fechas` (fecha sola = mediodía local).
 */
export function fechaCorta(iso: string | null | undefined): string {
  if (!iso) return '';
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const d = new Date(soloFecha ? `${iso}T12:00:00` : iso);
  if (isNaN(d.getTime())) return '';
  const mismoAnio = d.getFullYear() === new Date().getFullYear();
  return format(d, mismoAnio ? 'd MMM' : 'd MMM yyyy', { locale: es }).replace('.', '');
}

/**
 * "Hoy 9:12" / "1 sep" para columnas de la derecha. Lo que se cargó solo con
 * fecha llega a medianoche: va sin hora (antes decía "00:00").
 */
export function cuandoCorto(iso: string | null | undefined): { dia: string; hora: string } {
  if (!iso) return { dia: '', hora: '' };
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { dia: fechaCorta(iso), hora: '' };
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { dia: '', hora: '' };
  const hoy = new Date();
  const esHoy = d.toDateString() === hoy.toDateString();
  const medianoche = d.getHours() === 0 && d.getMinutes() === 0;
  return { dia: esHoy ? 'Hoy' : fechaCorta(iso), hora: medianoche ? '' : hora(iso) };
}
