import type { ThemeColors } from './theme';

/**
 * Colores FIJOS (no cambian con el modo claro/oscuro). Todo lo demás sale de
 * `useTheme().c` (lib/theme.tsx). Acá solo queda el blanco, que se usa para
 * texto e íconos SOBRE el tinte o sobre fotos, y el negro de los velos.
 */
export const colors = {
  white: '#FFFFFF',
  black: '#000000',
} as const;

export type EventTypeStyle = {
  /** Fondo suave para chips/badges. */
  bg: string;
  /** Texto/ícono sobre `bg`. */
  text: string;
  /** Color sólido del tile de categoría (ícono blanco encima). */
  solid: string;
  label: string;
};

/**
 * Categorías de evento con los colores del sistema iOS (SPEC "Nativo"):
 * Entrenamiento verde · Salud rosa · Gasto azul · Tarea/herraje naranja ·
 * Turno rojo · Nota gris · Carrera violeta · Aviso naranja.
 */
export function makeEventTypeColors(c: ThemeColors): Record<string, EventTypeStyle> {
  const s = c.sys;
  const soft = (hex: string) => hexAlpha(hex, c.isDark ? 0.22 : 0.14);
  const mk = (solid: string, text: string, label: string): EventTypeStyle => ({ bg: soft(solid), text, solid, label });
  return {
    salud:         mk(s.pink,   c.isDark ? s.pink : '#C9184A', 'Salud'),
    entrenamiento: mk(s.green,  c.success, 'Entrenamiento'),
    gasto:         mk(s.blue,   c.info, 'Gasto'),
    nota:          mk(s.gray,   c.textMuted, 'Nota'),
    carrera:       mk(s.purple, c.isDark ? s.purple : '#8E3BB5', 'Carrera'),
    tarea:         mk(s.orange, c.warning, 'Tarea'),
    aviso:         mk(s.orange, c.warning, 'Aviso'),
    turno:         mk(s.red,    c.danger, 'Turno'),
  };
}

/** `#RRGGBB` + alfa → `rgba(...)`. */
export function hexAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
