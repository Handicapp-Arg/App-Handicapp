/**
 * Fechas "en hora del usuario".
 *
 * El proceso corre en UTC (en el VPS y en Render). Sin fijar la zona, todo lo
 * que sea "hoy", "mañana" o "a las 22:00" habla en hora del servidor: un turno
 * el martes a las 22:00 se guarda como miércoles 01:00 UTC y el aviso decía
 * "mañana a las 01:00" cuando en realidad era "hoy a las 22:00". Lo mismo le
 * pasaba al contador de actividad del dashboard después de la medianoche UTC.
 *
 * Acá vive la única definición de la zona y las conversiones que dependen de
 * ella, para que agenda y dashboard no puedan desfasarse entre sí.
 */
export const ZONA_AR = 'America/Argentina/Buenos_Aires';

/** El día calendario (YYYY-MM-DD) que esa fecha tiene EN ARGENTINA. */
export function diaEnZona(d: Date, zona: string = ZONA_AR): string {
  // 'en-CA' da ISO (YYYY-MM-DD), que se compara y se resta como texto.
  return d.toLocaleDateString('en-CA', { timeZone: zona });
}

/** "hoy", "mañana" o "el 14 de octubre", según la distancia desde `ahora`. */
export function cuandoEs(fecha: Date, ahora: Date, zona: string = ZONA_AR): string {
  const diaFecha = diaEnZona(fecha, zona);
  const diaHoy = diaEnZona(ahora, zona);
  if (diaFecha <= diaHoy) return 'hoy';

  const manana = new Date(ahora.getTime() + 86400000);
  if (diaFecha === diaEnZona(manana, zona)) return 'mañana';

  return `el ${fecha.toLocaleDateString('es-AR', { timeZone: zona, day: 'numeric', month: 'long' })}`;
}

/** Suma días a una fecha YYYY-MM-DD sin pasar por la zona del servidor. */
export function sumarDiasISO(dia: string, dias: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Días calendario entre dos fechas YYYY-MM-DD (b - a). */
export function diasEntre(a: string, b: string): number {
  const ms = (x: string) => {
    const [y, m, d] = x.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}
