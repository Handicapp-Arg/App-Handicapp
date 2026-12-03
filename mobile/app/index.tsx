import { View } from 'react-native';
import { useTheme } from '../lib/theme';

/**
 * Entrada "/". La redirección a la barra del rol la hace `lib/auth.tsx`
 * (login, pestañas del rol o panel del superadmin); acá solo el fondo.
 */
export default function Entrada() {
  const { c } = useTheme();
  return <View style={{ flex: 1, backgroundColor: c.bg }} />;
}
