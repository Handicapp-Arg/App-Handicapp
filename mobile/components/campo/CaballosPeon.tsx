import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useHorses } from '../../hooks/use-horses';
import { useRutinasDelDia, hoyISO } from '../../hooks/use-rutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { PressableScale } from '../PressableScale';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { ErrorState } from '../ErrorState';
import { Skeleton } from '../Skeleton';
import { Card, LargeTitle, ProgressBar, ios, ui } from '../ui';
import { BarraCampo, CampanaAvisos, FotoCaballo } from './piezas';
import { hoyLargo } from './campo-util';
import type { Horse } from '../../../packages/shared/src';

const FOTO = 84;

/** Lista del peón (render nativo-peon-caballos): rutina de hoy y sus caballos. */
export function CaballosPeon() {
  const { c } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const pie = usePieConBarra();
  const hoy = hoyISO();
  const { data: horses, isLoading, isError, refetch } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const rutinas = useRutinasDelDia(ids, hoy);
  const [refrescando, setRefrescando] = useState(false);

  // `hechas`/`total`/`siguiente` vienen del servicio de rutina (hooks/use-rutina).
  const resumen = useMemo(() => {
    let hechas = 0; let total = 0;
    rutinas.forEach((r) => { if (r.data) { hechas += r.data.hechas; total += r.data.total; } });
    return { hechas, total, faltan: total - hechas };
  }, [rutinas]);

  const refrescar = async () => {
    setRefrescando(true);
    await Promise.all([refetch(), qc.invalidateQueries({ queryKey: ['routines'] })]);
    setRefrescando(false);
  };

  const abrir = (h: Horse) => { haptic.light(); router.push(`/(tabs)/caballos/${h.id}/rutina` as never); };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={c.brand} />}
    >
      <BarraCampo><CampanaAvisos /></BarraCampo>
      <LargeTitle title="Caballos" subtitle={hoyLargo(hoy)} />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, gap: 12, marginTop: 16 }}>
          <Skeleton height={130} borderRadius={ui.groupRadius} />
          {[1, 2, 3].map((i) => <Skeleton key={i} height={116} borderRadius={ui.groupRadius} />)}
        </View>
      ) : isError && !horses?.length ? (
        <ErrorState onRetry={refetch} />
      ) : !horses?.length ? (
        <EmptyState icon={HorseIcon} title="Sin caballos asignados" message="Cuando el encargado te asigne uno, aparece acá." />
      ) : (
        <>
          <Card style={st.resumen}>
            <View style={st.resumenTop}>
              <Text style={[ios.headline, { color: c.text }]}>Rutina de hoy</Text>
              <Text style={[ios.headline, { color: resumen.faltan === 0 && resumen.total > 0 ? c.success : c.textMuted }]}>
                {resumen.total === 0 ? '' : resumen.faltan === 0 ? 'Todo hecho' : `Faltan ${resumen.faltan}`}
              </Text>
            </View>
            <Text style={{ marginTop: 8 }} accessibilityLabel={`${resumen.hechas} de ${resumen.total} tareas hechas`}>
              <Text style={[ios.bigNumber, { color: c.text }]}>{resumen.hechas}</Text>
              <Text style={[ios.title3, { color: c.textMuted }]}> de {resumen.total} hechas</Text>
            </Text>
            <ProgressBar value={resumen.total ? resumen.hechas / resumen.total : 0} height={10} style={{ marginTop: 12 }} />
          </Card>

          <Text style={[ios.headline, st.grupo, { color: c.text }]} accessibilityRole="header">Tus caballos</Text>
          <View style={{ paddingHorizontal: ui.inset, gap: 12 }}>
            {horses.map((h, i) => {
              const r = rutinas[i]?.data;
              return (
                <PressableScale
                  key={h.id}
                  scaleTo={0.98}
                  onPress={() => abrir(h)}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.name}${r ? `, ${r.hechas} de ${r.total} hechas` : ''}${r?.siguiente ? `, sigue ${r.siguiente.label}` : ''}`}
                  style={[st.fila, { backgroundColor: c.surface }]}
                >
                  <FotoCaballo uri={h.image_url} nombre={h.name} size={FOTO} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={st.filaTop}>
                      <Text style={[ios.title2, { color: c.text, flex: 1 }]} numberOfLines={1}>{h.name}</Text>
                      {r ? (
                        <Text>
                          <Text style={[ios.title3, { color: c.text, fontWeight: '700' }]}>{r.hechas}</Text>
                          <Text style={[ios.body, { color: c.textMuted }]}> de {r.total}</Text>
                        </Text>
                      ) : null}
                    </View>
                    <ProgressBar value={r && r.total ? r.hechas / r.total : 0} style={{ marginTop: 8 }} />
                    <Text style={[ios.subhead, { color: r && !r.siguiente ? c.success : c.textMuted, marginTop: 8 }]} numberOfLines={1}>
                      {!r ? ' ' : r.siguiente ? `Sigue: ${r.siguiente.label.toLowerCase()}` : 'Todo hecho'}
                    </Text>
                  </View>
                  <ChevronRight size={22} color={c.chevron} strokeWidth={2.6} />
                </PressableScale>
              );
            })}
          </View>
          <Text style={[ios.footnote, st.pie, { color: c.textMuted }]}>Tocá un caballo para tildar su rutina.</Text>
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  resumen: { marginHorizontal: ui.inset, marginTop: 16, padding: 20 },
  resumenTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  grupo: { paddingHorizontal: 20, marginTop: 28, marginBottom: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 116, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, borderRadius: ui.groupRadius },
  filaTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  pie: { paddingHorizontal: 20, marginTop: 12 },
});
