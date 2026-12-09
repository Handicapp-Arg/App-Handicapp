import { Text, StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { useTheme } from '../../lib/theme';
import { hora } from '../../lib/fechas';

/**
 * Hora de un turno en la columna izquierda de una fila ("08:30").
 * Una sola pieza para todas las listas de turnos (Agenda, Hoy, Agenda de
 * campo): ancho fijo, 15 pt semibold con números tabulares, siempre en una
 * línea. Si el texto del sistema está agrandado, se achica en vez de
 * partirse en dos renglones ("10:3" / "0").
 */
export function HoraTurno({ iso, apagada, style }: {
  iso: string;
  /** Turno completado: en gris. */
  apagada?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  const { c } = useTheme();
  return (
    <Text
      style={[st.hora, { color: apagada ? c.textMuted : c.text }, style]}
      numberOfLines={1}
      adjustsFontSizeToFit
      minimumFontScale={0.7}
      maxFontSizeMultiplier={1.3}
    >
      {hora(iso)}
    </Text>
  );
}

/** Ancho de la columna de la hora (para alinear separadores). */
export const ANCHO_HORA = 50;

const st = StyleSheet.create({
  hora: {
    width: ANCHO_HORA,
    flexShrink: 0,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
