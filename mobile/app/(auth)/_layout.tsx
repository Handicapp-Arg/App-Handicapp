import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AccesoThemeProvider } from '../../lib/theme';

export default function AuthLayout() {
  return (
    <AccesoThemeProvider>
      {/* El acceso es siempre negro: barra de estado clara en cualquier modo. */}
      <StatusBar style="light" />
      {/* Transición deslizante entre bienvenida / ingresar / registro / recuperar */}
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
    </AccesoThemeProvider>
  );
}
