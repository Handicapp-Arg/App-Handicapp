import { Tabs, useRouter } from 'expo-router';
import { View, StyleSheet, Easing as EasingRN } from 'react-native';
import type { BottomTabBarProps, BottomTabNavigationOptions } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, ListPlus, House } from 'lucide-react-native';
import { HorseHeadNav } from '../../components/icons/equine';
import { useEffect, useMemo, type ComponentType } from 'react';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { PressableScale } from '../../components/PressableScale';

import { haptic } from '../../lib/haptics';
import { colors } from '../../lib/colors';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { weight } from '../../styles/tokens';
import { duration, easing } from '../../styles/motion';
import { BARRA_ALTO, BARRA_MARGEN } from '../../lib/barra';

/**
 * Medidas de la barra, tal cual la maqueta: una píldora oscura flotante donde
 * la pestaña activa se ensancha para mostrar su nombre y el resto queda en
 * ícono suelto. Los anchos son fijos a propósito: así la posición de la
 * pastilla se calcula sin medir el layout y la animación nunca titila.
 */
const TAB_W = 56;
const TAB_ACTIVA_W = 122;
const BARRA_PAD = 8;

/** La barra es oscura en ambos temas, así que sus colores no salen del theme. */
const BARRA_FONDO = '#15140f';
const BARRA_ACTIVO = '#FBFAF7';
const BARRA_APAGADO = '#8A857C';

type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

const TABS: Record<string, { Icon: IconType; label: string }> = {
  inicio:   { Icon: House,        label: 'Hoy' },
  caballos: { Icon: HorseHeadNav, label: 'Caballos' },
  agenda:   { Icon: Calendar,     label: 'Agenda' },
  mas:      { Icon: ListPlus,     label: 'Más' },
};

function CustomTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { c } = useTheme();
  const styles = useMemo(() => makeStyles(c), [c]);
  const activeName = state.routes[state.index]?.name;

  // Cuatro pestañas para todos los roles. Eventos se fue a "Más" (era la quinta
  // y solo la veía el propietario) y Hoy ganó su lugar: la app ahora abre en
  // una pantalla que SÍ está representada abajo. La ruta sigue llamándose
  // `inicio` a propósito (renombrarla tocaría todo lo que navega ahí); lo que
  // el usuario ve es "Hoy", el nombre del ADR 0001. La posición del indicador se
  // calcula sobre esta lista y no sobre `state.index` (que cuenta todas las
  // rutas del navegador, incluidas las ocultas con `href: null`).
  const visibles = useMemo(() => ['inicio', 'caballos', 'agenda', 'mas'], []);

  /**
   * Todo lo que se alcanza desde "Más" —contratos, facturación, mi plan,
   * eventos, perfil, avisos— no es una pestaña. Sin esto `indexOf` devolvía -1,
   * la pastilla se iba a la primera posición y NINGÚN ícono quedaba encendido:
   * la barra mostraba el indicador sobre Inicio con Inicio apagado.
   *
   * Marcar "Más" no es un parche: es de donde venís, y volver ahí con el dedo
   * es lo que la barra tiene que ofrecerte mientras estás adentro.
   */
  const enPestaña = visibles.includes(activeName);
  const nombreActivo = enPestaña ? activeName : 'mas';
  const activo = visibles.indexOf(nombreActivo);

  // Todas las pestañas a la izquierda de la activa están en su ancho angosto,
  // así que la pastilla arranca en un múltiplo exacto del paso.
  const x = useSharedValue(activo * TAB_W);
  useEffect(() => {
    x.value = withTiming(activo * TAB_W, { duration: duration.base, easing: easing.outExpo });
  }, [activo, x]);
  const indicador = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  // Patron nativo (hidesBottomBarWhenPushed): dentro de una pantalla interna
  // (formulario, detalle) la barra se oculta y el pie de la pantalla queda libre.
  //
  // La regla es "la pantalla enfocada NO es la raíz de la pestaña", no "hay
  // más de una pantalla apilada". Con la segunda, llegar a un detalle desde un
  // aviso o desde Hoy (que lo abre directo, sin pasar por la lista) dejaba la
  // pila con una sola pantalla, la barra creía que era una raíz y quedaba
  // pegada encima de los botones de "Aprobar" o "Guardar".
  const nested = (state.routes[state.index] as any)?.state;
  const enfocada: string | undefined = nested?.routes?.[nested.index]?.name;
  const enPantallaInterna = !!nested && enfocada !== undefined && enfocada !== 'index';

  // Se oculta con opacidad, no desmontándose: al destruir la barra se destruía
  // también su fondo y sus cuatro iconos, y volver a construirlos en mitad de
  // la transición de 280 ms era un tirón en cada navegación.
  const oculta = useSharedValue(enPantallaInterna ? 1 : 0);
  useEffect(() => {
    oculta.value = withTiming(enPantallaInterna ? 1 : 0, {
      duration: duration.base,
      easing: easing.outQuart,
    });
  }, [enPantallaInterna, oculta]);
  const barra = useAnimatedStyle(() => ({
    opacity: 1 - oculta.value,
    transform: [{ translateY: oculta.value * 96 }],
  }));


  const renderTab = (name: string) => {
    const meta = TABS[name];
    if (!meta) return null;
    // `focused` es lo que se PINTA; `esRutaActual` es dónde estás de verdad.
    // Separarlos importa: estando en Contratos, "Más" se ve encendida pero no
    // es la ruta actual, así que tocarla tiene que llevarte de vuelta ahí. Si
    // se usara `focused` para decidir, el toque no haría nada y quedarías
    // encerrado en la sección.
    const focused = nombreActivo === name;
    const esRutaActual = activeName === name;
    const Icon = meta.Icon;
    const onPress = () => {
      haptic.selection();
      const route = state.routes.find((r) => r.name === name);
      if (!route) return;
      const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
      if (!esRutaActual && !event.defaultPrevented) navigation.navigate(name as never);
    };
    return (
      // Se hunde al tocar como todo lo tocable de la app (regla 4 de
      // movimiento); antes era un TouchableOpacity que solo se atenuaba.
      <PressableScale
        key={name}
        scaleTo={0.9}
        style={focused ? styles.tabActiva : styles.tab}
        onPress={onPress}
        accessibilityRole="tab"
        accessibilityLabel={meta.label}
        accessibilityState={{ selected: focused }}
      >
        <Icon size={21} color={focused ? BARRA_ACTIVO : BARRA_APAGADO} strokeWidth={1.9} />
        {/* El nombre solo acompaña a la pestaña activa: cuatro rótulos
            permanentes llenaban la barra de texto sin agregar información.
            Entra con un fundido corto, a la par de la pastilla que llega:
            apareciendo de golpe era lo único seco de la barra. */}
        {focused ? (
          <Animated.Text
            entering={FadeIn.duration(duration.base).easing(easing.outQuart.factory())}
            style={styles.label}
            numberOfLines={1}
          >
            {meta.label}
          </Animated.Text>
        ) : null}
      </PressableScale>
    );
  };

  return (
    <Animated.View
      style={[styles.wrap, { bottom: insets.bottom + BARRA_MARGEN }, barra]}
      pointerEvents={enPantallaInterna ? 'none' : 'box-none'}
    >
      <View style={styles.bar}>
        {/* Fondo sólido y no BlurView: encima del vidrio ya iba un velo casi
            opaco, así que el desenfoque no se veía, pero se pagaba en cada
            frame de scroll y se recreaba en cada navegación. */}
        <View style={[StyleSheet.absoluteFill, styles.barGlass]} />
        {/* Pastilla que se desliza hasta la pestaña activa. Va detrás de los
            iconos y no intercepta toques. */}
        <Animated.View style={[styles.indicador, indicador]} pointerEvents="none" />
        {visibles.map(renderTab)}
      </View>
    </Animated.View>
  );
}

