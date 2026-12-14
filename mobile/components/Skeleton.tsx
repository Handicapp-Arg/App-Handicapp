import { useEffect, useMemo } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle, withRepeat, withTiming, interpolate, Easing,
  makeMutable, cancelAnimation,
} from 'react-native-reanimated';
import { useTheme, type ThemeColors } from '../lib/theme';
import { radius } from '../styles/tokens';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

/* ─── Un solo reloj para TODOS los esqueletos ───
   Antes cada bloque abría su propia animación infinita. Una pantalla como la
   ficha del caballo monta ~15 esqueletos, y eso eran 15 animaciones en bucle
   corriendo justo mientras el stack hace su transición de entrada: el hilo de
   UI se llena de timers y la navegación se siente pesada.

   Ahora el progreso es UNO solo, a nivel de módulo (`makeMutable` funciona
   fuera de un componente), y cada bloque solo lo LEE en su `useAnimatedStyle`.
   Leer un shared value es gratis; lo caro era animarlo N veces. Visualmente es
   idéntico: los bloques ya arrancaban juntos, así que el brillo se veía
   sincronizado igual. */
const shimmerProgress = makeMutable(0);
/** Cuántos esqueletos hay vivos: cuando no queda ninguno, se apaga el reloj. */
let vivos = 0;

function encenderShimmer() {
  vivos += 1;
  if (vivos > 1) return; // ya está corriendo
  shimmerProgress.value = 0;
  shimmerProgress.value = withRepeat(
    withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
    -1,
    false,
  );
}

function apagarShimmer() {
  vivos = Math.max(0, vivos - 1);
  // Sin esqueletos en pantalla no tiene sentido seguir animando en el hilo de UI.
  if (vivos === 0) cancelAnimation(shimmerProgress);
}

/** Bloque de carga con una pulsación suave, estilo iOS. */
export function Skeleton({ width = '100%', height = 16, borderRadius = radius.sm, style }: SkeletonProps) {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);

  useEffect(() => {
    encenderShimmer();
    return apagarShimmer;
  }, []);

  // Pulsación suave de opacidad (como iOS), en vez de un brillo que cruza:
  // con el fondo gris translúcido no titila ni en claro ni en oscuro.
  const pulso = useAnimatedStyle(() => ({
    opacity: interpolate(shimmerProgress.value, [0, 0.5, 1], [1, 0.5, 1]),
  }));

  return (
    <Animated.View style={[s.base, { width: width as any, height, borderRadius }, pulso, style]} />
  );
}

/** Skeleton para una fila de lista genérica (avatar + 2 líneas) */
export function ListRowSkeleton() {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  return (
    <View style={s.listRow}>
      <Skeleton width={44} height={44} borderRadius={radius.full} />
      <View style={{ flex: 1, gap: 6 }}>
        <Skeleton height={13} width="60%" />
        <Skeleton height={11} width="38%" />
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  base: { backgroundColor: c.surfaceAlt, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: c.surface, marginBottom: 8, borderRadius: radius.lg },
});
