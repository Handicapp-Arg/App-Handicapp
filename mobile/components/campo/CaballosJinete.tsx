import { memo, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, TextInput, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, ChevronRight, Search, X } from 'lucide-react-native';
import { useHorses } from '../../hooks/use-horses';
import { useCampoEntrenamientos, hoyCampo } from '../../hooks/use-campo-entrenamientos';
import type { TrainingHistoryItem } from '../../hooks/use-training-metrics';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { photoScrim } from '../../styles/tokens';
import { AppImage } from '../AppImage';
import { PressableScale } from '../PressableScale';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { ErrorState } from '../ErrorState';
import { Skeleton } from '../Skeleton';
import { HorseGlyph, LargeTitle, PhotoChip, ios, ui } from '../ui';
import { BarraCampo, CampanaAvisos } from './piezas';
import { horaCorta, necesitaAtencion } from './campo-util';
import { chipSanitario, subtituloCaballo } from '../caballo/CabeceraFicha';
import type { Horse } from '../../../packages/shared/src';

type Filtro = 'todos' | 'pendientes' | 'atencion';
const ALTO_TARJETA = 256;

/** Lista del jinete (render nativo-jinete-caballos). */
export function CaballosJinete() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  const hoy = hoyCampo();
  const { data: horses, isLoading, isError, refetch, isRefetching } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const ent = useCampoEntrenamientos(ids);
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');

  const ultimaDeHoy = (id: string): TrainingHistoryItem | undefined => ent.delDia(id, hoy)[0];
  const lista = horses ?? [];
  const entrenadosHoy = lista.filter((h) => ultimaDeHoy(h.id)).length;
  const sinEntrenar = lista.length - entrenadosHoy;
  const atencion = lista.filter((h) => necesitaAtencion(h.health)).length;

  const visibles = lista.filter((h) => {
    if (q.trim() && !h.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (filtro === 'pendientes') return !ultimaDeHoy(h.id);
    if (filtro === 'atencion') return necesitaAtencion(h.health);
    return true;
  });

  const filtros: { key: Filtro; label: string; n: number; punto?: string }[] = [
    { key: 'todos', label: 'Todos', n: lista.length },
    { key: 'pendientes', label: 'Sin entrenar hoy', n: sinEntrenar, punto: c.sys.gray },
    { key: 'atencion', label: 'Necesitan atención', n: atencion, punto: c.sys.red },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); ent.refetch(); }} tintColor={c.brand} />}
    >
      <BarraCampo><CampanaAvisos /></BarraCampo>
      <LargeTitle
        title="Caballos"
        subtitle={lista.length ? `${lista.length} ${lista.length === 1 ? 'asignado' : 'asignados'} · ${entrenadosHoy} de ${lista.length} entrenados hoy` : undefined}
      />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, gap: 12, marginTop: 16 }}>
          {[1, 2].map((i) => <Skeleton key={i} height={ALTO_TARJETA} borderRadius={28} />)}
        </View>
      ) : isError && !lista.length ? (
        <ErrorState onRetry={refetch} />
      ) : !lista.length ? (
        <EmptyState icon={HorseIcon} title="Sin caballos asignados" message="Cuando el encargado te asigne uno, aparece acá." />
      ) : (
        <>
          <View style={[st.buscador, { backgroundColor: c.surfaceAlt }]}>
            <Search size={18} color={c.textMuted} strokeWidth={2.2} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Buscar"
              placeholderTextColor={c.textFaint}
              style={[ios.body, { flex: 1, color: c.text, paddingVertical: 0 }]}
              returnKeyType="search"
              accessibilityLabel="Buscar caballo"
            />
            {q ? (
              <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Borrar búsqueda">
                <X size={18} color={c.textMuted} strokeWidth={2.2} />
              </Pressable>
            ) : null}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.filtros}>
            {filtros.map((f) => {
              const sel = filtro === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => { haptic.selection(); setFiltro(f.key); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${f.label}, ${f.n}`}
                  style={[st.filtro, { backgroundColor: sel ? c.brand : c.surface }]}
                >
                  {f.punto && !sel ? <View style={[st.punto, { backgroundColor: f.punto }]} /> : null}
                  <Text style={[ios.subhead, { fontWeight: '600', color: sel ? c.onBrand : c.text }]}>{f.label}</Text>
                  <Text style={[ios.subhead, { fontWeight: '600', color: sel ? c.onBrand : c.textMuted, opacity: sel ? 0.85 : 1 }]}>{f.n}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={{ paddingHorizontal: ui.inset, gap: 12 }}>
            {visibles.map((h) => (
              <TarjetaJinete
                key={h.id}
                horse={h}
                monta={ultimaDeHoy(h.id)}
                onAbrir={() => { haptic.light(); router.push(`/(tabs)/caballos/${h.id}/historial` as never); }}
                onRegistrar={() => { haptic.light(); router.push(`/nuevo-entrenamiento?horse_id=${h.id}` as never); }}
              />
            ))}
            {!visibles.length ? (
              q.trim()
                ? <EmptyState compact icon={Search} title="Sin resultados" message="Ningún caballo con ese nombre." />
                : filtro === 'pendientes'
                  ? <EmptyState compact icon={Check} title="Ya entrenaste a todos" message="No queda ningún caballo sin entrenar hoy." />
                  : <EmptyState compact icon={Check} title="Todos están bien" message="Ningún caballo necesita atención." />
            ) : null}
          </View>
          <Text style={[ios.footnote, { color: c.textMuted, paddingHorizontal: 20, marginTop: 12 }]}>Ves los caballos que te asignaron.</Text>
        </>
      )}
    </ScrollView>
  );
}

/** Tarjeta de foto a sangre con el estado de salud y el entrenamiento de hoy. */
const TarjetaJinete = memo(function TarjetaJinete({ horse, monta, onAbrir, onRegistrar }: {
  horse: Horse; monta?: TrainingHistoryItem; onAbrir: () => void; onRegistrar: () => void;
}) {
  const { c } = useTheme();
  const salud = chipSanitario(horse.health);
  const sub = subtituloCaballo(horse);
  const textoMonta = monta
    ? ['Hoy' + (monta.event_time ? ` ${horaCorta(monta.event_time)}` : ''), monta.discipline, monta.duration_min != null ? `${monta.duration_min} min` : null]
      .filter(Boolean).join(' · ')
    : 'Entrenamiento pendiente';
  return (
    <PressableScale
      scaleTo={0.98}
      onPress={onAbrir}
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}. ${salud?.label ?? ''}. ${textoMonta}`}
      style={[st.tarjeta, { backgroundColor: c.surfaceAlt }]}
    >
      {horse.image_url
        ? <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} />
        : <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><HorseGlyph size={72} color={c.textFaint} /></View>}
      <LinearGradient colors={[...photoScrim]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.35 }} end={{ x: 0, y: 1 }} />
      {salud ? <PhotoChip label={salud.label} tone={salud.tone} style={st.chip} /> : null}
      <View style={st.pieTarjeta}>
        <Text style={st.nombre} numberOfLines={1}>{horse.name}</Text>
        {sub ? <Text style={st.sub} numberOfLines={1}>{sub}</Text> : null}
        <View style={st.filaPie}>
          {monta ? (
            <View style={st.pildora} accessibilityLabel={textoMonta}>
              <View style={[st.tildeChica, { backgroundColor: c.sys.green }]}><Check size={12} color="#fff" strokeWidth={3.4} /></View>
              <Text style={st.pildoraTexto} numberOfLines={1}>{textoMonta}</Text>
            </View>
          ) : (
            <Pressable
              onPress={onRegistrar}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Registrar entrenamiento de ${horse.name}`}
              style={({ pressed }) => [st.pildora, pressed && { opacity: 0.7 }]}
            >
              <View style={st.aro} />
              <Text style={st.pildoraTexto} numberOfLines={1}>Entrenamiento pendiente</Text>
            </Pressable>
          )}
          <View style={st.flecha}><ChevronRight size={18} color="#fff" strokeWidth={2.6} /></View>
        </View>
      </View>
    </PressableScale>
  );
});

const st = StyleSheet.create({
  buscador: { marginHorizontal: ui.inset, marginTop: 12, height: 40, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 },
  filtros: { paddingHorizontal: ui.inset, gap: 8, paddingVertical: 14 },
  filtro: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  tarjeta: { height: ALTO_TARJETA, borderRadius: 28, overflow: 'hidden' },
  chip: { position: 'absolute', top: 14, left: 14 },
  pieTarjeta: { position: 'absolute', left: 18, right: 14, bottom: 14 },
  nombre: { color: '#fff', fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.44 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 13, lineHeight: 18, fontWeight: '500' },
  filaPie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 10 },
  pildora: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingHorizontal: 12, borderRadius: 999, flexShrink: 1,
    backgroundColor: 'rgba(0,0,0,0.35)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.45)',
  },
  pildoraTexto: { color: '#fff', fontSize: 15, fontWeight: '600', flexShrink: 1 },
  tildeChica: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  aro: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#fff' },
  flecha: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
});
