import type { ThemeColors } from '../../lib/theme';

/**
 * Color de cada tipo de turno (colores del sistema, como las categorías de
 * evento). Fuente única: tile del formulario, barrita de la Agenda, la agenda
 * de campo y los turnos de Hoy.
 */
export const colorDeTurno = (tipo: string, c: ThemeColors): string => ({
  veterinario: c.sys.pink,
  vacuna: c.sys.pink,
  desparasitacion: c.sys.teal,
  herrador: c.sys.orange,
  entrenamiento: c.sys.green,
  competencia: c.sys.indigo,
} as Record<string, string>)[tipo] ?? c.sys.gray;
