import { View, Text, TextInput, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { QrCode, Search, X } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { PressableScale } from '../PressableScale';
import { ui } from '../ui';

/** Alto del botón de escanear y del buscador: se tocan con guantes. */
export const ACCESO_BOTON = 64;
export const ACCESO_BUSCADOR = 56;

/**
 * Llegar rápido a un caballo: lo primero de la lista en todos los roles que
 * trabajan en el campo. Un botón enorme para escanear el QR y un buscador
 * grande por nombre o número (en la manga los caballos pasan en cualquier
 * orden, nunca en el de la lista).
 */
export function AccesoRapido({ valor, onChange, placeholder = 'Nombre o número', escanear = true, style }: {
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  /** `false` deja solo el buscador. */
  escanear?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const router = useRouter();
  return (
    <View style={[st.caja, style]}>
      {escanear ? (
        <PressableScale
          scaleTo={0.97}
          onPress={() => { haptic.medium(); nav.push(router, Routes.escanear); }}
          accessibilityRole="button"
          accessibilityLabel="Escanear QR de un caballo"
          style={[st.boton, { backgroundColor: c.brand }]}
        >
          <QrCode size={28} color={c.onBrand} strokeWidth={2.2} />
          <Text style={[st.botonTexto, { color: c.onBrand }]} numberOfLines={1}>Escanear QR</Text>
        </PressableScale>
      ) : null}

      <View style={[st.buscador, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Search size={24} color={c.textMuted} strokeWidth={2.2} />
        <TextInput
          value={valor}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={c.textFaint}
          style={[st.input, { color: c.text }]}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          accessibilityLabel={`Buscar caballo: ${placeholder.toLowerCase()}`}
        />
        {valor ? (
          <Pressable
            onPress={() => { haptic.light(); onChange(''); }}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel="Borrar búsqueda"
            style={[st.borrar, { backgroundColor: c.surfaceAlt }]}
          >
            <X size={18} color={c.text} strokeWidth={2.6} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  caja: { paddingHorizontal: ui.inset, gap: 10 },
  boton: {
    height: ACCESO_BOTON, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12,
  },
  botonTexto: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4 },
  buscador: {
    height: ACCESO_BUSCADOR, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingLeft: 16, paddingRight: 10, borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, height: '100%', fontSize: 19, letterSpacing: -0.3, paddingVertical: 0 },
  borrar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
