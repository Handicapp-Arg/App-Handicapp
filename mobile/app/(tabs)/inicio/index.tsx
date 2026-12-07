import { useCallback, useRef } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScrollToTop } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import Animated from 'react-native-reanimated';

import { useAuth } from '../../../lib/auth';
import { useHoy } from '../../../hooks/use-dashboard';
import { useNotifications } from '../../../lib/notifications';
import { useTheme } from '../../../lib/theme';
import { usePieConBarra } from '../../../lib/barra';
import { entradaFila } from '../../../styles/motion';
import { Skeleton } from '../../../components/Skeleton';
import { ErrorState } from '../../../components/ErrorState';
import { HoyBarra } from '../../../components/hoy/piezas';
import { HoyPropietario } from '../../../components/hoy/HoyPropietario';
import { HoyEstablecimiento } from '../../../components/hoy/HoyEstablecimiento';
import { HoyEncargado } from '../../../components/hoy/HoyEncargado';
import { HoyVeterinario } from '../../../components/hoy/HoyVeterinario';
import type { Hoy } from '../../../../packages/shared/src';

/**
 * HOY — la primera pantalla de la familia de gestión (docs/adr/0001).
 *
 * Responde "¿hay algo que atender con mis caballos?" en tres segundos. La base
 * sale de `GET /dashboard/hoy` (el backend decide qué es urgente, qué falta
 * cargar y qué bloque le toca a cada rol); cada variante suma lo que su render
 * "Nativo" pide con los hooks que la app ya tiene (caballos, plan, gasto del
 * mes, rutinas, actividad). Las variantes viven en `components/hoy/`.
 *
 * Barra propia (sin header nativo): campana de vidrio con el número de avisos
 * y avatar → Perfil, y el título grande "Hoy" con la fecha. La ruta sigue
 * llamándose `inicio` (renombrarla tocaría todo lo que navega ahí).
 */

function Variante({ data }: { data: Hoy }) {
  if (data.role === 'encargado') return <HoyEncargado data={data} />;
  if (data.role === 'establecimiento') return <HoyEstablecimiento data={data} />;
  if (data.role === 'veterinario') return <HoyVeterinario data={data} />;
  return <HoyPropietario data={data} />;
}

/** Misma silueta que el contenido real: lista de atención + carrusel + contadores. */
function HoySkeleton() {
  return (
    <View style={{ paddingHorizontal: 16, gap: 12 }}>
      <Skeleton height={190} borderRadius={26} />
      <Skeleton width={160} height={24} borderRadius={8} style={{ marginTop: 18, marginLeft: 4 }} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Skeleton width={172} height={228} borderRadius={28} />
        <Skeleton width={172} height={228} borderRadius={28} />
      </View>
    </View>
  );
}

export default function HoyTab() {
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const { user } = useAuth();
  const { unread } = useNotifications();
  const hoy = useHoy();
  const qc = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

  // Tirar para refrescar trae Hoy y todo lo que las variantes suman encima.
  const refrescar = useCallback(() => {
    void hoy.refetch();
    void qc.invalidateQueries({ queryKey: ['horses'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'], exact: true });
    void qc.invalidateQueries({ queryKey: ['plan-status'] });
    void qc.invalidateQueries({ queryKey: ['routines'] });
    void qc.invalidateQueries({ queryKey: ['reproduccion'] });
  }, [hoy.refetch, qc]);

  const data = hoy.data;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={hoy.isRefetching} onRefresh={refrescar} tintColor={c.brand} />
        }
      >
        <HoyBarra nombre={user?.name} unread={unread} />

        {hoy.isLoading ? (
          <HoySkeleton />
        ) : !data ? (
          <ErrorState onRetry={refrescar} />
        ) : (
          <Animated.View entering={entradaFila(0)}>
            <Variante data={data} />
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}
