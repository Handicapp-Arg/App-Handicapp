import { forwardRef, type ReactNode } from 'react';
import { View, Text, TextInput, StyleSheet, type TextInputProps } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { Row } from '../ui';
import { ios, ui } from '../ui/type';

/**
 * Campo dentro de una lista agrupada (como Ajustes de iOS): etiqueta 17 a la
 * izquierda y el valor editable a la derecha, alto 52. Sin etiqueta, el
 * placeholder ocupa toda la fila.
 */
export const CampoFila = forwardRef<TextInput, TextInputProps & {
  label?: string;
  /** Ancho de la columna de la etiqueta (para alinear varias filas). */
  labelWidth?: number;
  /** Elemento al final (ojo de la contraseña, botón). */
  right?: ReactNode;
  /** Texto del valor alineado a la derecha (formularios de datos). */
  alignRight?: boolean;
}>(function CampoFila({ label, labelWidth = 104, right, alignRight, style, ...props }, ref) {
  const { c } = useTheme();
  return (
    <View style={st.row}>
      {label ? <Text style={[ios.body, { color: c.text, width: labelWidth }]} numberOfLines={1}>{label}</Text> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={c.textFaint}
        selectionColor={c.brand}
        accessibilityLabel={label ?? props.placeholder}
        {...props}
        style={[ios.body, st.input, { color: c.text, textAlign: alignRight ? 'right' : 'left' }, style]}
      />
      {right}
    </View>
  );
});

/** Opción elegible dentro de una lista agrupada: tilde en tinte a la derecha. */
export function OpcionFila({ title, subtitle, selected, onPress, left }: {
  title: string; subtitle?: string; selected: boolean; onPress: () => void; left?: ReactNode;
}) {
  const { c } = useTheme();
  return (
    <Row
      title={title}
      subtitle={subtitle}
      left={left}
      onPress={onPress}
      right={selected ? <Check size={20} color={c.brand} strokeWidth={2.8} /> : <View style={{ width: 20 }} />}
      accessibilityLabel={`${title}${selected ? ', elegido' : ''}`}
    />
  );
}

/** Grupo blanco radio 26 (lista agrupada) para usar dentro de hojas, sin margen propio. */
export function Grupo({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[{ backgroundColor: c.surface, borderRadius: ui.groupRadius, overflow: 'hidden' }, style]}>{children}</View>;
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16, gap: 8 },
  input: { flex: 1, paddingVertical: 14, minHeight: ui.rowMin },
});
