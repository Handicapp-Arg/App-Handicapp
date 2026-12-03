import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { hojaDelMas, pestanaInicial, ultimaPestana } from '../../lib/pestanas';

/**
 * Pestaña "+" de la barra nativa. No es una pantalla: al enfocarse vuelve a la
 * pestaña donde estabas y abre la hoja de carga del rol (nuevo evento, nuevo
 * entrenamiento o certificar). Así el "+" se comporta como un botón, que es lo
 * que se ve en el diseño.
 */
export default function NuevoTab() {
  const router = useRouter();
  const { user } = useAuth();
  const { c } = useTheme();

  useFocusEffect(
    useCallback(() => {
      const previa = ultimaPestana();
      const volver = previa && previa !== 'nuevo' ? `/(tabs)/${previa}` : pestanaInicial(user?.role);
      haptic.light();
      router.navigate(volver as never);
      const t = setTimeout(() => router.push(hojaDelMas(user?.role) as never), 60);
      return () => clearTimeout(t);
    }, [router, user?.role]),
  );

  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
