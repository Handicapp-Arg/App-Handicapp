import { Stack } from 'expo-router';
import { useTheme } from '../../../lib/theme';
import { stackOptions } from '../../../lib/nav-options';

export const unstable_settings = {
  initialRouteName: 'index',
};

/**
 * Stack nativo de Caballos. `index` va declarada PRIMERO: expo-router arma la
 * pila con las pantallas declaradas adelante, y si la primera fuera
 * `[id]/historial` la pestaña arrancaría ahí, sin caballo ("No encontramos
 * este caballo"). `initialRouteName` solo cuenta para los enlaces.
 * Las secciones de la ficha (historial, sanidad,
 * rutina, finanzas) se cambian con el control segmentado de `HorseHero`, que
 * reemplaza la pantalla: entran con un fundido corto y no con el empuje lateral.
 */
const SECCION = { animation: 'fade', animationDuration: 160 } as const;

export default function CaballosLayout() {
  const { c } = useTheme();
  return (
    <Stack screenOptions={stackOptions(c)}>
      <Stack.Screen name="index" />
      <Stack.Screen name="[id]/historial" options={SECCION} />
      <Stack.Screen name="[id]/sanidad" options={SECCION} />
      <Stack.Screen name="[id]/rutina" options={SECCION} />
      <Stack.Screen name="[id]/finanzas" options={SECCION} />
    </Stack>
  );
}
