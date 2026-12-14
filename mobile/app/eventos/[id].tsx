import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, Pressable, Alert, Linking, useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { ArrowUp, FileText, X } from 'lucide-react-native';

import api from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { formatMoney } from '../../lib/currency';
import { fechaHoraHumana } from '../../lib/fechas';
import { makeEventTypeColors } from '../../lib/colors';
import { useDeleteEvent, EXPENSE_CATEGORIES } from '../../hooks/use-events';
import { useEventComments, useAddEventComment, useDeleteEventComment } from '../../hooks/use-event-comments';
import { useTrainingMetrics, useUpsertTrainingMetrics } from '../../hooks/use-training-metrics';
import { ScreenHeader } from '../../components/ScreenHeader';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { AppImage } from '../../components/AppImage';
import { Avatar } from '../../components/Avatar';
import { useToast } from '../../components/Toast';
import { Section, Row, Card, Button, ios, ui } from '../../components/ui';
import { FotoCaballo } from '../../components/campo/piezas';
import { DISCIPLINAS, EstrellasEsfuerzo, Opcion } from '../../components/entrenamiento/piezas';
import { TileTipo } from '../../components/hoy/tipos';
import { diaCompleto } from '../../components/hoy/formato';
import type { Event } from '../../../packages/shared/src';

type EventoDetalle = Event & { expense_category?: string | null };

/**
 * Busca el evento en lo que la app ya tiene en caché (listado de Eventos,
 * historial del caballo, actividad de Hoy). El listado trae el autor, que
 * `GET /events/:id` no devuelve: por eso se combinan las dos fuentes.
 */
function eventoEnCache(qc: QueryClient, id: string): EventoDetalle | undefined {
  const buscar = (v: unknown): EventoDetalle | undefined => {
    if (!v || typeof v !== 'object') return undefined;
    if (Array.isArray(v)) {
      for (const x of v) {
        if (x && typeof x === 'object' && (x as Event).id === id && 'description' in x) return x as EventoDetalle;
      }
      return undefined;
    }
    for (const val of Object.values(v as Record<string, unknown>)) {
      if (Array.isArray(val)) {
        const r = buscar(val);
        if (r) return r;
      }
    }
    return undefined;
  };
  for (const key of [['events'], ['dashboard']]) {
    for (const [, data] of qc.getQueriesData({ queryKey: key })) {
      const r = buscar(data);
      if (r) return r;
    }
  }
  return undefined;
}

/* ───────────────────────── Métricas ───────────────────────── */

