/**
 * Piezas chicas del equipo Campo: foto del caballo (cuadrado redondeado, la única
 * de la app), campana de avisos, barra superior, fila de tarea con tilde grande
 * y segmentado que admite "nada".
 * Todo con el kit Nativo y los tokens del tema.
 */
import { View, Text, StyleSheet, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bell } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { AppImage } from '../AppImage';
import { CheckCircle, CountBadge, GlassButton, HorseGlyph, ios, ui } from '../ui';
import { useTheme } from '../../lib/theme';
import { useNotifications } from '../../lib/notifications';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';

/**
 * Foto del caballo en cuadrado redondeado (radio ≈ 0,28 × lado), o el caballo
 * del sistema sobre gris si no hay foto. Es la única foto de caballo de la app:
 * las personas van en círculo (`Avatar`), los caballos acá.
 */
export function FotoCaballo({ uri, nombre, size, style }: { uri?: string | null; nombre?: string | null; size: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ width: size, height: size, borderRadius: Math.round(size * 0.28), overflow: 'hidden', backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }, style]}>
      {uri
        ? <AppImage source={{ uri }} transition={150} style={StyleSheet.absoluteFill} accessibilityLabel={nombre ? `Foto de ${nombre}` : 'Foto del caballo'} />
        : <HorseGlyph size={size * 0.5} color={c.textFaint} />}
    </View>
  );
}

/**
 * Campana de avisos de vidrio con el contador sin leer → /notificaciones. La
 * única de la app: la usan el inicio (`HoyBarra`) y las pantallas de campo.
 * `navigate` (no `push`): un toque doble no apila Avisos dos veces.
 */
export function CampanaAvisos({ onPhoto }: { onPhoto?: boolean }) {
  const router = useRouter();
  const { c } = useTheme();
  const { unread } = useNotifications();
  return (
    <View>
      <GlassButton
        onPress={() => nav.abrir(router, Routes.notificaciones)}
        accessibilityLabel={unread ? `Avisos, ${unread} sin leer` : 'Avisos'}
        onPhoto={onPhoto}
      >
        <Bell size={20} color={onPhoto ? '#000' : c.text} fill={onPhoto ? '#000' : c.text} strokeWidth={2} />
      </GlassButton>
      <CountBadge count={unread} style={{ position: 'absolute', top: -3, right: -3 }} />
    </View>
  );
}

/** Barra de las raíces de pestaña de campo: botones de vidrio arriba a la derecha. */
export function BarraCampo({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: ui.inset, height: insets.top + 6 + ui.glassButton, flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
      {children}
    </View>
  );
}

/**
 * Fila de tarea de la rutina: tilde de 40, título 20, "Ramón · 7:40" abajo.
 * Alto 72 para tocar con guantes. Toda la fila es el blanco del toque.
 */
export function FilaTarea({ titulo, hecha, detalle, onPress, bloqueada }: {
  titulo: string; hecha: boolean; detalle?: string; onPress: () => void; bloqueada?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={bloqueada}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: hecha, disabled: !!bloqueada }}
      accessibilityLabel={`${titulo}${hecha ? ', hecha' : ', sin hacer'}${detalle ? `, ${detalle}` : ''}`}
      style={({ pressed }) => [st.fila, pressed && { backgroundColor: c.surfaceAlt }]}
    >
      <View style={{ opacity: bloqueada && !hecha ? 0.55 : 1 }}>
        <CheckCircle done={hecha} size={40} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[st.filaTitulo, { color: c.text }]} numberOfLines={1}>{titulo}</Text>
        {detalle ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }]} numberOfLines={1}>{detalle}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Sangría del separador de FilaTarea: 16 + tilde 40 + 16. */
export const SANGRIA_TAREA = 72;

/**
 * Segmentado con la misma pinta que el del kit, pero que admite "ninguno"
 * (campo opcional): tocar el elegido lo deselecciona.
 */
export function SegmentadoOpcional<T extends string>({ opciones, valor, onChange, style }: {
  opciones: readonly T[]; valor: T | null; onChange: (v: T | null) => void; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <View style={[st.segTrack, { backgroundColor: c.surfaceAlt }, style]} accessibilityRole="radiogroup">
      {opciones.map((o) => {
        const sel = o === valor;
        return (
          <Pressable
            key={o}
            onPress={() => { haptic.selection(); onChange(sel ? null : o); }}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={o}
            style={[st.segItem, sel && [st.segThumb, { backgroundColor: c.isDark ? c.borderStrong : c.surface }]]}
          >
            <Text style={[st.segText, { color: c.text, fontWeight: sel ? '600' : '500' }]} numberOfLines={1}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 72, paddingVertical: 12, paddingHorizontal: 16 },
  filaTitulo: { fontSize: 20, lineHeight: 25, fontWeight: '500', letterSpacing: -0.4 },
  segTrack: { flexDirection: 'row', borderRadius: 999, padding: 2, height: 40, alignItems: 'center' },
  segItem: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', borderRadius: 999, paddingHorizontal: 4 },
  segThumb: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 2 },
  segText: { fontSize: 15 },
});
