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
export function stackOptions(c: ThemeColors, extra?: NativeStackNavigationOptions): NativeStackNavigationOptions {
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

/** Raíz de pestaña: header nativo con título grande. */
export function largeTitleOptions(c: ThemeColors, title: string): NativeStackNavigationOptions {
  return {
    headerShown: true,
    title,
    headerLargeTitle: true,
    headerLargeStyle: { backgroundColor: c.bg },
  };
}

/**
 * Hoja nativa (UISheetPresentationController). `detents` en fracción del alto.
 * El contenido dibuja su propio encabezado (`SheetHeader`): Cancelar · título · ✓.
 */
export function sheetOptions(c: ThemeColors, detents: number[] = [1]): NativeStackNavigationOptions {
  return {
    presentation: 'formSheet',
    headerShown: false,
    sheetAllowedDetents: detents,
    sheetGrabberVisible: true,
    sheetCornerRadius: 34,
    sheetExpandsWhenScrolledToEdge: true,
    contentStyle: { backgroundColor: c.bg },
    gestureEnabled: true,
  };
}
