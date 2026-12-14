import { Platform } from 'react-native';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import type { ThemeColors } from './theme';

/**
 * Opciones de navegación NATIVA de iOS para todos los stacks de la app.
 *
 * - Barra de navegación del sistema (UINavigationBar): en iOS 26 los botones
 *   son de vidrio y el atrás es el chevron del sistema, sin texto.
 * - Las raíces de pestaña usan título grande (`largeTitle`), que se achica al
 *   scrollear. Para que colapse, el primer hijo de la pantalla tiene que ser
 *   el ScrollView/FlatList con `contentInsetAdjustmentBehavior="automatic"`.
 * - Por defecto el header está APAGADO: lo prende cada pantalla con
 *   `<ScreenHeader title=… />` (components/ScreenHeader), que configura la
 *   barra nativa en vez de dibujar una propia.
 */
// Un objeto por tema (claro/oscuro): los `_layout` de sección llaman
// `stackOptions(c)` en cada render, y un objeto nuevo cada vez obliga al stack
// nativo a reconfigurar todas sus pantallas montadas.
const cacheStack = new WeakMap<ThemeColors, NativeStackNavigationOptions>();
const cacheHoja = new WeakMap<ThemeColors, NativeStackNavigationOptions>();

export function stackOptions(c: ThemeColors, extra?: NativeStackNavigationOptions): NativeStackNavigationOptions {
  if (!extra) {
    const guardadas = cacheStack.get(c);
    if (guardadas) return guardadas;
    const nuevas = crearStackOptions(c);
    cacheStack.set(c, nuevas);
    return nuevas;
  }
  return crearStackOptions(c, extra);
}

function crearStackOptions(c: ThemeColors, extra?: NativeStackNavigationOptions): NativeStackNavigationOptions {
  return {
    headerShown: false,
    headerTransparent: false,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: { backgroundColor: c.bg },
    headerLargeStyle: { backgroundColor: c.bg },
    headerTitleStyle: { color: c.text, fontSize: 17, fontWeight: '600' },
    headerLargeTitleStyle: { color: c.text },
    headerTintColor: Platform.OS === 'ios' ? c.text : c.brand,
    headerBackButtonDisplayMode: 'minimal',
    contentStyle: { backgroundColor: c.bg },
    animation: 'default',
    gestureEnabled: true,
    ...extra,
  };
}

/**
 * Hoja de carga (Nuevo evento, Nuevo entrenamiento, Certificar, Agregar
 * caballo, los registros del haras). El contenido dibuja su propio
 * encabezado (`SheetHeader`): Cancelar · título · ✓.
 *
 * TODAS usan `modal` (pageSheet de iOS): la tarjeta que sube desde abajo y se
 * cierra deslizando, con el alto que calcula iOS. No se usa `formSheet`: en
 * react-native-screens 4.16 (iOS 26) medía mal el contenido con `flex: 1` y la
 * lista se dibujaba ~60 pt arriba, encima de Cancelar / ✓, que quedaban sin
 * poder tocarse (iPhone, dic-2026). Señal de que la hoja es la correcta: no
 * tiene la rayita (grabber) arriba.
 */
export function sheetOptions(c: ThemeColors): NativeStackNavigationOptions {
  const guardadas = cacheHoja.get(c);
  if (guardadas) return guardadas;
  const nuevas: NativeStackNavigationOptions = {
    presentation: 'modal',
    headerShown: false,
    contentStyle: { backgroundColor: c.bg },
    gestureEnabled: true,
  };
  cacheHoja.set(c, nuevas);
  return nuevas;
}
