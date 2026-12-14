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
  if (isNaN(d.getTime())) return null;
  // Un timestamp 0 (o casi) es un "sin fecha" del servidor: nunca mostrar
  // "31 dic 1969". Nada real de la app (eventos, turnos, vencimientos) es tan viejo.
  if (d.getFullYear() < 1971) return null;
  return d;
}

/** ¿El valor es una fecha real (no nula, válida, no época 0)? */
export function esFechaReal(iso: string | null | undefined): boolean {
  return aFecha(iso) != null;
}

/** "1 sep" (con año si no es el actual: "1 sep 2025"). */
export function diaCorto(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  const mismoAnio = d.getFullYear() === new Date().getFullYear();
  return format(d, mismoAnio ? 'd MMM' : 'd MMM yyyy', { locale: es });
}

/** "Hoy", "Ayer" o "12 dic" (con año si no es el actual): fecha de las filas de actividad. */
export function diaRelativo(iso: string | null | undefined): string {
  const d = aFecha(iso);
  if (!d) return '';
  const hoy = new Date();
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  const mismoDia = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mismoDia(d, hoy)) return 'Hoy';
  if (mismoDia(d, ayer)) return 'Ayer';
  return diaCorto(iso);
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
