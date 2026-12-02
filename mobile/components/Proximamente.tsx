import { useMemo, type ComponentType } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Hourglass } from 'lucide-react-native';
import { PressableScale } from './PressableScale';
import { haptic } from '../lib/haptics';
import { usePieConBarra } from '../lib/barra';
import { featureActiva, type Feature } from '../lib/features';
import { Routes, nav } from '../lib/routes';
import { useTheme, type ThemeColors } from '../lib/theme';
import { useCommonStyles } from '../styles/common';
import { space, text, weight } from '../styles/tokens';

/**
 * Pantalla sobria para una ruta apagada: ícono gris, una línea y volver.
 * La ve quien llega directo (deep link, aviso viejo) a una sección
 * "próximamente" o a algo que en el móvil no existe (superadmin).
 */
export function Proximamente({ texto = 'Esto llega pronto.' }: { texto?: string }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { button } = useCommonStyles();
  const s = useMemo(() => makeStyles(c), [c]);
  // Dentro de (tabs) la barra flotante sigue visible: el botón va por encima.
  const enTabs = useSegments()[0] === '(tabs)';
  const pieConBarra = usePieConBarra();
  const pie = enTabs ? pieConBarra : insets.bottom + space[4];

  const volver = () => {
    haptic.light();
    if (router.canGoBack()) router.back();
    else nav.replace(router, Routes.tabsHome);
  };

  return (
    <View style={[s.root, { paddingTop: insets.top, paddingBottom: pie }]}>
      <View style={s.centro}>
        <Hourglass size={44} color={c.textFaint} strokeWidth={1.4} />
        <Text style={s.texto}>{texto}</Text>
      </View>
      <PressableScale
        style={button.secondary}
        onPress={volver}
        accessibilityRole="button"
        accessibilityLabel="Volver"
      >
        <Text style={button.secondaryText}>Volver</Text>
      </PressableScale>
    </View>
  );
}

/**
 * Envuelve la pantalla de una sección apagable: si la feature está apagada
 * muestra `Proximamente`, si no, la pantalla real. La decisión es estática
 * (sale del bundle), así que no altera el orden de los hooks.
 */
export function conFeature<P extends object>(feature: Feature, Pantalla: ComponentType<P>) {
  function ConFeature(props: P) {
    return featureActiva(feature) ? <Pantalla {...props} /> : <Proximamente />;
  }
  ConFeature.displayName = `ConFeature(${feature})`;
  return ConFeature;
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg, paddingHorizontal: space[5] },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[4] },
  texto: {
    fontSize: text.md, fontWeight: weight.medium, color: c.textMuted,
    textAlign: 'center', letterSpacing: -0.2,
  },
});
