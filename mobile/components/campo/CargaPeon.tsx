import { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, BackHandler } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ChevronLeft } from 'lucide-react-native';
import { useRutinaDelDia, useTildarTarea, hoyISO, type TareaDelDia } from '../../hooks/use-rutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { duration } from '../../styles/motion';
import { PressableScale } from '../PressableScale';
import { Skeleton } from '../Skeleton';
import { ErrorState } from '../ErrorState';
import { useToast } from '../Toast';
import { ProgressBar, Section, ios, ui } from '../ui';
import { AccionesPeon } from './AccionesPeon';
import { FilaTarea, FotoCaballo, SANGRIA_TAREA } from './piezas';
import { etiquetaNumero } from './campo-util';
import { rutinaPeon } from './rutina-peon';
import type { Horse } from '../../../packages/shared/src';

/**
 * Carga rápida del peón: UN caballo, sus siete tareas de hoy como filas altas
 * con tilde grande, y abajo "Algo raro", foto y nota. Nada más.
 *
 * Se dibuja encima de la lista (no es otra ruta): al cerrar, la lista queda
 * donde estaba y el siguiente caballo está a un toque. Cada tilde se guarda
 * sola; sin señal queda en la cola del teléfono.
 */
export function CargaPeon({ horse, onCerrar }: { horse: Horse; onCerrar: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const toast = useToast();
  const hoy = hoyISO();
  const { data: completa, isLoading, isError, refetch } = useRutinaDelDia(horse.id, hoy);
  const tildar = useTildarTarea(horse.id, hoy);
  const rutina = rutinaPeon(completa, horse);
  const numero = etiquetaNumero(horse);

  // Atrás de Android cierra la carga, no la app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onCerrar(); return true; });
    return () => sub.remove();
  }, [onCerrar]);

  const onTildar = (t: TareaDelDia) => {
    if (!rutina) return;
    const hecha = !t.hecha;
    if (hecha && rutina.hechas + 1 === rutina.total) haptic.success();
    else if (hecha) haptic.medium();
    else haptic.selection();
    tildar.mutate(
      { tarea: t.key, hecha },
      {
        onSuccess: (res) => { if (res.resultado === 'en_cola') toast.info('Sin señal: se manda sola cuando vuelva'); },
        onError: () => { haptic.error(); toast.error('No se pudo guardar. Probá de nuevo.'); },
      },
    );
  };

  const cerrar = () => { haptic.light(); onCerrar(); };
  const todoHecho = !!rutina && rutina.total > 0 && rutina.hechas === rutina.total;

  return (
    <Animated.View
      entering={FadeIn.duration(duration.base)}
      style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}
      accessibilityViewIsModal
    >
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <PressableScale
          scaleTo={0.96}
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel="Volver a la lista de caballos"
          style={[st.volver, { backgroundColor: c.surface }]}
        >
          <ChevronLeft size={26} color={c.text} strokeWidth={2.6} />
          <Text style={[ios.headline, { color: c.text }]}>Caballos</Text>
        </PressableScale>

        <View style={st.cabeza}>
          <FotoCaballo uri={horse.image_url} nombre={horse.name} size={76} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[ios.largeTitle, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">
              {horse.name}
            </Text>
            {numero ? <Text style={[ios.title3, { color: c.textMuted }]} numberOfLines={1}>{numero}</Text> : null}
          </View>
        </View>

        <View style={st.avance} accessibilityLabel={rutina ? `${rutina.hechas} de ${rutina.total} hechas` : undefined}>
          <ProgressBar value={rutina && rutina.total ? rutina.hechas / rutina.total : 0} height={10} style={{ flex: 1 }} />
          <Text style={[ios.headline, { color: todoHecho ? c.success : c.text, fontVariant: ['tabular-nums'] }]}>
            {rutina ? (todoHecho ? 'Todo hecho' : `${rutina.hechas} de ${rutina.total}`) : ' '}
          </Text>
        </View>

        {isError && !rutina ? (
          // Sin rutina por un error: no dejar la carga girando para siempre.
          <ErrorState compact onRetry={() => { void refetch(); }} />
        ) : isLoading || !rutina ? (
          <View style={{ paddingHorizontal: ui.inset, marginTop: 16 }}>
            <Skeleton height={72 * 7} borderRadius={ui.groupRadius} />
          </View>
        ) : (
          <Section style={{ marginTop: 16 }} separatorIndent={SANGRIA_TAREA}>
            {rutina.tareas.map((t) => (
              <FilaTarea
                key={t.key}
                titulo={t.label}
                hecha={t.hecha}
                detalle={t.hecha ? [t.autor, t.hora].filter(Boolean).join(' · ') || undefined : undefined}
                onPress={() => onTildar(t)}
              />
            ))}
          </Section>
        )}

        {completa?.pendiente ? (
          <Text style={[ios.subhead, st.aviso, { color: c.warning }]}>Sin señal: se manda después.</Text>
        ) : null}

        <AccionesPeon horseId={horse.id} nota={completa?.observaciones ?? null} />

        <PressableScale
          scaleTo={0.97}
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel="Listo, volver a la lista"
          style={[st.listo, { backgroundColor: c.brand }]}
        >
          <Text style={[st.listoTexto, { color: c.onBrand }]}>Listo</Text>
        </PressableScale>
      </ScrollView>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  volver: {
    alignSelf: 'flex-start', marginLeft: ui.inset, height: 52, borderRadius: 26,
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 10, paddingRight: 20,
  },
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, marginTop: 18 },
  avance: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, marginTop: 16 },
  aviso: { paddingHorizontal: 20, marginTop: 10, fontWeight: '600' },
  listo: { marginHorizontal: ui.inset, marginTop: 20, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  listoTexto: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4 },
});
