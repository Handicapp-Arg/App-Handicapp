import { View, Text, TextInput, Pressable, StyleSheet, type TextInputProps } from 'react-native';
import { ChevronsUpDown, ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { ios, ui } from '../ui';

/**
 * Campos de formulario dentro de una lista agrupada (como Ajustes de iOS):
 * alto 52, etiqueta 17 a la izquierda y el valor a la derecha.
 * Van como hijos de `Section`.
 */

/** Campo de texto. Sin `label`, el input ocupa toda la fila (placeholder gris). */
export function CampoTexto({ label, ...input }: { label?: string } & TextInputProps) {
  const { c } = useTheme();
  return (
    <View style={st.row}>
      {label ? <Text style={[ios.body, { color: c.text }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={c.textFaint}
        {...input}
        style={[ios.body, st.input, { color: c.text, textAlign: label ? 'right' : 'left' }, input.style]}
        accessibilityLabel={label ?? input.placeholder}
      />
    </View>
  );
}

/** Campo que se elige de una lista (abre un menú). Valor gris con ⌃⌄. */
export function CampoElegir({ label, valor, placeholder, onPress, navega }: {
  label: string;
  valor?: string | null;
  placeholder?: string;
  onPress: () => void;
  /** Muestra chevron de navegación (›) en vez de ⌃⌄. */
  navega?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${valor ?? placeholder ?? 'sin elegir'}`}
      style={({ pressed }) => [st.row, pressed && { backgroundColor: c.isDark ? '#2C2C2E' : '#E5E5EA' }]}
    >
      <Text style={[ios.body, { color: c.text }]}>{label}</Text>
      <View style={st.valor}>
        <Text style={[ios.body, { color: valor ? c.text : c.textMuted, flexShrink: 1 }]} numberOfLines={1}>
          {valor || placeholder}
        </Text>
        {navega
          ? <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
          : <ChevronsUpDown size={15} color={c.textMuted} strokeWidth={2.2} />}
      </View>
    </Pressable>
  );
}

/**
 * Control segmentado que admite "nada elegido" (el `Segmented` del kit siempre
 * marca uno). Misma pista gris radio 999 alto 36 y el elegido en blanco.
 */
export function SegmentoOpcional<T extends string>({ opciones, valor, onChange }: {
  opciones: readonly { value: T; label: string }[];
  valor: T | '';
  onChange: (v: T) => void;
}) {
  const { c } = useTheme();
  return (
    <View style={[st.segTrack, { backgroundColor: c.surfaceAlt }]} accessibilityRole="tablist">
      {opciones.map((o) => {
        const sel = o.value === valor;
        return (
          <Pressable
            key={o.value}
            onPress={() => { if (!sel) { haptic.selection(); onChange(o.value); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            style={[st.segItem, sel && [st.segSel, { backgroundColor: c.isDark ? '#636366' : '#FFFFFF' }]]}
          >
            <Text style={{ fontSize: 14, color: c.text, fontWeight: sel ? '600' : '500' }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  segTrack: { flexDirection: 'row', height: 36, borderRadius: 999, padding: 2 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  segSel: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 2 },
  row: {
    flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin,
    paddingHorizontal: 16, paddingVertical: 8, gap: 12,
  },
  input: { flex: 1, paddingVertical: 6, minHeight: 36 },
  valor: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, minWidth: 0 },
});
