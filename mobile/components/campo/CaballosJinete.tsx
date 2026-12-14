import { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useRefrescoManual } from '../hoy/useRefrescoManual';
import { useRouter } from 'expo-router';
import { nav } from '../../lib/routes';
import { Check, ChevronRight, Search, TriangleAlert } from 'lucide-react-native';
import { useHorses } from '../../hooks/use-horses';
import { useCampoEntrenamientos, hoyCampo } from '../../hooks/use-campo-entrenamientos';
import type { TrainingHistoryItem } from '../../hooks/use-training-metrics';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { PressableScale } from '../PressableScale';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { ErrorState } from '../ErrorState';
import { Skeleton } from '../Skeleton';
import { LargeTitle, Row, Section, ios, ui } from '../ui';
import { ActionSheet, type Accion } from '../ActionSheet';
import { AccesoRapido, ACCESO_BOTON, ACCESO_BUSCADOR } from './AccesoRapido';
import { BarraCampo, CampanaAvisos, FotoCaballo } from './piezas';
import { coincideCaballo, etiquetaNumero, horaCorta, respuestaDe } from './campo-util';
import type { Horse } from '../../../packages/shared/src';

const FOTO = 84;
const ALTO_FILA = 112;

/**
 * Lista del jinete: lo que tiene que hacer hoy. Arriba, escanear el QR o buscar
 * por nombre o número; abajo, los caballos que le falta trabajar y, después,
 * los que ya trabajó. Tocar un caballo abre la carga del entrenamiento
 * (`/nuevo-entrenamiento`). Nada de rutinas de limpieza ni de sanidad.
 *
 * Al pie, una sola fila "Mis entrenamientos": lleva al historial del caballo
 * (con "Tu progreso"), sin sumar botones a cada fila.
 */
export function CaballosJinete() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  const hoy = hoyCampo();
  const { data: horses, isLoading, isError, refetch } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const ent = useCampoEntrenamientos(ids);
  const [q, setQ] = useState('');
  const [elegirHistorial, setElegirHistorial] = useState(false);
  const { refrescando, onRefresh } = useRefrescoManual(() => Promise.all([refetch(), ent.refetch()]));

  const lista = horses ?? [];
  const ultimaDeHoy = (id: string): TrainingHistoryItem | undefined => ent.delDia(id, hoy)[0];
  const visibles = lista.filter((h) => coincideCaballo(h, q));
  const pendientes = visibles.filter((h) => !ultimaDeHoy(h.id));
  const hechos = visibles.filter((h) => !!ultimaDeHoy(h.id));
  const faltan = lista.filter((h) => !ultimaDeHoy(h.id)).length;

  const cargar = useCallback((id: string) => {
    haptic.light();
    nav.push(router, `/nuevo-entrenamiento?horse_id=${id}`);
  }, [router]);

  // El historial es por caballo: con uno solo se entra directo; con varios, se elige.
  const verHistorial = useCallback((id: string) => {
    nav.push(router, `/(tabs)/caballos/${id}/historial`);
  }, [router]);
  const misEntrenamientos = () => {
    if (lista.length === 1) verHistorial(lista[0].id);
    else setElegirHistorial(true);
  };
  const caballosHistorial: Accion[] = useMemo(() => (horses ?? []).map((h) => ({
    label: [h.name, etiquetaNumero(h)].filter(Boolean).join(' · '),
    onPress: () => verHistorial(h.id),
  })), [horses, verHistorial]);
  const cerrarHistorial = useCallback(() => setElegirHistorial(false), []);

  const subtitulo = !lista.length ? undefined
    : faltan === 0 ? 'Ya trabajaste todos'
      : `${faltan === 1 ? 'Falta' : 'Faltan'} ${faltan} de ${lista.length}`;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={onRefresh} tintColor={c.textMuted} />}
    >
      <BarraCampo><CampanaAvisos /></BarraCampo>
      <LargeTitle title="Caballos" subtitle={subtitulo} />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, gap: 10, marginTop: 14 }}>
          <Skeleton height={ACCESO_BOTON} borderRadius={22} />
          <Skeleton height={ACCESO_BUSCADOR} borderRadius={22} />
          {[1, 2, 3].map((i) => <Skeleton key={i} height={ALTO_FILA} borderRadius={ui.groupRadius} />)}
        </View>
      ) : isError && !lista.length ? (
        <ErrorState onRetry={refetch} />
      ) : !lista.length ? (
        <EmptyState icon={HorseIcon} title="Sin caballos asignados" message="Cuando el encargado te asigne uno, aparece acá." />
      ) : (
        <>
          <AccesoRapido valor={q} onChange={setQ} style={{ marginTop: 14 }} />

          {pendientes.length ? (
            <>
              <Text style={[ios.headline, st.grupo, { color: c.text }]} accessibilityRole="header">Para trabajar</Text>
              <View style={st.lista}>
                {pendientes.map((h) => <FilaJinete key={h.id} horse={h} onCargar={cargar} />)}
              </View>
            </>
          ) : null}

          {hechos.length ? (
            <>
              <Text style={[ios.headline, st.grupo, { color: c.textMuted }]} accessibilityRole="header">Ya trabajados</Text>
              <View style={st.lista}>
                {hechos.map((h) => <FilaJinete key={h.id} horse={h} monta={ultimaDeHoy(h.id)} onCargar={cargar} />)}
              </View>
            </>
          ) : null}

          {!visibles.length ? (
            <EmptyState compact icon={Search} title="Sin resultados" message="Probá con otro nombre o número." />
          ) : null}

          {/* Acceso discreto al historial y a "Tu progreso". */}
          {!q.trim() ? (
            <Section style={{ marginTop: 28 }}>
              <Row title="Mis entrenamientos" chevron onPress={misEntrenamientos} accessibilityLabel="Mis entrenamientos: historial y progreso" />
            </Section>
          ) : null}
        </>
      )}

      <ActionSheet
        visible={elegirHistorial}
        onClose={cerrarHistorial}
        title="Mis entrenamientos"
        acciones={caballosHistorial}
      />
    </ScrollView>
  );
}

