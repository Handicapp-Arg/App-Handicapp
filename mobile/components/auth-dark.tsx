import { useEffect } from 'react';
import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withRepeat, withSequence, withTiming, Easing,
} from 'react-native-reanimated';
import { HorseshoeH } from './icons/equine';
import { GlassButton } from './ui';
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
  brand: '#34C98A',
  brandSolid: '#0B7350',
  danger: '#FF6961',
  dangerBg: 'rgba(255,69,58,0.18)',
  success: '#30D158',
  successBg: 'rgba(48,209,88,0.18)',
} as const;

/**
 * Degradé del ÍCONO de la app (SPEC: squircle 160° #138A61 → #07553B). Es un
 * asset de marca, como una foto: no cambia con el tema.
 */
const ICONO_DEGRADE = ['#138A61', '#07553B'] as const;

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
/** @deprecated usar `AuthBackground` (el acceso ya sigue el tema del iPhone). */
export const AuthDarkBackground = AuthBackground;

/** Ícono de la app: squircle con degradé verde e isotipo blanco al 62 %. */
export function AppIcon({ size = 96, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{
      width: size, height: size, borderRadius: size * 0.225, overflow: 'hidden',
      shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 18,
    }, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient
        colors={ICONO_DEGRADE}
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
export function AuthBackBar({ fallback = '/(auth)/login' }: { fallback?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  return (
    <View style={{ paddingTop: insets.top + 4, paddingHorizontal: 16, height: insets.top + 52, justifyContent: 'center' }}>
      <GlassButton
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as never))}
        accessibilityLabel="Volver"
      >
        <ChevronLeft size={24} color={c.text} strokeWidth={2.4} style={{ marginLeft: -2 }} />
      </GlassButton>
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
