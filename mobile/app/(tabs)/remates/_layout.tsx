import { Stack } from 'expo-router';
import { useTheme } from '../../../lib/theme';
import { conFeature } from '../../../components/Proximamente';

export const unstable_settings = {
  initialRouteName: 'index',
};

function RematesLayout() {
  const { c } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        gestureEnabled: true,
        animationDuration: 280,
        contentStyle: { backgroundColor: c.bg },
      }}
    />
  );
}

// Sección "próximamente" (ver lib/features.ts): apagada, muestra Proximamente.
export default conFeature('remates', RematesLayout);
