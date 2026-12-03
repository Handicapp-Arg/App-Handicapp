import { Stack } from 'expo-router';
import { useTheme } from '../../../lib/theme';
import { stackOptions } from '../../../lib/nav-options';

export const unstable_settings = {
  initialRouteName: 'index',
};

/**
 * Stack nativo de Caballos. Las secciones de la ficha (historial, sanidad,
 * rutina, finanzas) se cambian con el control segmentado de `HorseHero`, que
 * reemplaza la pantalla: entran con un fundido corto y no con el empuje lateral.
 */
const SECCION = { animation: 'fade', animationDuration: 160 } as const;

export default function CaballosLayout() {
  const { c } = useTheme();
  return (
    <Stack screenOptions={stackOptions(c)}>
      <Stack.Screen name="[id]/historial" options={SECCION} />
      <Stack.Screen name="[id]/sanidad" options={SECCION} />
      <Stack.Screen name="[id]/rutina" options={SECCION} />
      <Stack.Screen name="[id]/finanzas" options={SECCION} />
    </Stack>
  );
}