/** Fila alta de un caballo: foto, nombre, número y cómo viene hoy. Toda la fila carga el entrenamiento. */
const FilaJinete = memo(function FilaJinete({ horse, monta, onCargar }: {
  horse: Horse; monta?: TrainingHistoryItem; onCargar: (id: string) => void;
}) {
  const { c } = useTheme();
  const numero = etiquetaNumero(horse);
  // "Algo raro" no se lee como un trabajo más: va con aviso, no con el tilde verde.
  const raro = respuestaDe(monta?.description) === 'Algo raro';
  const textoMonta = monta
    ? [monta.discipline, monta.duration_min != null ? `${monta.duration_min} min` : null, respuestaDe(monta.description), monta.event_time ? horaCorta(monta.event_time) : null]
      .filter(Boolean).join(' · ') || 'Hecho'
    : 'Cargar trabajo';
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={() => onCargar(horse.id)}
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}${numero ? `, ${numero}` : ''}. ${monta ? `Ya trabajado: ${textoMonta}. Cargar otro trabajo` : 'Cargar trabajo'}`}
      style={[st.fila, { backgroundColor: c.surface }]}
    >
      <FotoCaballo uri={horse.image_url} nombre={horse.name} size={FOTO} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[ios.title2, { color: c.text }]} numberOfLines={1}>{horse.name}</Text>
        {numero ? <Text style={[ios.headline, { color: c.textMuted }]} numberOfLines={1}>{numero}</Text> : null}
        <View style={st.estado}>
          {raro ? <TriangleAlert size={18} color={c.warning} strokeWidth={2.6} />
            : monta ? <Check size={18} color={c.success} strokeWidth={3.2} /> : null}
          <Text style={[ios.callout, { color: raro ? c.warning : monta ? c.success : c.textMuted, fontWeight: '600', flexShrink: 1 }]} numberOfLines={1}>
            {textoMonta}
          </Text>
        </View>
      </View>
      <ChevronRight size={24} color={c.chevron} strokeWidth={2.6} />
    </PressableScale>
  );
});

const st = StyleSheet.create({
  grupo: { paddingHorizontal: 20, marginTop: 24, marginBottom: 10 },
  lista: { paddingHorizontal: ui.inset, gap: 12 },
  fila: {
    flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: ALTO_FILA,
    paddingVertical: 14, paddingLeft: 14, paddingRight: 14, borderRadius: ui.groupRadius,
  },
  estado: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
