import { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { TabActions } from '@react-navigation/native';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { hojaDelMas, pestanaDeRegreso } from '../../lib/pestanas';
import { useAccesoReproduccion } from '../../hooks/use-reproduccion';

/**
 * Tiempo para devolver la barra a la pestaña anterior. La barra nativa elige
 * el "+" por su cuenta y le avisa a JS después; si se la mueve en el mismo
 * instante, el cambio se pierde y queda el "+" marcado sobre una pantalla
 * vacía. Con la hoja ya subiendo, este rato no se ve.
 */
const REGRESO_MS = 350;

/**
 * Pestaña "+" de la barra nativa. No es una pantalla: al tocarla abre la hoja
 * de carga del rol (nuevo evento, nuevo entrenamiento o certificar) y, debajo
 * de la hoja, devuelve la barra a la pestaña donde estabas.
 *
 * Antes la hoja se abría con un temporizador que se cancelaba al salir de la
 * pestaña, y salir de la pestaña era justamente lo primero que se hacía: la
 * hoja nunca subía.
 */
export default function NuevoTab() {
  const router = useRouter();
  const navigation = useNavigation();
  const { user } = useAuth();
  const { c } = useTheme();
  const { acceso } = useAccesoReproduccion();
  const cargaReproduccion = !!acceso?.carga;
  // Mientras la hoja sube y la barra vuelve, un nuevo foco (cerrar la hoja
  // muy rápido) no la abre otra vez.
  const abriendo = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  useFocusEffect(
    useCallback(() => {
      if (abriendo.current) return;
      abriendo.current = true;
      haptic.light();
      router.push(hojaDelMas(user?.role, { reproduccion: cargaReproduccion }) as never);
      // `jumpTo` sobre la barra de pestañas: cambia de pestaña sin cerrar la hoja
      // (un `navigate` enfocaría las pestañas y la bajaría).
      timer.current = setTimeout(() => {
        navigation.dispatch(TabActions.jumpTo(pestanaDeRegreso(user?.role)));
        abriendo.current = false;
      }, REGRESO_MS);
    }, [router, navigation, user?.role, cargaReproduccion]),
  );

  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
