import { View, ScrollView } from 'react-native';
import { Skeleton } from '../Skeleton';
import { ErrorState } from '../ErrorState';
import { ScreenHeader } from '../ScreenHeader';
import { useTheme } from '../../lib/theme';
import { Routes } from '../../lib/routes';
import { HERO_ALTO } from './HorseHero';

/** Esqueleto de cualquier sección de la ficha: la misma silueta (foto + lista). */
export function FichaCargando() {
  const { c } = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} scrollEnabled={false} contentInsetAdjustmentBehavior="never">
      <Skeleton height={HERO_ALTO} borderRadius={0} />
      <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 20 }}>
        <Skeleton height={36} borderRadius={999} />
        <Skeleton height={208} borderRadius={26} />
        <Skeleton height={104} borderRadius={26} />
      </View>
    </ScrollView>
  );
}

/** El caballo no existe (lo eliminaron o el enlace es viejo). */
export function FichaNoEncontrada({ onRetry }: { onRetry: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="Caballo" backTo={Routes.tabsCaballos} />
      <ErrorState
        titulo="No encontramos este caballo"
        detalle="Puede que lo hayan eliminado o que el enlace ya no sirva."
        onRetry={onRetry}
      />
    </View>
  );
}