function Metrica({ rotulo, valor, unidad, bajada }: { rotulo: string; valor: string; unidad?: string; bajada?: string }) {
  const { c } = useTheme();
  return (
    <Card style={st.metrica}>
      <Text style={[ios.footnote, { color: c.textMuted, fontWeight: '600' }]}>{rotulo}</Text>
      <Text style={[ios.title1, { color: c.text, fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>
        {valor}
        {unidad ? <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}> {unidad}</Text> : null}
      </Text>
      {bajada ? <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>{bajada}</Text> : null}
    </Card>
  );
}

function MetricasEntrenamiento({ eventId, canEdit }: { eventId: string; canEdit: boolean }) {
  const { c } = useTheme();
  const toast = useToast();
  const { data: m } = useTrainingMetrics(eventId);
  const upsert = useUpsertTrainingMetrics();
  const [editando, setEditando] = useState(false);
  const [duracion, setDuracion] = useState('');
  const [distancia, setDistancia] = useState('');
  const [intensidad, setIntensidad] = useState(0);
  const [disciplina, setDisciplina] = useState('');

  // Los trabajos fijos de la carga del jinete; uno viejo escrito a mano se conserva.
  const trabajos: string[] = [...DISCIPLINAS];
  if (disciplina && !trabajos.includes(disciplina)) trabajos.push(disciplina);

  const hay = !!m && (m.distance_km != null || m.duration_min != null || m.intensity != null || !!m.discipline);
  if (!hay && !canEdit) return null;

  const abrir = () => {
    setDuracion(m?.duration_min != null ? String(m.duration_min) : '');
    setDistancia(m?.distance_km != null ? String(m.distance_km) : '');
    setIntensidad(m?.intensity ?? 0);
    setDisciplina(m?.discipline ?? '');
    setEditando(true);
  };

  const guardar = async () => {
    try {
      await upsert.mutateAsync({
        eventId,
        distance_km: distancia ? parseFloat(distancia.replace(',', '.')) : undefined,
        duration_min: duracion ? parseInt(duracion, 10) : undefined,
        intensity: intensidad > 0 ? intensidad : undefined,
        discipline: disciplina.trim() || undefined,
      });
      haptic.success();
      setEditando(false);
    } catch {
      haptic.error();
      toast.error('No se pudieron guardar las métricas. Probá de nuevo.');
    }
  };

  const editar = canEdit ? (
    <Pressable onPress={() => { haptic.selection(); editando ? setEditando(false) : abrir(); }} hitSlop={8} accessibilityRole="button">
      <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>{editando ? 'Cancelar' : hay ? 'Editar' : 'Agregar'}</Text>
    </Pressable>
  ) : undefined;

  if (editando) {
    const campo = [ios.body, st.campoInput, { color: c.text }];
    return (
      <Section header="Métricas de entrenamiento" headerRight={editar} footer={(
        <Button title="Guardar métricas" onPress={guardar} loading={upsert.isPending} style={{ marginTop: 4 }} />
      )}>
        <View style={st.campo}>
          <Text style={[ios.body, { color: c.text }]}>Duración</Text>
          <TextInput style={campo} value={duracion} onChangeText={setDuracion} keyboardType="number-pad" placeholder="min" placeholderTextColor={c.textFaint} accessibilityLabel="Duración en minutos" />
        </View>
        <View style={st.campo}>
          <Text style={[ios.body, { color: c.text }]}>Distancia</Text>
          <TextInput style={campo} value={distancia} onChangeText={setDistancia} keyboardType="decimal-pad" placeholder="km" placeholderTextColor={c.textFaint} accessibilityLabel="Distancia en kilómetros" />
        </View>
        <View style={st.campo}>
          <Text style={[ios.body, { color: c.text, flex: 1 }]}>Esfuerzo</Text>
          <EstrellasEsfuerzo valor={intensidad} onChange={setIntensidad} size={24} />
        </View>
        <View style={[st.campo, st.campoColumna]}>
          <Text style={[ios.body, { color: c.text }]}>Trabajo</Text>
          <View style={st.trabajos} accessibilityRole="radiogroup">
            {trabajos.map((d) => (
              <Opcion
                key={d}
                label={d}
                sel={disciplina === d}
                compacta
                style={st.trabajo}
                onPress={() => { haptic.selection(); setDisciplina(disciplina === d ? '' : d); }}
              />
            ))}
          </View>
        </View>
      </Section>
    );
  }

  const items: { rotulo: string; valor: string; unidad?: string; bajada?: string }[] = [];
  if (m?.duration_min != null) items.push({ rotulo: 'Duración', valor: String(m.duration_min), unidad: 'min' });
  if (m?.distance_km != null) items.push({ rotulo: 'Distancia', valor: String(m.distance_km), unidad: 'km' });
  if (m?.discipline) items.push({ rotulo: 'Trabajo', valor: m.discipline });
  if (m?.intensity != null) items.push({ rotulo: 'Esfuerzo', valor: String(m.intensity), unidad: 'de 5' });
  const pares = [];
  for (let i = 0; i < items.length; i += 2) pares.push(items.slice(i, i + 2));

  if (!hay) {
    return (
      <Section header="Métricas de entrenamiento">
        <Row title="Cargar trabajo, duración, distancia y esfuerzo" tinted onPress={abrir} />
      </Section>
    );
  }

  return (
    <View>
      <View style={st.headerRow}>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} accessibilityRole="header">Métricas de entrenamiento</Text>
        {editar}
      </View>
      <View style={st.grilla}>
        {pares.map((par, i) => (
          <View key={i} style={st.par}>
            {par.map((x) => <Metrica key={x.rotulo} {...x} />)}
            {par.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

/* ───────────────────────── Comentarios ───────────────────────── */

function Comentarios({ eventId, userId }: { eventId: string; userId?: string }) {
  const { c } = useTheme();
  const toast = useToast();
  const { data: comments } = useEventComments(eventId, true);
  const add = useAddEventComment(eventId);
  const del = useDeleteEventComment(eventId);
  const [texto, setTexto] = useState('');
  const puedeEnviar = !!texto.trim() && !add.isPending;

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    haptic.light();
    try {
      await add.mutateAsync(t);
      setTexto('');
    } catch {
      haptic.error();
      toast.error('No se pudo enviar el comentario. Probá de nuevo.');
    }
  };

  const lista = comments ?? [];
  return (
    <Section
      header="Comentarios"
      headerRight={lista.length > 0 ? <Text style={[ios.subhead, { color: c.textMuted }]}>{lista.length}</Text> : undefined}
      separatorIndent={lista.length > 0 ? 64 : 16}
    >
      {lista.map((cm) => (
        <View key={cm.id} style={st.comentario}>
          <Avatar name={cm.user?.name} size={36} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={st.comentarioHead}>
              <Text style={[ios.subhead, { color: c.text, fontWeight: '600', flexShrink: 1 }]} numberOfLines={1}>{cm.user?.name}</Text>
              <Text style={[ios.footnote, { color: c.textMuted }]}>{fechaHoraHumana(cm.created_at)}</Text>
            </View>
            <Text style={[ios.body, { color: c.text }]}>{cm.text}</Text>
          </View>
          {cm.user_id === userId ? (
            <Pressable
              onPress={() => { haptic.light(); del.mutate(cm.id); }}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Eliminar comentario"
              style={{ paddingTop: 2 }}
            >
              <X size={16} color={c.textMuted} strokeWidth={2.4} />
            </Pressable>
          ) : null}
        </View>
      ))}
      <View key="escribir" style={st.escribir}>
        <TextInput
          style={[ios.body, st.escribirInput, { color: c.text }]}
          value={texto}
          onChangeText={setTexto}
          placeholder="Escribí un comentario…"
          placeholderTextColor={c.textFaint}
          multiline
          accessibilityLabel="Comentario"
        />
        <Pressable
          onPress={enviar}
          disabled={!puedeEnviar}
          style={[st.enviar, { backgroundColor: puedeEnviar ? c.brand : c.surfaceAlt }]}
          accessibilityRole="button"
          accessibilityLabel="Enviar comentario"
          accessibilityState={{ disabled: !puedeEnviar }}
        >
          <ArrowUp size={18} color={puedeEnviar ? c.onBrand : c.textFaint} strokeWidth={2.6} />
        </Pressable>
      </View>
    </Section>
  );
}

/* ───────────────────────── Pantalla ───────────────────────── */

/**
 * Detalle de un evento (render `nativo-evento-detalle`). Antes era una hoja
 * dentro de Eventos; ahora es una pantalla empujada con header nativo, como
 * el resto de los detalles. Datos: `GET /events/:id` (ya existía en el
 * backend) combinado con lo que haya en caché del listado (autor). Métricas
 * de entrenamiento y comentarios con sus hooks de siempre.
 */
export default function EventoDetalleScreen() {
  const raw = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(raw) ? raw[0] : raw;
  const router = useRouter();
  const qc = useQueryClient();
  const { c } = useTheme();
  const { user, can } = useAuth();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tipos = useMemo(() => makeEventTypeColors(c), [c]);
  const deleteEvent = useDeleteEvent();

  const cache = useMemo(() => (id ? eventoEnCache(qc, id) : undefined), [qc, id]);
  const q = useQuery<EventoDetalle>({
    queryKey: ['event-detail', id],
    queryFn: async () => (await api.get(`/events/${id}`)).data,
    enabled: !!id,
    placeholderData: cache,
    staleTime: 15_000,
  });

  const ev: EventoDetalle | undefined = q.data
    ? { ...cache, ...q.data, author: q.data.author ?? cache?.author, horse: q.data.horse ?? cache?.horse } as EventoDetalle
    : cache;

  const borrar = () => {
    if (!ev) return;
    Alert.alert('¿Eliminar este evento?', 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEvent.mutateAsync(ev.id);
            // Que desaparezca también de Inicio (actividad) y de la ficha.
            void qc.invalidateQueries({ queryKey: ['dashboard'] });
            void qc.invalidateQueries({ queryKey: ['activity-photos'] });
            haptic.success();
            toast.success('Evento eliminado');
            router.back();
          } catch {
            haptic.error();
            toast.error('No se pudo eliminar. Probá de nuevo.');
          }
        },
      },
    ]);
  };

  if (!ev) {
    return (
      <>
        <ScreenHeader title="Evento" />
        <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: c.bg }}>
          {q.isError ? <ErrorState onRetry={() => q.refetch()} /> : (
            <View style={{ padding: 20, gap: 14 }}>
              <Skeleton width={160} height={28} />
              <Skeleton height={80} />
              <Skeleton height={160} borderRadius={ui.groupRadius} />
            </View>
          )}
        </ScrollView>
      </>
    );
  }

  const tipo = tipos[ev.type];
  const fotos = (ev.photos ?? []).filter((p) => p.file_type !== 'pdf');
  const pdfs = (ev.photos ?? []).filter((p) => p.file_type === 'pdf');
  const categoria = ev.expense_category ? EXPENSE_CATEGORIES.find((x) => x.value === ev.expense_category)?.label ?? ev.expense_category : null;
  const anchoFoto = width - ui.inset * 2;
  // La hora llega como "HH:MM:SS" (columna time): se muestra "08:30".
  const fecha = [diaCompleto(ev.date), ev.event_time ? String(ev.event_time).slice(0, 5) : null].filter(Boolean).join(', ') || 'Sin fecha';

  return (
    <>
      <ScreenHeader title="Evento" />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ flex: 1, backgroundColor: c.bg }}
        contentContainerStyle={{ paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
      >
        {/* ─── Encabezado: categoría + descripción ─── */}
        <View style={st.cabecera}>
          <View style={st.tipoFila}>
            <TileTipo tipo={ev.type} />
            <Text style={[ios.subhead, { color: tipo?.text ?? c.textMuted, fontWeight: '600' }]}>{tipo?.label ?? ev.type}</Text>
          </View>
          <Text style={[ios.title1, { color: c.text }]} accessibilityRole="header">{ev.description || tipo?.label}</Text>
        </View>

        {/* ─── Datos ─── */}
        <Section style={{ marginTop: 12 }}>
          {ev.horse ? (
            <Row
              title="Caballo"
              right={(
                <View style={st.caballoValor}>
                  <FotoCaballo uri={ev.horse.image_url} nombre={ev.horse.name} size={30} />
                  <Text style={[ios.body, { color: c.textMuted }]} numberOfLines={1}>{ev.horse.name}</Text>
                </View>
              )}
              chevron
              onPress={() => nav.push(router, Routes.caballo(ev.horse!.id))}
            />
          ) : null}
          <Row title="Fecha" value={fecha} />
          {ev.amount != null ? (
            <Row title="Monto" value={formatMoney(ev.amount, ev.currency ?? 'ARS')} valueStyle={{ color: c.text, fontWeight: '600' }} />
          ) : null}
          {categoria ? <Row title="Categoría" value={categoria} /> : null}
          {ev.author?.name ? <Row title="Lo cargó" value={ev.author.name} /> : null}
        </Section>

        {ev.type === 'entrenamiento' ? (
          <MetricasEntrenamiento eventId={ev.id} canEdit={can('events', 'create')} />
        ) : null}

        {/* ─── Fotos ─── */}
        {fotos.length > 0 ? (
          <View>
            <View style={st.headerRow}>
              <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} accessibilityRole="header">Fotos</Text>
              <Text style={[ios.subhead, { color: c.textMuted }]}>{fotos.length}</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingHorizontal: ui.inset }}
              snapToInterval={fotos.length > 1 ? anchoFoto * 0.86 + 10 : undefined}
              decelerationRate="fast"
            >
              {fotos.map((f) => (
                <AppImage
                  key={f.id}
                  source={{ uri: f.url }}
                  style={[st.foto, { width: fotos.length > 1 ? anchoFoto * 0.86 : anchoFoto }]}
                  contentFit="cover"
                  accessibilityLabel="Foto del evento"
                />
              ))}
            </ScrollView>
          </View>
        ) : null}
        {pdfs.length > 0 ? (
          <Section header="Documentos" separatorIndent={58}>
            {pdfs.map((p, i) => (
              <Row
                key={p.id}
                title={pdfs.length > 1 ? `Documento ${i + 1}` : 'Documento PDF'}
                left={<FileText size={22} color={c.brand} strokeWidth={2} />}
                chevron
                onPress={() => { void Linking.openURL(p.url); }}
              />
            ))}
          </Section>
        ) : null}

        <Comentarios eventId={ev.id} userId={user?.id} />

        {can('events', 'delete') ? (
          <Section style={{ marginTop: 28 }}>
            <Row
              title="Eliminar evento"
              destructive
              titleStyle={{ textAlign: 'center' }}
              onPress={borrar}
              disabled={deleteEvent.isPending}
            />
          </Section>
        ) : null}
      </ScrollView>
    </>
  );
}

const st = StyleSheet.create({
  cabecera: { paddingHorizontal: 20, paddingTop: 4, gap: 10 },
  tipoFila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  caballoValor: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 8, flexShrink: 1 },
  headerRow: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    paddingHorizontal: 36, marginTop: 20, marginBottom: 8,
  },
  grilla: { gap: 10, paddingHorizontal: ui.inset },
  par: { flexDirection: 'row', gap: 10 },
  metrica: { flex: 1, minHeight: 96, gap: 4, padding: 14 },
  campo: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16, gap: 12 },
  campoInput: { flex: 1, textAlign: 'right', paddingVertical: 0 },
  campoColumna: { flexDirection: 'column', alignItems: 'stretch', gap: 10, paddingVertical: 12 },
  trabajos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  trabajo: { flexBasis: '30%' },
  foto: { height: 210, borderRadius: ui.groupRadius },
  comentario: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  comentarioHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 2 },
  escribir: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingLeft: 16, paddingRight: 10, paddingVertical: 8, minHeight: ui.rowMin },
  escribirInput: { flex: 1, maxHeight: 120, paddingTop: 6, paddingBottom: 6 },
  enviar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
});
