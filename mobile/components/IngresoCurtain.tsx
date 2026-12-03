import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence,
  Easing, runOnJS,
} from 'react-native-reanimated';
import { AppIcon } from './auth-dark';
import { ios } from './ui/type';
import { useTheme } from '../lib/theme';

/**
 * Cortina de ingreso: el logo girando vive POR ENCIMA de la navegación, así el
 * cambio login → Home ocurre por debajo y la cortina se desvanece revelando la
 * app ya acomodada. Sin esto, el overlay moría con la pantalla de login y la
 * entrada era un corte seco.
 */
let listener: ((visible: boolean) => void) | null = null;

export function mostrarCortina() { listener?.(true); }
export function ocultarCortina() { listener?.(false); }

export function IngresoCurtain() {
  const { c } = useTheme();
  const [montada, setMontada] = useState(false);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    listener = (visible) => {
      if (visible) {
        setMontada(true);
        opacity.value = withTiming(1, { duration: 180 });
        scale.value = withRepeat(
          withSequence(
            withTiming(1.06, { duration: 620, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 620, easing: Easing.inOut(Easing.quad) }),
          ),
          -1,
        );
      } else {
        // Desvanecer suave revelando lo que ya está debajo (el Home).
        opacity.value = withTiming(0, { duration: 520, easing: Easing.out(Easing.quad) }, (fin) => {
          if (fin) runOnJS(setMontada)(false);
        });
      }
    };
    return () => { listener = null; };
  }, []);

  const rootStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const logoStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
    ],
  }));

  if (!montada) return null;

  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        rootStyle,
        { backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
      ]}
      pointerEvents="auto"
    >
      <Animated.View style={logoStyle}>
        <AppIcon size={96} />
      </Animated.View>
      <Text style={[ios.title2, { color: c.text, marginTop: 20 }]} accessibilityElementsHidden>HandicApp</Text>
    </Animated.View>
  );
}
