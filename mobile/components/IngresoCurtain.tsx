import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence,
  Easing, runOnJS, cancelAnimation, withDelay,
} from 'react-native-reanimated';
import { HorseshoeH } from './icons/equine';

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
  const [montada, setMontada] = useState(false);
  // Mientras se desvanece ya no frena los toques: la app de abajo responde
  // desde que empieza la salida, no medio segundo después.
  const [saliendo, setSaliendo] = useState(false);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    listener = (visible) => {
      if (visible) {
        setSaliendo(false);
        setMontada(true);
        scale.value = 1;
        opacity.value = withTiming(1, { duration: 180 });
        scale.value = withRepeat(
          withSequence(
            withTiming(1.06, { duration: 620, easing: Easing.inOut(Easing.quad) }),
            withTiming(1, { duration: 620, easing: Easing.inOut(Easing.quad) }),
          ),
          -1,
        );
      } else {
        // Salida: el isotipo se abre hacia la cámara mientras el negro se
        // desvanece, y el Inicio (ya acomodado debajo) queda a la vista.
        setSaliendo(true);
        cancelAnimation(scale);
        scale.value = withTiming(2.4, { duration: 560, easing: Easing.in(Easing.cubic) });
        opacity.value = withDelay(120, withTiming(0, { duration: 440, easing: Easing.out(Easing.quad) }, (fin) => {
          if (fin) runOnJS(setMontada)(false);
        }));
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
        { backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
      ]}
      pointerEvents={saliendo ? 'none' : 'auto'}
    >
      <Animated.View style={logoStyle}>
        <HorseshoeH size={136} color="#FFFFFF" />
      </Animated.View>
    </Animated.View>
  );
}
