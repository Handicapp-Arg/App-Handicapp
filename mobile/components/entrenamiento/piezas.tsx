import { View, Text, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Star } from 'lucide-react-native';

import { PressableScale } from '../PressableScale';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';

/**
 * Piezas de las métricas de entrenamiento, compartidas por la carga del jinete
 * (`nuevo-entrenamiento`) y la edición desde el detalle del evento: mismos
 * nombres ("Trabajo", "Esfuerzo") y mismos controles en los dos lados.
 */

/** Trabajos fijos de una monta (se guardan en `discipline`). */
export const DISCIPLINAS = ['Paso', 'Trote', 'Galope', 'Salto', 'Doma'] as const;

/** Esfuerzo de 1 a 5 con estrellas (se guarda en `intensity`). Tocar la elegida la borra. */
export function EstrellasEsfuerzo({ valor, onChange, size = 28 }: { valor: number; onChange: (n: number) => void; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={st.estrellas}>
      {[1, 2, 3, 4, 5].map((n) => {
        const lleno = n <= valor;
        return (
          <Pressable
            key={n}
            onPress={() => { haptic.selection(); onChange(valor === n ? 0 : n); }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Esfuerzo ${n} de 5`}
            accessibilityState={{ selected: lleno }}
            style={st.estrella}
          >
            <Star size={size} color={lleno ? c.text : c.borderStrong} fill={lleno ? c.text : 'transparent'} strokeWidth={2} />
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Opción como botón grande: la elegida con borde y texto fuerte, sin marrón.
 * `compacta` la achica para listas (detalle del evento).
 */
export function Opcion({ label, sel, onPress, accesible, style, compacta }: {
  label: string; sel: boolean; onPress: () => void; accesible?: string; style?: StyleProp<ViewStyle>; compacta?: boolean;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      scaleTo={0.96}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: sel }}
      accessibilityLabel={accesible ?? label}
      style={[
        st.opcion,
        compacta && st.opcionCompacta,
        { backgroundColor: compacta ? c.surfaceAlt : c.surface, borderColor: sel ? c.text : 'transparent' },
        style,
      ]}
    >
      <Text
        style={[compacta ? st.opcionTextoCompacto : st.opcionTexto, { color: c.text, fontWeight: sel ? '700' : '600' }]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {label}
      </Text>
    </PressableScale>
  );
}

const st = StyleSheet.create({
  estrellas: { flexDirection: 'row', gap: 4 },
  estrella: { padding: 3 },
  opcion: { flex: 1, flexGrow: 1, height: 64, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  opcionCompacta: { height: 44, borderRadius: 12 },
  opcionTexto: { fontSize: 19, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4 },
  opcionTextoCompacto: { fontSize: 16, lineHeight: 21, fontWeight: '600' },
});
