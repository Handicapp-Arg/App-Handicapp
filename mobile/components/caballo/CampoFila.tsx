import { forwardRef } from 'react';
import { View, Text, TextInput, StyleSheet, type TextInputProps } from 'react-native';
import { useTheme } from '../../lib/theme';
import { ios, ui } from '../ui';

/**
 * Campo de formulario dentro de una lista agrupada (como Ajustes de iOS):
 * etiqueta 17 a la izquierda y el texto alineado a la derecha, alto 52.
 * Sin `label`, el campo ocupa toda la fila (placeholder a la izquierda).
 */
export const CampoFila = forwardRef<TextInput, Omit<TextInputProps, 'style' | 'onChangeText' | 'onChange'> & {
  label?: string;
  value: string;
  onChange: (v: string) => void;
}>(function CampoFila({ label, value, onChange, placeholder, autoCapitalize = 'sentences', ...rest }, ref) {
  const { c } = useTheme();
  return (
    <View style={st.fila}>
      {label ? <Text style={[ios.body, { color: c.text }]} numberOfLines={1}>{label}</Text> : null}
      <TextInput
        ref={ref}
        style={[ios.body, st.input, { color: c.text, textAlign: label ? 'right' : 'left' }]}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        autoCapitalize={autoCapitalize}
        accessibilityLabel={label ?? placeholder}
        {...rest}
      />
    </View>
  );
});

const st = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16, gap: 12 },
  input: { flex: 1, paddingVertical: 14 },
});
