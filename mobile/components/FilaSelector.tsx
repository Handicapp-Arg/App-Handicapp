import { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';
import { ios, ui } from './ui/type';

/**
 * Fila de selección nativa, patrón Ajustes de iOS: label a la izquierda,
 * valor elegido (o placeholder) + chevron a la derecha. Al tocarla se abre
 * la hoja de opciones que corresponda. Reemplaza a las burbujas/chips de
 * selección de los formularios.
 */
export function FilaSelector({
  label, valor, placeholder = 'Elegir', onPress, primera,
}: {
  label: string;
  valor?: string;
  placeholder?: string;
  onPress: () => void;
  /** La primera fila del grupo no dibuja línea superior. */
  primera?: boolean;
}) {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  return (
    <Pressable
      style={({ pressed }) => [s.row, !primera && s.borde, pressed && { opacity: 0.6 }]}
      onPress={() => { haptic.selection(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${valor ?? placeholder}`}
    >
      <Text style={s.label}>{label}</Text>
      <View style={s.valorWrap}>
        <Text style={[s.valor, !valor && s.placeholder]} numberOfLines={1}>
          {valor ?? placeholder}
        </Text>
        <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
      </View>
    </Pressable>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minHeight: ui.rowMin, gap: 12,
  },
  borde: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },
  label: { ...ios.body, color: c.text },
  valorWrap: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  valor: { ...ios.body, color: c.textMuted, flexShrink: 1 },
  placeholder: { color: c.textFaint },
});
