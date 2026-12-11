import type { TextStyle } from 'react-native';

/**
 * Escala tipográfica de iOS (SPEC "Nativo"). En iOS es SF Pro del sistema.
 * Usar estos estilos en vez de tamaños sueltos.
 */
export const ios = {
  /** Título de pantalla: Archivo extra negrita (la tipografía de marca). */
  largeTitle: { fontFamily: 'Archivo_800ExtraBold', fontSize: 34, lineHeight: 41, letterSpacing: -1.1 } as TextStyle,
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6 } as TextStyle,
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.44 } as TextStyle,
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.4 } as TextStyle,
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.41 } as TextStyle,
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.41 } as TextStyle,
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400', letterSpacing: -0.32 } as TextStyle,
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400', letterSpacing: -0.24 } as TextStyle,
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: -0.08 } as TextStyle,
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' } as TextStyle,
  /** Números grandes (contadores): 34/38, tabulares. */
  bigNumber: { fontSize: 34, lineHeight: 38, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] } as TextStyle,
} as const;

/** Medidas comunes del sistema Nativo. */
export const ui = {
  /** Margen lateral de listas agrupadas inset. */
  inset: 16,
  /** Radio de listas agrupadas y tarjetas. */
  groupRadius: 26,
  /** Alto mínimo de fila (52) y con subtítulo (~66). */
  rowMin: 52,
  rowMinSub: 66,
  /** Filas de campo (peón/jinete): 64-76. */
  rowField: 72,
  /** Tile de ícono de categoría. */
  tile: 30,
  /** Botón circular de vidrio. */
  glassButton: 44,
  /** Botón principal. */
  button: 52,
} as const;
