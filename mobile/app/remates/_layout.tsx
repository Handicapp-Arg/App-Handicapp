import { Stack } from 'expo-router';
import { useTheme } from '../../lib/theme';
import { stackOptions } from '../../lib/nav-options';
import { conFeature } from '../../components/Proximamente';

export const unstable_settings = {
  initialRouteName: 'index',
};

/** Stack nativo de la sección (header del sistema, atrás con gesto). Ver lib/nav-options. */
function SectionLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={stackOptions(c)} />;
}

// Sección "próximamente" (ver lib/features.ts): apagada, muestra Proximamente.
export default conFeature('remates', SectionLayout);
