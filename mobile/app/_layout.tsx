// Primera sentencia del layout raíz, antes de que se dibuje nada: fija Inter
// como tipografía por defecto de TODO `<Text>` y `<TextInput>` de la app.
// El porqué y el cómo, en styles/fuente-global.ts.
import { aplicarFuenteGlobal } from '../styles/fuente-global';
aplicarFuenteGlobal();

import * as Sentry from '@sentry/react-native';
import { Stack, useSegments } from 'expo-router';
import { Platform } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

if (process.env.EXPO_PUBLIC_SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
    environment: __DEV__ ? 'development' : 'production',
    tracesSampleRate: __DEV__ ? 1.0 : 0.2,
  });
}
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as SplashScreen from 'expo-splash-screen';
import { configurarRed } from '../lib/network';
import { iniciarColaRutina } from '../lib/cola-rutina';

// El splash nativo se queda hasta que la app está lista (fuentes cargadas).
// Antes había DOS pantallas de marca —la nativa y un overlay animado con otro
// dibujo del logo— y el salto entre ambas se veía como una transición rara.
SplashScreen.preventAutoHideAsync().catch(() => {});

// Accesibilidad: la app acompaña el tamaño de letra del sistema con un tope de
// 1.35x. Antes se hacía con `Text.defaultProps`, que React 19 ya no aplica en
// componentes de función; ahora lo pone el mismo envoltorio de fuente-global.
SplashScreen.setOptions({ duration: 320, fade: true });
import { OfflineBanner } from '../components/OfflineBanner';
import { IngresoCurtain } from '../components/IngresoCurtain';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { AuthProvider, useAuth } from '../lib/auth';
import { NotificationsProvider } from '../lib/notifications';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider, useTheme } from '../lib/theme';
import { ToastProvider, avisoGlobal } from '../components/Toast';
import { stackOptions, sheetOptions } from '../lib/nav-options';

// Quita el contorno negro de foco de los inputs en la versión web (no afecta al celular real).
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const STYLE_ID = 'rnw-focus-fix';
  if (!document.getElementById(STYLE_ID)) {
    const el = document.createElement('style');
    el.id = STYLE_ID;
    el.textContent = 'input,textarea,select,[contenteditable]{outline:none !important;}';
    document.head.appendChild(el);
  }
}

/**
 * Red de seguridad para las mutaciones: muchas pantallas llaman `.mutate()`
 * sin `onError` y, si el servidor decía que no, no pasaba nada en pantalla.
 * Esto muestra el motivo del backend. Corre ANTES que los `onError` propios,
 * así que una pantalla con su propio mensaje lo reemplaza (el toast es uno
 * solo). `meta: { silencioso: true }` lo apaga para una mutación.
 */
const mutationCache = new MutationCache({
  onError: (err, _vars, _ctx, mutation) => {
    if (mutation.meta?.silencioso) return;
    const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } }).response;
    if (res?.status === 401) return; // sesión vencida: lo resuelve auth
    const m = res?.data?.message;
    const texto = (Array.isArray(m) ? m[0] : m) || (res ? 'No se pudo completar. Probá de nuevo.' : 'Sin conexión. Probá de nuevo.');
    avisoGlobal()?.error(texto);
  },
});

const queryClient = new QueryClient({
  mutationCache,
  defaultOptions: {
    queries: {
      // Con señal intermitente, un solo reintento inmediato casi nunca alcanza.
      // Pero lo que el servidor rechazó (404 no existe, 403 sin permiso) no se
      // arregla reintentando: con `retry: 2` fijo la pantalla quedaba ~6 s en
      // esqueleto antes de mostrar "no encontrado". 408 y 429 sí se reintentan.
      retry: (fallos, err) => {
        const s = (err as { response?: { status?: number } } | null)?.response?.status;
        if (s && s >= 400 && s < 500 && s !== 408 && s !== 429) return false;
        return fallos < 2;
      },
      retryDelay: (intento) => Math.min(1000 * 2 ** intento, 8000),
      staleTime: 30_000,
      // Lo que se vio en la última media hora sigue en memoria: volver a una
      // ficha muestra el dato guardado al instante y refresca por detrás, en
      // vez de borrarlo a los 5 minutos y arrancar otra vez del esqueleto.
      gcTime: 30 * 60_000,
      refetchOnReconnect: true,
    },
  },
});

let splashOculto = false;
function ocultarSplash() {
  if (splashOculto) return;
  splashOculto = true;
  SplashScreen.hideAsync().catch(() => {});
}

/**
 * Baja el splash recién cuando la sesión está resuelta Y la guardia ya llevó
 * a la pantalla que corresponde (login o la barra del rol). Antes se bajaba
 * con las fuentes cargadas: se veía un instante la entrada vacía ("/") y
 * después el salto a la pantalla real. Vive aparte porque `useSegments`
 * re-renderiza en cada navegación; se desmonta apenas cumple.
 */
