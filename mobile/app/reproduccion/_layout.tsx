import { Stack } from 'expo-router';
import { useTheme } from '../../lib/theme';
import { stackOptions } from '../../lib/nav-options';

export const unstable_settings = {
  initialRouteName: 'index',
};

/** Stack nativo de Reproducción: plantel → ficha reproductiva / agregar al plantel. */
export default function ReproduccionLayout() {
  const { c } = useTheme();
  return (
    <Stack screenOptions={stackOptions(c)}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
