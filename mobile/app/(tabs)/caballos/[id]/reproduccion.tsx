import { ScrollView, RefreshControl } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

import { ScreenHeader } from '../../../../components/ScreenHeader';
import { FichaReproductiva } from '../../../../components/reproduccion/FichaReproductiva';
import { PuertaReproduccion } from '../../../../components/reproduccion/Puerta';
import { useFichaReproduccion } from '../../../../hooks/use-reproduccion';
import { useTheme } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { Routes } from '../../../../lib/routes';

/**
 * Reproducción dentro de la ficha del caballo (fila "Reproducción" de la
 * Ficha): el mismo componente que la sección, con el caballo de subtítulo.
 *
 * Solo para quien ve Reproducción (haras y veterinario): el resto, si llega
 * por un enlace, vuelve a su pestaña inicial.
 */
export default function ReproduccionCaballoScreen() {
  return <PuertaReproduccion><Pantalla /></PuertaReproduccion>;
}

function Pantalla() {
  const raw = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  const { c } = useTheme();
  const pie = usePieConBarra();
  const { data: ficha, refetch, isRefetching } = useFichaReproduccion(id);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} />}
    >
      <ScreenHeader title="Reproducción" subtitle={ficha?.horse.name} backTo={id ? Routes.caballo(id) : undefined} />
      {id ? <FichaReproductiva horseId={id} /> : null}
    </ScrollView>
  );
}
