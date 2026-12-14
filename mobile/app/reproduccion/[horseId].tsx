import { ScrollView, RefreshControl, Alert } from 'react-native';
import { useRefrescoManual } from '../../components/hoy/useRefrescoManual';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';

import { ScreenHeader } from '../../components/ScreenHeader';
import { useToast } from '../../components/Toast';
import { Section, Row } from '../../components/ui';
import { PuertaReproduccion } from '../../components/reproduccion/Puerta';
import { FichaReproductiva } from '../../components/reproduccion/FichaReproductiva';
import { tieneDatosReproductivos, useFichaReproduccion, useQuitarDelPlantel } from '../../hooks/use-reproduccion';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { Routes, nav } from '../../lib/routes';

export default function FichaReproductivaScreen() {
  return <PuertaReproduccion><Pantalla /></PuertaReproduccion>;
}

/**
 * Ficha reproductiva desde la sección Reproducción (plantel, Hoy, avisos):
 * la línea de tiempo de la yegua o los servicios del padrillo, con el enlace
 * a la ficha completa del caballo.
 */
function Pantalla() {
  const raw = useLocalSearchParams<{ horseId: string }>().horseId;
  const horseId = Array.isArray(raw) ? raw[0] : raw;
  const router = useRouter();
  const { c } = useTheme();
  const toast = useToast();
  const pie = usePieConBarra();
  const { data: ficha, refetch } = useFichaReproduccion(horseId);
  const { refrescando, onRefresh } = useRefrescoManual(refetch);
  const quitar = useQuitarDelPlantel();

  const perfil = ficha?.perfil;
  const subtitulo = ficha
    && ficha.nivel === 'lectura' ? 'Solo lectura' : undefined;

  const pedirQuitar = () => {
    if (!perfil || !ficha) return;
    haptic.medium();
    Alert.alert('Quitar del plantel', `${ficha.horse.name} deja el plantel. Sus servicios quedan en su historia.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => quitar.mutate(perfil.id, {
          onSuccess: () => { haptic.success(); toast.success('Quitado del plantel'); router.back(); },
        }),
      },
    ]);
  };

  // Un aviso de nacimiento trae al potrillo: sin datos reproductivos, va a su ficha.
  if (ficha && !tieneDatosReproductivos(ficha)) return <Redirect href={Routes.caballo(ficha.horse.id) as never} />;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={onRefresh} tintColor={c.textMuted} />}
    >
      <ScreenHeader title={ficha?.horse.name ?? 'Reproducción'} subtitle={subtitulo || undefined} backTo={Routes.reproduccion} />

      {horseId ? <FichaReproductiva horseId={horseId} /> : null}

      {ficha ? (
        <Section>
          <Row title="Ficha del caballo" chevron onPress={() => nav.push(router, Routes.caballo(ficha.horse.id))} />
          {ficha.nivel === 'gestion' && perfil ? (
            <Row title="Quitar del plantel" destructive onPress={pedirQuitar} />
          ) : null}
        </Section>
      ) : null}
    </ScrollView>
  );
}
