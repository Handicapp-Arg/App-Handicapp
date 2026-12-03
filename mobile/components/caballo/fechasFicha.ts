import { format, isToday } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Fechas compactas de la ficha ("1 sep", "Septiembre"). Complementan
 * `lib/fechas` con los formatos cortos de las listas agrupadas por mes.
 * Ante una fecha inválida devuelven '' (nunca "Invalid Date").
 */
function aFecha(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const soloMes = /^\d{4}-\d{2}$/.test(iso);
  const d = new Date(soloFecha ? `${iso}T12:00:00` : soloMes ? `${iso}-01T12:00:00` : iso);
  return isNaN(d.getTime()) ? null : d;
}

const mismoAnio = (d: Date) => d.getFullYear() === new Date().getFullYear();

/** "1 sep" (con año si no es el actual). Hoy → "hoy". */
export function diaCorto(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  if (isToday(d)) return 'hoy';
  return format(d, mismoAnio(d) ? 'd MMM' : 'd MMM yyyy', { locale: es });
}

/** "1 sep" sin "hoy" (vencimientos, certificados). */
export function fechaCorta(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  return format(d, mismoAnio(d) ? 'd MMM' : 'd MMM yyyy', { locale: es });
}

/** "14 ago 2027": siempre con año (vencimientos futuros). */
export function fechaConAnio(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  return format(d, 'd MMM yyyy', { locale: es });
}

/** Clave de agrupación por mes: "2026-09". '' si la fecha es inválida. */
export function claveMes(iso: string | null | undefined): string {
  const d = aFecha(iso);
  return d ? format(d, 'yyyy-MM') : '';
}

/** Título de mes: "Septiembre" (o "Septiembre 2025" si no es este año). */
export function tituloMes(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return 'Sin fecha';
  const m = format(d, mismoAnio(d) ? 'LLLL' : 'LLLL yyyy', { locale: es });
  return m.charAt(0).toUpperCase() + m.slice(1);
}

/** Mes corto para ejes: "ago". */
export function mesEje(iso: string | null | undefined): string {
  const d = aFecha(iso);
  return d ? format(d, 'MMM', { locale: es }) : '';
}

/** Mes largo en minúscula: "agosto". */
export function mesLargo(iso: string | null | undefined): string {
  const d = aFecha(iso);
  return d ? format(d, 'LLLL', { locale: es }) : '';
}
