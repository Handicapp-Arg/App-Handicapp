import { format } from 'date-fns';
import { es } from 'date-fns/locale';

/**
 * Formatos cortos que piden los renders "Nativo" y que `lib/fechas` todavía no
 * tiene ("1 sep", "Lunes 31 ago 2026"). Mismo criterio que `lib/fechas`:
 * fecha sola anclada al mediodía y '' ante una fecha inválida (nunca
 * "Invalid Date"). Si se suman a `lib/fechas`, este archivo se borra.
 */
function aFecha(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const soloFecha = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  const d = new Date(soloFecha ? `${iso}T12:00:00` : iso);
  return isNaN(d.getTime()) ? null : d;
}

/** "1 sep" (con año si no es el actual: "1 sep 2025"). */
export function diaCorto(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  const mismoAnio = d.getFullYear() === new Date().getFullYear();
  return format(d, mismoAnio ? 'd MMM' : 'd MMM yyyy', { locale: es });
}

/** "Lunes 31 ago 2026". */
export function diaCompleto(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  return mayuscula(format(d, 'EEEE d MMM yyyy', { locale: es }));
}

/** "3 dic 2026" (selector de fecha de la hoja). */
export function diaConAnio(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  return format(d, 'd MMM yyyy', { locale: es });
}

/** "Septiembre" (encabezado de grupo por mes) y su clave "2026-09". */
export function mesDe(iso: string | null | undefined): { clave: string; label: string } {
  const d = aFecha(iso);
  if (!d) return { clave: 'sin-fecha', label: 'Sin fecha' };
  const mismoAnio = d.getFullYear() === new Date().getFullYear();
  return {
    clave: format(d, 'yyyy-MM'),
    label: mayuscula(format(d, mismoAnio ? 'MMMM' : 'MMMM yyyy', { locale: es })),
  };
}

/** "dic" (mes corto en curso, para "Gasto · dic"). */
export function mesCortoActual(): string {
  return format(new Date(), 'MMM', { locale: es });
}

/** "diciembre" (mes en curso). */
export function mesLargoActual(): string {
  return format(new Date(), 'MMMM', { locale: es });
}

/** "JUE" y "3" para el mini calendario de la agenda. */
export function hojaCalendario(d: Date = new Date()): { dia: string; numero: string } {
  return {
    dia: format(d, 'EEE', { locale: es }).replace('.', '').toUpperCase(),
    numero: format(d, 'd'),
  };
}

export function mayuscula(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
