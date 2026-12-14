import { View } from 'react-native';

/**
 * Entrada "/". La redirección a la barra del rol la hace `lib/auth.tsx`
 * (login, pestañas del rol o panel del superadmin); acá solo el fondo.
 *
 * Negro como el splash nativo (app.json): si la sesión tarda y el splash se
 * baja por tiempo, no aparece un gris/blanco suelto entre el logo y la app.
 */
export default function Entrada() {
  return <View style={{ flex: 1, backgroundColor: '#000000' }} />;
}
