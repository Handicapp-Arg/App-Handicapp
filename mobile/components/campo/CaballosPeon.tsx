import { memo, useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { Check, ChevronRight, RotateCw, Search } from 'lucide-react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useHorses } from '../../hooks/use-horses';
import { useRutinasDelDia, useTildarTarea, hoyISO } from '../../hooks/use-rutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { PressableScale } from '../PressableScale';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { ErrorState } from '../ErrorState';
import { Skeleton } from '../Skeleton';
import { useToast } from '../Toast';
import { CheckCircle, LargeTitle, ProgressBar, ios, ui } from '../ui';
import { AccesoRapido, ACCESO_BOTON, ACCESO_BUSCADOR } from './AccesoRapido';
import { CargaPeon } from './CargaPeon';
import { BarraCampo, CampanaAvisos, FotoCaballo } from './piezas';
import { coincideCaballo, etiquetaNumero, hoyLargo } from './campo-util';
import { useCargaPedida } from './carga-pendiente';
import { rutinaPeon, type RutinaPeon } from './rutina-peon';
import type { Horse } from '../../../packages/shared/src';

const FOTO = 84;

/**
 * Lista del peón: arriba, escanear el QR o buscar por nombre o número; abajo,
 * sus caballos con el avance de hoy. Cada tarjeta tiene un botón grande para
 * tildar la tarea que sigue sin entrar; tocar el caballo abre la carga rápida
 * (`CargaPeon`) con las siete tareas, "Algo raro", foto y nota.
 */
export function CaballosPeon() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const pie = usePieConBarra();
  const hoy = hoyISO();
  const { data: horses, isLoading, isError, refetch } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const rutinas = useRutinasDelDia(ids, hoy);
  const [refrescando, setRefrescando] = useState(false);
  const [q, setQ] = useState('');
  const [abiertoId, setAbiertoId] = useState<string | null>(null);

  // El escáner (QR o número) pide abrir la carga de un caballo y vuelve acá.
  useCargaPedida(useCallback((id: string) => { setQ(''); setAbiertoId(id); }, []));

  // Avance de cada caballo contando solo las tareas del peón (rutina-peon).
  const porCaballo = useMemo(() => {
    const m: Record<string, RutinaPeon | undefined> = {};
    ids.forEach((id, i) => { m[id] = rutinaPeon(rutinas[i]?.data, horses?.[i]); });
    return m;
    // `rutinas` cambia de identidad en cada render: alcanza con cuándo se actualizó cada una.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, rutinas.map((r) => r.dataUpdatedAt).join(',')]);

  // Rutinas que no cargaron: la tarjeta ofrece reintentar en vez de quedar en blanco.
  const conError = useMemo(() => {
    const m: Record<string, boolean> = {};
    ids.forEach((id, i) => { m[id] = !!rutinas[i]?.isError && !rutinas[i]?.data; });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, rutinas.map((r) => `${r.isError}`).join(',')]);
  const todasConError = ids.length > 0 && ids.every((id) => conError[id]);
  const reintentarRutinas = useCallback(() => {
    void qc.invalidateQueries({ queryKey: ['routines'] });
  }, [qc]);

  const resumen = useMemo(() => {
    let hechas = 0; let total = 0;
    Object.values(porCaballo).forEach((r) => { if (r) { hechas += r.hechas; total += r.total; } });
    return { hechas, total, faltan: total - hechas };
  }, [porCaballo]);

  const refrescar = async () => {
    setRefrescando(true);
    await Promise.all([refetch(), qc.invalidateQueries({ queryKey: ['routines'] })]);
    setRefrescando(false);
  };

  const abrir = useCallback((id: string) => { haptic.light(); setAbiertoId(id); }, []);
  const cerrar = useCallback(() => setAbiertoId(null), []);

  const visibles = useMemo(() => (horses ?? []).filter((h) => coincideCaballo(h, q)), [horses, q]);
  const abierto = abiertoId ? (horses ?? []).find((h) => h.id === abiertoId) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={c.brand} />}
        // Con la carga abierta, la lista de abajo no existe para el lector de pantalla.
        importantForAccessibility={abierto ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={!!abierto}
      >
        <BarraCampo><CampanaAvisos /></BarraCampo>
        <LargeTitle title="Caballos" subtitle={hoyLargo(hoy)} />

        {isLoading ? (
          <View style={{ paddingHorizontal: ui.inset, gap: 10, marginTop: 14 }}>
            <Skeleton height={ACCESO_BOTON} borderRadius={22} />
            <Skeleton height={ACCESO_BUSCADOR} borderRadius={22} />
            {[1, 2, 3].map((i) => <Skeleton key={i} height={190} borderRadius={ui.groupRadius} />)}
          </View>
        ) : isError && !horses?.length ? (
          <ErrorState onRetry={refetch} />
        ) : !horses?.length ? (
          <EmptyState icon={HorseIcon} title="Sin caballos asignados" message="Cuando el encargado te asigne uno, aparece acá." />
        ) : (
          <>
            <AccesoRapido valor={q} onChange={setQ} style={{ marginTop: 14 }} />

            {todasConError ? (
              <ErrorState compact titulo="No pudimos cargar las tareas de hoy" onRetry={reintentarRutinas} />
            ) : (
              <View style={st.resumen} accessibilityLabel={`${resumen.hechas} de ${resumen.total} tareas hechas hoy`}>
                <View style={st.resumenTop}>
                  <Text style={[ios.headline, { color: c.text }]}>Hoy</Text>
                  <Text style={[ios.headline, { color: resumen.faltan === 0 && resumen.total > 0 ? c.success : c.textMuted }]}>
                    {resumen.total === 0 ? '' : resumen.faltan === 0 ? 'Todo hecho' : `Faltan ${resumen.faltan}`}
                  </Text>
                </View>
                <ProgressBar value={resumen.total ? resumen.hechas / resumen.total : 0} height={10} style={{ marginTop: 8 }} />
              </View>
            )}

            <View style={{ paddingHorizontal: ui.inset, gap: 12 }}>
              {visibles.map((h) => (
                <TarjetaPeon key={h.id} horse={h} rutina={porCaballo[h.id]} error={conError[h.id]} hoy={hoy} onAbrir={abrir} onReintentar={reintentarRutinas} />
              ))}
              {!visibles.length ? (
                <EmptyState compact icon={Search} title="Sin resultados" message="Probá con otro nombre o número." />
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      {abierto ? <CargaPeon key={abierto.id} horse={abierto} onCerrar={cerrar} /> : null}
    </View>
  );
}

/**
 * Un caballo del peón: foto grande, nombre, número y avance (abre la carga) y,
 * debajo, un botón grande que tilda la tarea que sigue.
 */
const TarjetaPeon = memo(function TarjetaPeon({ horse, rutina, error, hoy, onAbrir, onReintentar }: {
  horse: Horse; rutina: RutinaPeon | undefined; error?: boolean; hoy: string;
  onAbrir: (id: string) => void; onReintentar: () => void;
}) {
  const { c } = useTheme();
  const toast = useToast();
  const tildar = useTildarTarea(horse.id, hoy);
  const numero = etiquetaNumero(horse);
  const sigue = rutina?.siguiente;
  const todoHecho = !!rutina && rutina.total > 0 && !sigue;

  const tildarSiguiente = () => {
    if (!sigue || !rutina) return;
    if (rutina.hechas + 1 === rutina.total) haptic.success(); else haptic.medium();
    tildar.mutate(
      { tarea: sigue.key, hecha: true },
      {
        onSuccess: (res) => { if (res.resultado === 'en_cola') toast.info('Sin señal: se manda sola cuando vuelva'); },
        onError: () => { haptic.error(); toast.error('No se pudo guardar. Probá de nuevo.'); },
      },
    );
  };

  return (
    <View style={[st.tarjeta, { backgroundColor: c.surface }]}>
      <PressableScale
        scaleTo={0.98}
        onPress={() => onAbrir(horse.id)}
        accessibilityRole="button"
        accessibilityLabel={`${horse.name}${numero ? `, ${numero}` : ''}${rutina ? `, ${rutina.hechas} de ${rutina.total} hechas` : ''}. Abrir sus tareas`}
        style={st.fila}
      >
        <FotoCaballo uri={horse.image_url} nombre={horse.name} size={FOTO} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[ios.title2, { color: c.text }]} numberOfLines={1}>{horse.name}</Text>
          <View style={st.filaDato}>
            {numero ? <Text style={[ios.headline, { color: c.textMuted }]} numberOfLines={1}>{numero}</Text> : null}
            {rutina ? (
              <Text style={[ios.headline, { color: todoHecho ? c.success : c.text, fontVariant: ['tabular-nums'] }]}>
                {rutina.hechas} de {rutina.total}
              </Text>
            ) : null}
          </View>
          <ProgressBar value={rutina && rutina.total ? rutina.hechas / rutina.total : 0} style={{ marginTop: 8 }} />
        </View>
        <ChevronRight size={24} color={c.chevron} strokeWidth={2.6} />
      </PressableScale>

      {error && !rutina ? (
        // La rutina no cargó: en vez de un botón en blanco, reintentar.
        <PressableScale
          scaleTo={0.97}
          onPress={() => { haptic.light(); onReintentar(); }}
          accessibilityRole="button"
          accessibilityLabel={`No cargaron las tareas de ${horse.name}. Reintentar`}
          style={[st.rapido, { backgroundColor: c.surfaceAlt }]}
        >
          <RotateCw size={26} color={c.text} strokeWidth={2.4} />
          <Text style={[st.rapidoTexto, { color: c.text }]} numberOfLines={1}>Reintentar</Text>
        </PressableScale>
      ) : todoHecho ? (
        <View style={[st.rapido, { backgroundColor: c.successSoft }]} accessibilityLabel="Todo hecho">
          <Check size={24} color={c.success} strokeWidth={3} />
          <Text style={[st.rapidoTexto, { color: c.success }]}>Todo hecho</Text>
        </View>
      ) : (
        <PressableScale
          scaleTo={0.97}
          onPress={tildarSiguiente}
          disabled={!sigue}
          accessibilityRole="button"
          accessibilityLabel={sigue ? `Tildar ${sigue.label} de ${horse.name}` : 'Cargando tareas'}
          style={[st.rapido, { backgroundColor: c.surfaceAlt }]}
        >
          <CheckCircle done={false} size={36} />
          <Text style={[st.rapidoTexto, { color: c.text }]} numberOfLines={1}>{sigue ? sigue.label : ' '}</Text>
        </PressableScale>
      )}
    </View>
  );
});

const st = StyleSheet.create({
  resumen: { paddingHorizontal: 20, marginTop: 20, marginBottom: 14 },
  resumenTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tarjeta: { borderRadius: ui.groupRadius, padding: 12, gap: 10 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 92, paddingLeft: 2, paddingRight: 2 },
  filaDato: { flexDirection: 'row', alignItems: 'baseline', gap: 12, marginTop: 2 },
  rapido: { height: 64, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14 },
  rapidoTexto: { fontSize: 20, lineHeight: 25, fontWeight: '600', letterSpacing: -0.4, flex: 1 },
});
