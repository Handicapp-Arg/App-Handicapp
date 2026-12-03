import { Stack } from 'expo-router';
import { useTheme } from '../../../lib/theme';
import { stackOptions } from '../../../lib/nav-options';

export const unstable_settings = {
  initialRouteName: 'index',
};

/** Stack nativo de la sección (header del sistema, atrás con gesto). Ver lib/nav-options. */
export default function SectionLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={stackOptions(c)} />;
}
