import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from '../styles/tokens';

/**
 * Medidas de la barra flotante de pestañas (`app/(tabs)/_layout.tsx`).
 *
 * Viven acá y no en el layout para que cualquier pantalla con la barra
 * visible reserve EXACTAMENTE lo que la barra ocupa, sin adivinar. Antes cada
 * raíz de pestaña ponía un número fijo (80, 120, 140) sin sumar el inset del
 * iPhone: en el listado de caballos la última tarjeta quedaba tapada y en
 * otras ocho pantallas sobraban 12 píxeles de aire.
 */
export const BARRA_ALTO = 64;
/** Aire entre la barra y el borde inferior (o el inset de gestos). */
export const BARRA_MARGEN = 10;

/**
 * Cuánto tiene que dejar libre abajo una pantalla con la barra visible para
 * que el último ítem se pueda ver entero por encima de ella.
 */
export function usePieConBarra(): number {
  const insets = useSafeAreaInsets();
  return insets.bottom + BARRA_MARGEN + BARRA_ALTO + space[6];
}
