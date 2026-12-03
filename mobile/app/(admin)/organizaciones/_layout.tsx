import { Stack } from 'expo-router';
import { useTheme } from '../../../lib/theme';
import { stackOptions } from '../../../lib/nav-options';

export const unstable_settings = { initialRouteName: 'index' };

export default function SectionLayout() {
  const { c } = useTheme();
  return <Stack screenOptions={stackOptions(c)} />;
}
