import { useCallback, useRef } from 'react';
import { View, ScrollView, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScrollToTop } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import Animated from 'react-native-reanimated';

import { useAuth } from '../../../lib/auth';
import { useHoy } from '../../../hooks/use-dashboard';
import { useTheme } from '../../../lib/theme';
import { usePieConBarra } from '../../../lib/barra';
import { entradaFila } from '../../../styles/motion';
import { Skeleton } from '../../../components/Skeleton';
import { ErrorState } from '../../../components/ErrorState';
import { HoyBarra, CarruselCaballosCargando } from '../../../components/hoy/piezas';
import { useRefrescoManual } from '../../../components/hoy/useRefrescoManual';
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
 * Barra propia (sin header nativo): la fecha chica y la campana de vidrio con
 * el número de avisos (Perfil está en las pestañas); debajo el saludo grande
 * ("Hola, Alejo") y la tarjeta de estado del rol. La ruta sigue
 * llamándose `inicio` (renombrarla tocaría todo lo que navega ahí).
 */

function Variante({ data }: { data: Hoy }) {
  if (data.role === 'encargado') return <HoyEncargado data={data} />;
  if (data.role === 'establecimiento') return <HoyEstablecimiento data={data} />;
  if (data.role === 'veterinario') return <HoyVeterinario data={data} />;
  return <HoyPropietario data={data} />;
}

/**
 * Misma silueta que el contenido real: tarjeta de estado + título de sección y,
 * debajo, lo que trae cada rol (el propietario, el carrusel de caballos; el
 * resto, una lista agrupada).
 */
function HoySkeleton({ carrusel }: { carrusel: boolean }) {
  return (
    <View>
      <View style={{ paddingHorizontal: 16 }}>
        <Skeleton height={196} borderRadius={26} />
        <Skeleton width={150} height={24} borderRadius={8} style={{ marginTop: 30, marginBottom: 12, marginLeft: 4 }} />
      </View>
      {carrusel ? (
        <CarruselCaballosCargando />
      ) : (
        <View style={{ paddingHorizontal: 16 }}><Skeleton height={198} borderRadius={26} /></View>
      )}
    </View>
  );
}

export default function HoyTab() {
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const { user } = useAuth();
  const hoy = useHoy();
  const qc = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);
  useScrollToTop(scrollRef);

  // Tirar para refrescar trae Hoy y todo lo que las variantes suman encima
  // (el spinner es solo del gesto: ver `useRefrescoManual`).
  const refrescar = useCallback(() => Promise.all([
    hoy.refetch(),
    qc.invalidateQueries({ queryKey: ['horses'] }),
    qc.invalidateQueries({ queryKey: ['dashboard'], exact: true }),
    qc.invalidateQueries({ queryKey: ['plan-status'] }),
    qc.invalidateQueries({ queryKey: ['routines'] }),
    qc.invalidateQueries({ queryKey: ['reproduccion'] }),
  ]), [hoy.refetch, qc]);
  const { refrescando, onRefresh } = useRefrescoManual(refrescar);

  const data = hoy.data;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refrescando} onRefresh={onRefresh} tintColor={c.textMuted} />
        }
      >
        <HoyBarra nombre={user?.name} nombreCompleto={user?.role === 'establecimiento'} />

        {hoy.isLoading ? (
          <HoySkeleton carrusel={!user?.role || user.role === 'propietario'} />
        ) : !data ? (
          <ErrorState onRetry={onRefresh} />
        ) : (
          <Animated.View entering={entradaFila(0)}>
            <Variante data={data} />
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}
