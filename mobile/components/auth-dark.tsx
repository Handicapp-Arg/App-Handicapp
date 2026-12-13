import { useEffect, useState, forwardRef, type ReactNode } from 'react';
import {
  View, Text, TextInput, StyleSheet, ActivityIndicator, Pressable,
  type StyleProp, type ViewStyle, type TextStyle, type TextInputProps,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ArrowRight } from 'lucide-react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, Easing,
} from 'react-native-reanimated';
import { HorseshoeH } from './icons/equine';
import { PressableScale } from './PressableScale';
import { haptic } from '../lib/haptics';
import { ios } from './ui/type';
import { useTheme } from '../lib/theme';
import { abrirLegal } from '../lib/legal';

/**
 * Piezas de las pantallas de ACCESO (ingresar, registro, recuperar) en el
 * sistema Nativo: fondo agrupado del sistema, claro u oscuro según el iPhone
 * (sin selector), ícono de la app y pie legal.
 *
 * El nombre del archivo queda por compatibilidad: antes el acceso era siempre
 * oscuro de marca. `AUTH_DARK` sigue existiendo solo para pantallas de cámara
 * (escáner), que viven sobre la imagen y no siguen el tema.
 */
export const AUTH_DARK = {
  bg: '#000000',
  surface: '#1C1C1E',
  text: '#FFFFFF',
  textMuted: '#98989F',
  textFaint: '#8D8D93',
  field: 'rgba(255,255,255,0.07)',
  fieldFocus: 'rgba(255,255,255,0.11)',
  brand: '#FFFFFF',
  brandSolid: '#0B0B0C',
  danger: '#FF6961',
  dangerBg: 'rgba(255,69,58,0.18)',
  success: '#30D158',
  successBg: 'rgba(48,209,88,0.18)',
} as const;

/**
 * Degradé del ÍCONO de la app (1A · negro grafito, 160°). Es un asset de
 * marca, como una foto: no cambia con el tema.
 */
const ICONO_DEGRADE = ['#3C3C42', '#151517', '#050506'] as const;
const ICONO_PASOS = [0, 0.46, 1] as const;

/** Fondo de acceso: fondo agrupado del tema y barra de estado acorde. */
export function AuthBackground() {
  const { c, scheme } = useTheme();
  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />
    </>
  );
}

/** Ícono de la app: squircle negro grafito e isotipo blanco al 62 %. */
export function AppIcon({ size = 96, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{
      width: size, height: size, borderRadius: size * 0.225, overflow: 'hidden',
      shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 18,
    }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient
        colors={ICONO_DEGRADE}
        locations={ICONO_PASOS}
        start={{ x: 0.33, y: 0 }}
        end={{ x: 0.67, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: size * 0.225, alignItems: 'center', justifyContent: 'center' }]}
      >
        <HorseshoeH size={size * 0.62} color="#FFFFFF" />
      </LinearGradient>
    </View>
  );
}

/** Ícono de la app con respiración sutil (pulso de ~5 s, apenas perceptible). */
export function BrandMark({ size = 96 }: { size?: number }) {
  const scale = useSharedValue(1);
  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.03, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
        withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
  }, [scale]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={st}><AppIcon size={size} /></Animated.View>;
}

/**
 * Barra propia de las pantallas de acceso empujadas: botón atrás circular de
 * vidrio a la izquierda (el stack de acceso no usa header nativo).
 */
