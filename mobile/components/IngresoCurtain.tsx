import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming,
  Easing, runOnJS, cancelAnimation,
} from 'react-native-reanimated';
import { HorseshoeH } from './icons/equine';
import { MARRON } from './auth-dark';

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
  // Barra de carga: una línea marrón que se llena bajo el logo mientras entra.
  const barra = useSharedValue(0);

  useEffect(() => {
    listener = (visible) => {
      if (visible) {
        setSaliendo(false);
        setMontada(true);
        // Logo quieto: sin latido. El ingreso es un fundido, nada que salte.
        scale.value = 1;
        opacity.value = withTiming(1, { duration: 180 });
        barra.value = 0;
        barra.value = withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) });
      } else {
        // Salida: solo se desvanece el negro y queda el Inicio, ya acomodado debajo.
        setSaliendo(true);
        cancelAnimation(scale);
        scale.value = 1;
        opacity.value = withTiming(0, { duration: 320, easing: Easing.out(Easing.quad) }, (fin) => {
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

  const barraStyle = useAnimatedStyle(() => ({ width: 44 * barra.value }));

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
      <View style={{ width: 44, height: 2, marginTop: 26 }}>
        <Animated.View style={[{ height: 2, borderRadius: 2, backgroundColor: MARRON }, barraStyle]} />
      </View>
    </Animated.View>
  );
}