/**
 * Cambio de pestaña. El "shift" de fábrica dura 150 ms con curva simétrica y
 * 50 px de corrimiento: se siente seco, como si la pantalla se cambiara de
 * golpe. Acá la escena entra en los 280 ms del sistema con la salida
 * exponencial de siempre (`easing.outExpo` del lienzo, traducida a la curva
 * del `Animated` clásico que usa el navegador), un fundido, un deslizamiento
 * corto HACIA el lado de la pestaña destino y una escala apenas perceptible.
 * El deslizamiento es lo que le dice al ojo "fuiste a la derecha", y por eso
 * la pestaña que se va se mueve al lado opuesto de la que llega.
 */
const DESLIZAMIENTO = 28;
const transicionPestanas: Pick<BottomTabNavigationOptions, 'transitionSpec' | 'sceneStyleInterpolator'> = {
  transitionSpec: {
    animation: 'timing',
    config: { duration: duration.enter, easing: EasingRN.bezier(0.16, 1, 0.3, 1) },
  },
  sceneStyleInterpolator: ({ current }) => ({
    sceneStyle: {
      opacity: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] }),
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-DESLIZAMIENTO, 0, DESLIZAMIENTO],
          }),
        },
        {
          scale: current.progress.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.985, 1, 0.985] }),
        },
      ],
    },
  }),
};

export default function TabsLayout() {
  const { c } = useTheme();
  return (
    <Tabs
      backBehavior="history"
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        ...transicionPestanas,
      }}
    >
      <Tabs.Screen name="inicio" />
      <Tabs.Screen name="caballos" />
      <Tabs.Screen name="agenda" />
      <Tabs.Screen name="mas" />
      <Tabs.Screen name="perfil"      options={{ href: null }} />
      <Tabs.Screen name="index"       options={{ href: null }} />
      {/* Eventos sigue registrado acá (se navega desde "Más"), pero sin
          pestaña propia: cinco pestañas abajo no entran. */}
      <Tabs.Screen name="eventos"     options={{ href: null }} />
      {/* Muro, remates y directorio quedan "próximamente" (lib/features.ts):
          sin pestaña y sin fila en "Más". El código se conserva entero; la
          ruta, apagada, muestra la pantalla Proximamente. */}
      <Tabs.Screen name="muro"        options={{ href: null }} />
      <Tabs.Screen name="facturacion" options={{ href: null }} />
      <Tabs.Screen name="remates"     options={{ href: null }} />
      <Tabs.Screen name="notificaciones" options={{ href: null }} />
      <Tabs.Screen name="directorio"     options={{ href: null }} />
      <Tabs.Screen name="contratos"      options={{ href: null }} />
      <Tabs.Screen name="mi-plan"        options={{ href: null }} />
      <Tabs.Screen name="reportes"       options={{ href: null }} />
    </Tabs>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    paddingHorizontal: BARRA_PAD,
    height: BARRA_ALTO,
    borderRadius: 26,
    overflow: 'hidden',
    shadowColor: '#15140f',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 32,
    elevation: 10,
  },
  barGlass: { backgroundColor: BARRA_FONDO },
  indicador: {
    position: 'absolute',
    left: BARRA_PAD,
    top: BARRA_PAD,
    width: TAB_ACTIVA_W,
    height: 48,
    borderRadius: 18,
    backgroundColor: 'rgba(251,250,247,0.14)',
  },
  tab: {
    width: TAB_W,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabActiva: {
    width: TAB_ACTIVA_W,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: weight.semibold,
    color: BARRA_ACTIVO,
    letterSpacing: -0.1,
  },
});