function SplashHastaRuta({ onListo }: { onListo: () => void }) {
  const { loading } = useAuth();
  const segments = useSegments() as string[];
  const enRuta = segments.length > 0;
  useEffect(() => {
    if (loading || !enRuta) return;
    // Un cuadro para que la pantalla destino ya esté dibujada debajo.
    const id = requestAnimationFrame(() => { ocultarSplash(); onListo(); });
    return () => cancelAnimationFrame(id);
  }, [loading, enRuta, onListo]);
  return null;
}

function InnerLayout() {
  const { user } = useAuth();
  const [splashListo, setSplashListo] = useState(splashOculto);
  const listo = useCallback(() => setSplashListo(true), []);
  const { c } = useTheme();
  // Opciones estables: objetos nuevos en cada render obligan al stack a
  // reconfigurar todas las pantallas montadas.
  const opciones = useMemo(() => stackOptions(c), [c]);
  const hoja = useMemo(() => sheetOptions(c), [c]);
  // Al cerrar sesión o cambiar de cuenta se vacía la caché: lo que quedó en
  // memoria es de otra persona y no se le muestra a la siguiente.
  const anterior = useRef(user?.id);
  useEffect(() => {
    if (anterior.current && anterior.current !== user?.id) queryClient.clear();
    anterior.current = user?.id;
  }, [user?.id]);
  return (
    <ToastProvider>
      {splashListo ? null : <SplashHastaRuta onListo={listo} />}
      <NotificationsProvider userId={user?.id}>
        <Stack screenOptions={opciones}>
          {/* Grupos con navegación propia */}
          {/* `title`: es lo que VoiceOver lee en el atrás de lo que se apila encima (si no, "(tabs)"). */}
          <Stack.Screen name="(tabs)" options={{ animation: 'fade', title: 'Inicio' }} />
          <Stack.Screen name="(admin)" options={{ animation: 'fade', title: 'Panel' }} />
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
          {/* Hojas de carga: pageSheet nativo de iOS (lib/nav-options) */}
          <Stack.Screen name="nuevo-evento" options={hoja} />
          <Stack.Screen name="nuevo-entrenamiento" options={hoja} />
          <Stack.Screen name="certificar" options={hoja} />
          <Stack.Screen name="agregar-caballo" options={hoja} />
          {/* Reproducción (docs/HARAS.md): elegir qué cargar y las tres altas. */}
          <Stack.Screen name="nuevo-registro" options={hoja} />
          <Stack.Screen name="servicio-nuevo" options={hoja} />
          <Stack.Screen name="control-nuevo" options={hoja} />
          <Stack.Screen name="parto-nuevo" options={hoja} />
        </Stack>
      </NotificationsProvider>
    </ToastProvider>
  );
}

function ThemedStatusBar() {
  const { scheme, c } = useTheme();

  // En web: pinta el fondo del documento y los scrollbars del navegador según el
  // tema, para que el rebote/overscroll y las barras de scroll no se vean claras
  // sobre el fondo oscuro. Reacciona al cambiar de tema.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const STYLE_ID = 'theme-chrome';
    let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = `
      html, body { background-color: ${c.bg}; }
      * { scrollbar-width: thin; scrollbar-color: ${c.borderStrong} ${c.bg}; }
      ::-webkit-scrollbar { width: 10px; height: 10px; }
      ::-webkit-scrollbar-track { background: ${c.bg}; }
      ::-webkit-scrollbar-thumb { background: ${c.borderStrong}; border-radius: 5px; border: 2px solid ${c.bg}; }
    `;
  }, [scheme, c]);

  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

export default function RootLayout() {
  // iOS usa SF Pro del sistema: Inter solo se carga en Android y web.
  // Archivo (títulos de marca) va en todas las plataformas.
  const [fontsLoaded] = useFonts(Platform.OS === 'ios' ? { Archivo_800ExtraBold } : {
    Archivo_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  useEffect(() => configurarRed(), []);
  // Tildes de rutina que quedaron sin mandar por falta de señal.
  useEffect(() => iniciarColaRutina(queryClient), []);

  // Red de seguridad: si la sesión tarda (servidor caído, sin señal y sin
  // usuario guardado), el splash no se queda para siempre.
  useEffect(() => {
    if (!fontsLoaded) return;
    const t = setTimeout(ocultarSplash, 6000);
    return () => clearTimeout(t);
  }, [fontsLoaded]);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <SafeAreaProvider>
            <ThemedStatusBar />
            {fontsLoaded && (
              <AuthProvider>
                <InnerLayout />
              </AuthProvider>
            )}
            {fontsLoaded && <OfflineBanner />}
            <IngresoCurtain />
          </SafeAreaProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
