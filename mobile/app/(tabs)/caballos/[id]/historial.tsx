import { useState, useMemo, memo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, RefreshControl, Alert, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowUp, X, Activity, StickyNote, Trash2,
} from 'lucide-react-native';

import { useCaballoFicha } from '../../../../components/caballo/useCaballoFicha';
import { usePermisosMedicos } from '../../../../hooks/use-medical';
import { useEventsByHorse, useDeleteEvent } from '../../../../hooks/use-events';
import { useEventComments, useAddEventComment, useDeleteEventComment } from '../../../../hooks/use-event-comments';
import { TrainingMetricsPanel } from '../../../../components/TrainingMetricsPanel';
import { Avatar } from '../../../../components/Avatar';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { useToast } from '../../../../components/Toast';
import { formatCurrency } from '../../../../lib/currency';
import { makeEventTypeColors, type EventTypeStyle } from '../../../../lib/colors';
import { hora } from '../../../../lib/fechas';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { nav } from '../../../../lib/routes';
import { useListaProgresiva, recortarGrupos } from '../../../../lib/lista-progresiva';
import { EmptyState } from '../../../../components/EmptyState';
import { FormSheet } from '../../../../components/FormSheet';
import { SwipeableRow } from '../../../../components/SwipeableRow';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { FichaCargando, FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { claveMes, diaCorto, tituloMes } from '../../../../components/caballo/fechasFicha';
import { ProgresoJinete } from '../../../../components/campo/ProgresoJinete';
import { veFinanzasDelCaballo } from '../../../../components/caballo/permisos';
import { ICONO_TIPO } from '../../../../components/hoy/tipos';
import { HorseGlyph, IconTile, Row, Section, ios } from '../../../../components/ui';
import { AppImage } from '../../../../components/AppImage';
import type { Event } from '../../../../../packages/shared/src';


/**
 * Filtros del historial. Agrupan tipos del backend, no inventan categorías:
 * "Trabajo" junta entrenamiento y tarea porque para el usuario son lo mismo.
 */
const FILTROS: { key: string; label: string; tipos: string[] | null }[] = [
  { key: 'todo',    label: 'Todo',    tipos: null },
  { key: 'salud',   label: 'Salud',   tipos: ['salud'] },
  { key: 'trabajo', label: 'Trabajo', tipos: ['entrenamiento', 'tarea'] },
  { key: 'gastos',  label: 'Gastos',  tipos: ['gasto'] },
  { key: 'notas',   label: 'Notas',   tipos: ['nota'] },
];

type Item = { kind: 'evento'; ev: Event } | { kind: 'alta'; fecha: string };
/** `total`: cuántos eventos tiene el mes, aunque todavía no estén todos dibujados. */
type Grupo = { clave: string; titulo: string; items: Item[]; total?: number };

/* ─── Comentarios del evento (dentro de la hoja de detalle) ─── */
function Comentarios({ eventId, currentUserId, c }: { eventId: string; currentUserId?: string; c: ThemeColors }) {
  const [texto, setTexto] = useState('');
  const { data: comments } = useEventComments(eventId, true);
  const add = useAddEventComment(eventId);
  const del = useDeleteEventComment(eventId);
  const toast = useToast();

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

  return (
    <Section header="Comentarios" style={st.enHoja} separatorIndent={58}>
      {(comments ?? []).map((cm) => (
        <Row
          key={cm.id}
          title={cm.user?.name ?? 'Alguien'}
          subtitle={cm.text}
          numberOfLines={1}
          subtitleStyle={{ color: c.text }}
          left={<Avatar name={cm.user?.name} size={30} />}
          value={diaCorto(cm.created_at)}
          valueStyle={ios.footnote}
          right={cm.user_id === currentUserId ? (
            <Pressable
              onPress={() => {
                haptic.light();
                Alert.alert('Eliminar comentario', '¿Borrás este comentario? No se puede deshacer.', [
                  { text: 'Cancelar', style: 'cancel' },
                  {
                    text: 'Eliminar', style: 'destructive',
                    onPress: () => del.mutate(cm.id, {
                      onError: () => { haptic.error(); toast.error('No se pudo eliminar el comentario. Probá de nuevo.'); },
                    }),
                  },
                ]);
              }}
              hitSlop={10}
              style={{ marginLeft: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Eliminar comentario"
            >
              <X size={16} color={c.textFaint} strokeWidth={2.4} />
            </Pressable>
          ) : undefined}
        />
      ))}
      <View style={st.comentarFila}>
        <TextInput
          style={[ios.body, st.comentarInput, { color: c.text }]}
          value={texto}
          onChangeText={setTexto}
          placeholder="Escribí un comentario"
          placeholderTextColor={c.textFaint}
          multiline
          returnKeyType="send"
          onSubmitEditing={enviar}
        />
        <Pressable
          onPress={enviar}
          disabled={!texto.trim() || add.isPending}
          style={[st.enviar, { backgroundColor: c.brand, opacity: !texto.trim() || add.isPending ? 0.4 : 1 }]}
          accessibilityRole="button"
          accessibilityLabel="Enviar comentario"
        >
          <ArrowUp size={18} color={c.onBrand} strokeWidth={2.6} />
        </Pressable>
      </View>
    </Section>
  );
}

/* ─── Fila de evento ─── */
const FilaEvento = memo(function FilaEvento({
  ev, meta, onPress, textoMonto,
}: { ev: Event; meta: EventTypeStyle; onPress: () => void; textoMonto: string }) {
  const Icono = ICONO_TIPO[ev.type] ?? StickyNote;
  const sub = [meta.label, diaCorto(ev.date)].filter(Boolean).join(' · ');
  return (
    <Row
      title={ev.description || meta.label}
      numberOfLines={2}
      subtitle={sub}
      subtitleStyle={ios.footnote}
      left={<IconTile color={meta.solid}><Icono size={18} color="#fff" strokeWidth={2.4} /></IconTile>}
      value={ev.amount != null ? formatCurrency(ev.amount, ev.currency ?? 'ARS') : undefined}
      valueStyle={ev.amount != null ? [st.monto, { color: textoMonto }] : undefined}
      chevron
      onPress={onPress}
      accessibilityLabel={`${meta.label}: ${ev.description}`}
    />
  );
});

export default function HistorialScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const pie = usePieConBarra();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const tipoColors = useMemo(() => makeEventTypeColors(c), [c]);
  const [filtro, setFiltro] = useState('todo');
  const [abierto, setAbierto] = useState<Event | null>(null);

  const { horse, isLoading, refetch, isRefetching } = useCaballoFicha(id);
  const { data: events, refetch: refetchEvents } = useEventsByHorse(id);
  const deleteEvent = useDeleteEvent();

  const puedeCrear = can('events', 'create');
  // El jinete ve solo entrenamientos: ni salud, ni gastos, ni notas, ni filtros.
  const esJinete = user?.role === 'jinete';
  // El filtro "Gastos" solo para quien ve finanzas (`puede_ver_finanzas` del servidor).
  const veGastos = veFinanzasDelCaballo(user?.role, horse);
  // El peón (como el jinete) no ve lo sanitario: sin filtro "Salud".
  const veSalud = user?.role !== 'peon';
  const puedeBorrar = can('events', 'delete');
  // Lo sanitario se borra solo si puede cargar en el historial médico (el
  // propietario con veterinario asignado lo tiene en lectura).
  const { puedeCargar: puedeCargarSalud } = usePermisosMedicos(user, horse);
  const borrable = (ev: Event) => puedeBorrar && (ev.type !== 'salud' || puedeCargarSalud);

  /** Eventos filtrados y agrupados por mes (más nuevo primero). */
  const grupos = useMemo<Grupo[]>(() => {
    const tipos = esJinete ? ['entrenamiento'] : FILTROS.find((f) => f.key === filtro)?.tipos ?? null;
    const items: { fecha: string; item: Item }[] = [...(events ?? [])]
      .filter((e) => !tipos || tipos.includes(e.type))
      .map((ev) => ({ fecha: ev.date, item: { kind: 'evento' as const, ev } }));
    // El alta del caballo cierra el historial (solo sin filtro).
    if (!tipos && horse?.created_at) items.push({ fecha: horse.created_at, item: { kind: 'alta', fecha: horse.created_at } });
    items.sort((a, b) => (claveDia(b.fecha)).localeCompare(claveDia(a.fecha)));

    const out: Grupo[] = [];
    for (const { fecha, item } of items) {
      const clave = claveMes(fecha) || 'sin-fecha';
      let g = out.find((x) => x.clave === clave);
      if (!g) { g = { clave, titulo: tituloMes(fecha), items: [] }; out.push(g); }
      g.items.push(item);
    }
    return out;
  }, [events, filtro, horse?.created_at, esJinete]);

  // Un caballo con años de historial tiene cientos de filas (cada una con su
  // gesto de deslizar): se dibujan de a tandas a medida que se scrollea.
  const totalFilas = useMemo(() => grupos.reduce((n, g) => n + g.items.length, 0), [grupos]);
  const progresiva = useListaProgresiva(totalFilas, filtro);
  const gruposVisibles = useMemo(
    () => recortarGrupos(
      grupos, progresiva.limite, (g) => g.items.length,
      (g, n) => ({ ...g, items: g.items.slice(0, n), total: g.items.length }),
    ),
    [grupos, progresiva.limite],
  );

  const borrar = (ev: Event) => {
    Alert.alert('Borrar evento', '¿Borrás este evento del historial?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEvent.mutateAsync(ev.id);
            haptic.success();
          } catch {
            haptic.error();
            toast.error('No se pudo borrar el evento.');
          }
        },
      },
    ]);
  };

  if (isLoading) return <FichaCargando />;
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  const agregar = () => {
    haptic.light();
    nav.push(router, esJinete ? `/nuevo-entrenamiento?horse_id=${horse.id}` : `/nuevo-evento?horse_id=${horse.id}`);
  };
  const hayEventos = (events?.length ?? 0) > 0;
  const metaAbierto = abierto ? tipoColors[abierto.type] ?? tipoColors.nota : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        onScroll={progresiva.completa ? undefined : progresiva.onScroll}
        scrollEventThrottle={100}
        refreshControl={(
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => { refetch(); refetchEvents(); }}
            tintColor={c.brand}
          />
        )}
      >
        <CabeceraFicha horse={horse} seccion="historial" />

        {user?.role === 'jinete' ? <ProgresoJinete horseId={id} /> : null}

        {/* Filtros: solo si hay algo que filtrar. */}
        {hayEventos && !esJinete ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={st.chips}
            style={{ flexGrow: 0, marginTop: 16 }}
          >
            {FILTROS.filter((f) => (f.key !== 'gastos' || veGastos) && (f.key !== 'salud' || veSalud)).map((f) => {
              const activo = f.key === filtro;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => { if (!activo) { haptic.selection(); setFiltro(f.key); } }}
                  style={[st.chip, { backgroundColor: activo ? c.sel : c.surface }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={`Filtrar por ${f.label}`}
                >
                  <Text style={[ios.subhead, { color: activo ? c.onSel : c.text, fontWeight: '600' }]}>{f.label}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {grupos.length === 0 ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
            <EmptyState
              icon={Activity}
              title={esJinete ? 'Sin entrenamientos' : filtro === 'todo' ? 'Sin eventos' : 'Nada en este filtro'}
              message={esJinete
                ? 'Registrá el primer entrenamiento de este caballo.'
                : filtro === 'todo' ? (veGastos ? 'Cargá entrenamientos, salud y gastos para armar el historial.' : 'Lo que se cargue del caballo aparece acá.') : 'Probá con otro filtro.'}
              actionLabel={puedeCrear && filtro === 'todo' ? 'Agregar al historial' : undefined}
              onAction={agregar}
            />
          </View>
        ) : (
          gruposVisibles.map((g, gi) => (
            <Section
              key={g.clave}
              header={g.titulo}
              headerRight={(
                <View style={st.headerRight}>
                  <Text style={[ios.subhead, { color: c.textMuted }]}>
                    {g.total ?? g.items.length} {(g.total ?? g.items.length) === 1 ? 'evento' : 'eventos'}
                  </Text>
                  {gi === 0 && puedeCrear ? (
                    <Pressable onPress={agregar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Agregar al historial">
                      <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Agregar</Text>
                    </Pressable>
                  ) : null}
                </View>
              )}
              separatorIndent={58}
              footer={progresiva.completa && gi === gruposVisibles.length - 1 && puedeBorrar && hayEventos ? 'Deslizá un evento para borrarlo.' : undefined}
            >
              {g.items.map((it) => (it.kind === 'alta' ? (
                <Row
                  key="alta"
                  title={`${horse.name} se sumó a HandicApp`}
                  subtitle={['Alta', diaCorto(it.fecha)].filter(Boolean).join(' · ')}
                  subtitleStyle={ios.footnote}
                  left={<IconTile color={c.sys.gray}><HorseGlyph size={18} color="#fff" /></IconTile>}
                />
              ) : (
                <View key={it.ev.id} style={{ backgroundColor: c.surface }}>
                  <SwipeableRow
                    acciones={borrable(it.ev) ? [{
                      label: 'Borrar', Icon: Trash2, color: c.sys.red, onPress: () => borrar(it.ev),
                    }] : []}
                  >
                    <View style={{ backgroundColor: c.surface }}>
                      <FilaEvento
                        ev={it.ev}
                        meta={tipoColors[it.ev.type] ?? tipoColors.nota}
                        onPress={() => setAbierto(it.ev)}
                        textoMonto={c.text}
                      />
                    </View>
                  </SwipeableRow>
                </View>
              )))}
            </Section>
          ))
        )}
      </ScrollView>

      {/* ─── Detalle del evento: métricas y comentarios ─── */}
      <FormSheet
        visible={!!abierto}
        onClose={() => setAbierto(null)}
        title={metaAbierto?.label ?? 'Evento'}
      >
        {abierto && metaAbierto ? (
          <View>
            <Section style={[st.enHoja, { marginTop: 0 }]}>
              <Row title={abierto.description || metaAbierto.label} numberOfLines={0} />
              <Row title="Fecha" value={[diaCorto(abierto.date), abierto.event_time ?? ''].filter(Boolean).join(' · ')} />
              {abierto.amount != null ? (
                <Row title="Monto" value={formatCurrency(abierto.amount, abierto.currency ?? 'ARS')} />
              ) : null}
              {abierto.author?.name ? (
                <Row title="Cargado por" value={[abierto.author.name, hora(abierto.created_at)].filter(Boolean).join(' · ')} />
              ) : null}
            </Section>
            <FotosEvento evento={abierto} />
            {abierto.type === 'entrenamiento' ? (
              <TrainingMetricsPanel eventId={abierto.id} canEdit={puedeCrear} style={st.enHoja} />
            ) : null}
            <Comentarios eventId={abierto.id} currentUserId={user?.id} c={c} />
          </View>
        ) : null}
      </FormSheet>
    </View>
  );
}

/** Fotos (y PDFs) adjuntos al evento: tira horizontal; tocar abre el original. */
function FotosEvento({ evento }: { evento: Event }) {
  const { c } = useTheme();
  const adjuntos = evento.photos ?? [];
  if (!adjuntos.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.fotos} style={{ flexGrow: 0, marginTop: 12 }}>
      {adjuntos.map((f) => (
        <Pressable
          key={f.id}
          onPress={() => { haptic.light(); Linking.openURL(f.url).catch(() => {}); }}
          accessibilityRole="button"
          accessibilityLabel={f.file_type === 'pdf' ? 'Abrir PDF adjunto' : 'Ver foto'}
          style={[st.foto, { backgroundColor: c.surfaceAlt }]}
        >
          {f.file_type === 'pdf'
            ? <Text style={[ios.headline, { color: c.textMuted }]}>PDF</Text>
            : <AppImage source={{ uri: f.url }} style={StyleSheet.absoluteFill} contentFit="cover" />}
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** "2026-09-01" de cualquier fecha, para ordenar sin parsear. */
function claveDia(iso: string): string {
  return (iso ?? '').slice(0, 10);
}

const st = StyleSheet.create({
  chips: { gap: 8, paddingHorizontal: 16 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  headerRight: { flexDirection: 'row', alignItems: 'baseline', gap: 14 },
  monto: { fontWeight: '600' },
  enHoja: { marginHorizontal: 0 },
  fotos: { gap: 10 },
  foto: { width: 110, height: 110, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  comentarFila: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  comentarInput: { flex: 1, paddingVertical: 8, maxHeight: 110 },
  enviar: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