export function AuthBackBar({ fallback = '/(auth)/login', onBack }: { fallback?: string; onBack?: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Flecha sola, sin círculo de vidrio: sobre negro el vidrio dibujaba un aro blanco.
  return (
    <View style={{ paddingTop: insets.top + 4, paddingHorizontal: 12, height: insets.top + 52, justifyContent: 'center' }}>
      <Pressable
        onPress={() => {
          haptic.light();
          if (onBack) onBack();
          else if (router.canGoBack()) router.back();
          else router.replace(fallback as never);
        }}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Volver"
        style={({ pressed }) => ({ width: 44, height: 44, justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}
      >
        <ChevronLeft size={28} color="#FFFFFF" strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

/** "Al continuar aceptás los Términos y la Privacidad." con links reales. */
export function PieLegal({ prefijo = 'Al continuar aceptás los' }: { prefijo?: string }) {
  const { c } = useTheme();
  return (
    <Text style={[ios.footnote, { color: c.textMuted, textAlign: 'center' }]}>
      {prefijo}{' '}
      <Text style={{ color: c.text, fontWeight: '600' }} onPress={() => abrirLegal('terminos')} accessibilityRole="link">Términos</Text>
      {' '}y la{' '}
      <Text style={{ color: c.text, fontWeight: '600' }} onPress={() => abrirLegal('privacidad')} accessibilityRole="link">Privacidad</Text>.
    </Text>
  );
}

/* ───────────── Piezas del acceso 2026: negro pleno, Archivo, detalle marrón ───────────── */

/** Marrón claro de marca. En el acceso va SOLO como detalle (punto, línea, foco). */
export const MARRON = '#B8906C';

/** Título de marca: Archivo extra negrita, apretado. */
export const titulo = {
  hero: { fontFamily: 'Archivo_800ExtraBold', fontSize: 46, lineHeight: 48, letterSpacing: -1.6, color: '#FFFFFF' } as TextStyle,
  pantalla: { fontFamily: 'Archivo_800ExtraBold', fontSize: 32, lineHeight: 37, letterSpacing: -1, color: '#FFFFFF' } as TextStyle,
  marca: { fontFamily: 'Archivo_800ExtraBold', fontSize: 18, letterSpacing: -0.2, color: '#FFFFFF' } as TextStyle,
} as const;

/** Título de pantalla del acceso. Sin punto final ni color: el nombre quedó por los usos. */
export function TituloPunto({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text style={[titulo.pantalla, style]} accessibilityRole="header">
      {children}
    </Text>
  );
}

/** Botón principal del acceso: pastilla blanca con la flecha en un círculo negro. */
export function BotonAcceso({ title, onPress, loading, contorno, style }: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  /** Variante secundaria: solo contorno, sin flecha. */
  contorno?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <PressableScale
      scaleTo={0.97}
      onPress={() => { if (loading) return; haptic.light(); onPress(); }}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy: !!loading }}
      style={[acc.boton, contorno ? acc.botonContorno : acc.botonLleno, style]}
    >
      {loading ? <ActivityIndicator color={contorno ? '#FFFFFF' : '#000000'} style={{ flex: 1 }} /> : (
        <>
          <Text style={[acc.botonTexto, { color: contorno ? '#FFFFFF' : '#000000', textAlign: contorno ? 'center' : 'left' }]} numberOfLines={1}>{title}</Text>
          {contorno ? null : (
            <View style={acc.flecha}><ArrowRight size={20} color="#FFFFFF" strokeWidth={2.2} /></View>
          )}
        </>
      )}
    </PressableScale>
  );
}

/**
 * Campo del acceso: texto grande sobre una línea. El nombre del campo es el
 * placeholder (no se repite en una etiqueta); con foco, la línea pasa a blanco.
 */
export const CampoLinea = forwardRef<TextInput, TextInputProps & { nombre: string; right?: ReactNode }>(
  function CampoLinea({ nombre, right, onFocus, onBlur, style, ...props }, ref) {
    const [foco, setFoco] = useState(false);
    return (
      <View style={[acc.campo, { borderBottomColor: foco ? '#FFFFFF' : '#3A3A3C', borderBottomWidth: foco ? 2 : 1, paddingBottom: foco ? 15 : 16 }]}>
        <TextInput
          ref={ref}
          placeholder={nombre}
          accessibilityLabel={nombre}
          placeholderTextColor="#6E6E73"
          selectionColor="#FFFFFF"
          keyboardAppearance="dark"
          onFocus={(e) => { setFoco(true); onFocus?.(e); }}
          onBlur={(e) => { setFoco(false); onBlur?.(e); }}
          style={[acc.campoTexto, style]}
          {...props}
        />
        {right}
      </View>
    );
  },
);

/** Isotipo de fondo cortado por el borde derecho justo al medio: se ve medio escudo y media H. */
export function MarcaDeAgua() {
  return (
    <View pointerEvents="none" style={acc.marcaDeAgua} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <HorseshoeH size={580} color="rgba(255,255,255,0.1)" />
    </View>
  );
}

const acc = StyleSheet.create({
  boton: { height: 58, borderRadius: 999, flexDirection: 'row', alignItems: 'center' },
  botonLleno: { backgroundColor: '#FFFFFF', paddingLeft: 26, paddingRight: 9 },
  botonContorno: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', paddingHorizontal: 26 },
  botonTexto: { flex: 1, fontSize: 17, fontWeight: '600', letterSpacing: -0.41 },
  flecha: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  campo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 22 },
  campoTexto: { flex: 1, color: '#FFFFFF', fontSize: 21, fontWeight: '500', letterSpacing: -0.2, padding: 0 },
  marcaDeAgua: { position: 'absolute', right: -290, top: '46%', marginTop: -290 },
});
