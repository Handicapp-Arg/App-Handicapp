import { useCallback, useMemo, useRef, useState, memo } from 'react';
import {
  View, Text, StyleSheet, SectionList, RefreshControl, ScrollView, ActivityIndicator, Pressable, TextInput, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { nav } from '../../lib/routes';
import { useScrollToTop } from '@react-navigation/native';
import { Trash2, ListFilter, Plus, Search, Activity } from 'lucide-react-native';

import { useAllEvents, useDeleteEvent } from '../../hooks/use-events';
import { useHorses } from '../../hooks/use-horses';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { SwipeableRow } from '../../components/SwipeableRow';
import { ActionSheet, type Accion } from '../../components/ActionSheet';
import { ScreenHeader } from '../../components/ScreenHeader';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { Row, Separator, ios, ui } from '../../components/ui';
import { TileTipo } from '../../components/hoy/tipos';
import { diaCorto, mesDe } from '../../components/hoy/formato';
import { haptic } from '../../lib/haptics';
import { formatMoney } from '../../lib/currency';
import { makeEventTypeColors } from '../../lib/colors';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { usePieConBarra } from '../../lib/barra';
import type { Event } from '../../../packages/shared/src';

/** Filtros por categoría (segmento de chips). `''` = todos. */
const FILTROS_TIPO = ['', 'gasto', 'salud', 'entrenamiento', 'tarea', 'carrera', 'nota'] as const;

type Grupo = { key: string; title: string; data: Event[] };

/** Agrupa por mes, en el orden en que llegan (del más nuevo al más viejo). */
function agruparPorMes(events: Event[]): Grupo[] {
  const grupos: Grupo[] = [];
  for (const e of events) {
    const { clave, label } = mesDe(e.date);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.key === clave) ultimo.data.push(e);
    else grupos.push({ key: clave, title: label, data: [e] });
  }
  return grupos;
}

/**
 * Fila de evento dentro de la lista agrupada: tile de categoría, descripción en
 * dos líneas, "Tipo · Caballo" y a la derecha el monto (gastos) y la fecha.
 * Memoizada y a nivel de módulo: la lista recicla celdas al scrollear.
 */
const FilaEvento = memo(function FilaEvento({
  e, tipoLabel, primero, ultimo, canDelete, onPress, onDelete, c,
}: {
  e: Event;
  tipoLabel: string;
  primero: boolean;
  ultimo: boolean;
  canDelete: boolean;
  onPress: (e: Event) => void;
  onDelete: (id: string) => void;
  c: ThemeColors;
}) {
  const acciones = useMemo(() => [{
    label: 'Eliminar',
    Icon: Trash2,
    color: c.sys.red,
    onPress: () => onDelete(e.id),
    accessibilityLabel: 'Eliminar evento',
  }], [c.sys.red, e.id, onDelete]);

  const fecha = diaCorto(e.date);
  const bajada = [tipoLabel, e.horse?.name].filter(Boolean).join(' · ');
  const fila = (
    <Row
      title={e.description || tipoLabel}
      numberOfLines={2}
      subtitle={bajada}
      subtitleStyle={ios.footnote}
      minHeight={64}
      left={<TileTipo tipo={e.type} />}
      right={(
        <View style={st.derecha}>
          {e.amount != null ? (
            <Text style={[ios.subhead, st.monto, { color: c.text }]}>{formatMoney(e.amount, e.currency ?? 'ARS')}</Text>
          ) : null}
          <Text style={[e.amount != null ? ios.footnote : ios.subhead, { color: c.textMuted }]}>{fecha}</Text>
        </View>
      )}
      onPress={() => onPress(e)}
      accessibilityLabel={`${bajada}. ${e.description}. ${fecha}`}
      style={{ backgroundColor: c.surface }}
    />
  );

  return (
    <View style={[
      st.celda,
      { backgroundColor: c.surface },
      primero && st.celdaPrimera,
      ultimo && st.celdaUltima,
    ]}>
      {canDelete ? <SwipeableRow acciones={acciones}>{fila}</SwipeableRow> : fila}
    </View>
  );
});

function EventosSkeleton() {
  return (
    <View style={{ paddingHorizontal: ui.inset, paddingTop: 16, gap: 10 }}>
      <Skeleton width={120} height={16} style={{ marginLeft: 20 }} />
      <Skeleton height={64 * 4} borderRadius={ui.groupRadius} />
    </View>
  );
}

/** Minúsculas y sin acentos, para buscar "potrero" y encontrar "Potrero". */
function sinAcentos(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

export default function EventosScreen() {
  const router = useRouter();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const pie = usePieConBarra();
  const tipos = useMemo(() => makeEventTypeColors(c), [c]);
  const { data: horses } = useHorses();
  const [horseId, setHorseId] = useState('');
  const [tipo, setTipo] = useState<string>('');
  const [menuCaballo, setMenuCaballo] = useState(false);
  const canCreate = can('events', 'create');
  const canDelete = can('events', 'delete');
  const verGastos = puedeVer(user?.role, 'facturacion');

  const params = useMemo(() => {
    if (!horseId && !tipo) return undefined;
    return { ...(horseId ? { horse_id: horseId } : {}), ...(tipo ? { type: tipo } : {}) };
  }, [horseId, tipo]);
  const { events, isLoading, isError, isFetchingMore, hasMore, loadMore, refetch, total } = useAllEvents(params);
  const deleteEvent = useDeleteEvent();
  // Con `refreshing={false}` fijo el spinner rebotaba sin mostrar que cargaba.
  const [refrescando, setRefrescando] = useState(false);
  const refrescar = useCallback(() => {
    setRefrescando(true);
    Promise.resolve(refetch()).finally(() => setRefrescando(false));
  }, [refetch]);
  const toast = useToast();
  const listRef = useRef<SectionList<Event, Grupo>>(null);
  useScrollToTop(listRef as never);

  // Buscador de texto: filtra en el teléfono lo que ya se cargó (descripción,
  // caballo y tipo), sin acentos ni mayúsculas. No pide nada al servidor.
  const [texto, setTexto] = useState('');
  const filtrados = useMemo(() => {
    const q = sinAcentos(texto.trim());
    if (!q) return events;
    return events.filter((e) =>
      sinAcentos(`${e.description ?? ''} ${e.horse?.name ?? ''} ${tipos[e.type]?.label ?? e.type}`).includes(q));
  }, [events, texto, tipos]);
  const grupos = useMemo(() => agruparPorMes(filtrados), [filtrados]);
  const caballo = horses?.find((h) => h.id === horseId);
  // Con un solo caballo filtrar por caballo no tiene sentido.
  const hayFiltroCaballo = (horses ?? []).length > 1;

  const irANuevo = useCallback(() => {
    haptic.medium();
    nav.push(router, { pathname: '/nuevo-evento', params: horseId ? { horse_id: horseId, ...(tipo ? { tipo } : {}) } : (tipo ? { tipo } : {}) });
  }, [router, horseId, tipo]);

  const abrir = useCallback((e: Event) => nav.push(router, `/eventos/${e.id}`), [router]);
  // Mismo diálogo que el detalle del evento: borrar no se deshace.
  const borrar = useCallback((id: string) => {
    haptic.medium();
    Alert.alert('¿Eliminar este evento?', 'No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteEvent.mutateAsync(id);
            haptic.success();
            toast.success('Evento eliminado');
          } catch {
            haptic.error();
            toast.error('No se pudo eliminar. Probá de nuevo.');
          }
        },
      },
    ]);
  }, [deleteEvent.mutateAsync, toast]);

  const accionesCaballo: Accion[] = useMemo(() => [
    { label: 'Todos los caballos', onPress: () => setHorseId('') },
    ...(horses ?? []).map((h) => ({ label: h.name, onPress: () => setHorseId(h.id) })),
  ], [horses]);

  const derecha = useMemo(() => (
    <View style={st.barraBotones}>
      {hayFiltroCaballo ? (
        <Pressable
          onPress={() => { haptic.selection(); setMenuCaballo(true); }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={caballo ? `Filtrando por ${caballo.name}. Cambiar caballo` : 'Filtrar por caballo'}
        >
          <ListFilter size={22} color={horseId ? c.brand : c.text} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {canCreate ? (
        <Pressable onPress={irANuevo} hitSlop={8} accessibilityRole="button" accessibilityLabel="Agregar evento">
          <Plus size={24} color={c.text} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </View>
  ), [hayFiltroCaballo, caballo, horseId, canCreate, irANuevo, c.brand, c.text]);

  const subtitulo = [
    caballo?.name,
    total > 0 ? (total === 1 ? '1 evento' : `${total} eventos`) : null,
    !caballo && (horses?.length ?? 0) > 1 ? `${horses!.length} caballos` : null,
  ].filter(Boolean).join(' · ');

  const filtros = FILTROS_TIPO.filter((t) => t !== 'gasto' || verGastos);

  const cabecera = (
    <View>
      {subtitulo ? <Text style={[ios.subhead, st.subtitulo, { color: c.textMuted }]}>{subtitulo}</Text> : null}
      <View style={[st.buscador, { backgroundColor: c.surfaceAlt }]}>
        <Search size={17} color={c.textMuted} strokeWidth={2.2} />
        <TextInput
          style={[ios.body, st.buscadorInput, { color: c.text }]}
          value={texto}
          onChangeText={setTexto}
          placeholder="Buscar en eventos"
          placeholderTextColor={c.textMuted}
          returnKeyType="search"
          clearButtonMode="while-editing"
          autoCorrect={false}
          accessibilityLabel="Buscar en eventos"
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips}>
        {filtros.map((t) => {
          const activo = tipo === t;
          const label = t ? (tipos[t]?.label ?? t) : 'Todos';
          return (
            <Pressable
              key={t || 'todos'}
              onPress={() => { if (!activo) { haptic.selection(); setTipo(t); } }}
              style={[st.chip, { backgroundColor: activo ? c.sel : c.surface }]}
              accessibilityRole="button"
              accessibilityState={{ selected: activo }}
              accessibilityLabel={`Ver ${label.toLowerCase()}`}
            >
              {t ? <View style={[st.punto, { backgroundColor: activo ? c.onSel : (tipos[t]?.solid ?? c.sys.gray) }]} /> : null}
              <Text style={[ios.subhead, { color: activo ? c.onSel : c.text, fontWeight: '600' }]}>{label}</Text>
              {activo && total > 0 ? (
                <Text style={[ios.subhead, { color: c.onSel, opacity: 0.7, fontVariant: ['tabular-nums'] }]}>{total}</Text>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderItem = useCallback(({ item, index, section }: { item: Event; index: number; section: Grupo }) => (
    <FilaEvento
      e={item}
      tipoLabel={tipos[item.type]?.label ?? item.type}
      primero={index === 0}
      ultimo={index === section.data.length - 1}
      canDelete={canDelete}
      onPress={abrir}
      onDelete={borrar}
      c={c}
    />
  ), [tipos, canDelete, abrir, borrar, c]);

  const contenido = () => {
    if (isError && events.length === 0) return <ErrorState onRetry={() => refetch()} />;
    if (isLoading) return <EventosSkeleton />;
    return (
      <EmptyState
        icon={Activity}
        title={texto.trim() && events.length > 0 ? `Nada coincide con “${texto.trim()}”` : horseId || tipo ? 'Sin eventos con este filtro' : 'Sin eventos registrados'}
        message={texto.trim() && events.length > 0
          ? (hasMore ? 'Buscamos solo en lo cargado. Bajá para traer eventos más viejos.' : 'Probá con otra palabra.')
          : 'Los eventos de salud, entrenamiento y gastos aparecen acá.'}
        actionLabel={canCreate ? 'Agregar el primero' : undefined}
        onAction={irANuevo}
      />
    );
  };

  return (
    <>
      <ScreenHeader title="Eventos" large right={derecha} />
      <SectionList
        ref={listRef}
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        sections={grupos}
        keyExtractor={(e) => e.id}
        renderItem={renderItem}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={cabecera}
        ListEmptyComponent={contenido()}
        renderSectionHeader={({ section }) => (
          <View style={st.mesHeader}>
            <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} accessibilityRole="header">{section.title}</Text>
            <Text style={[ios.subhead, { color: c.textMuted }]}>
              {section.data.length === 1 ? '1 evento' : `${section.data.length} eventos`}
            </Text>
          </View>
        )}
        ItemSeparatorComponent={() => (
          <View style={[st.separador, { backgroundColor: c.surface }]}><Separator indent={64} /></View>
        )}
        ListFooterComponent={
          isFetchingMore ? (
            <View style={st.cargando}><ActivityIndicator size="small" color={c.brand} /></View>
          ) : events.length > 0 && canDelete ? (
            <Text style={[ios.footnote, st.pie, { color: c.textMuted }]}>Deslizá un evento para borrarlo.</Text>
          ) : null
        }
        contentContainerStyle={{ paddingBottom: pie }}
        onEndReached={() => { if (hasMore) loadMore(); }}
        onEndReachedThreshold={0.3}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={refrescar} tintColor={c.brand} colors={[c.brand]} />}
        showsVerticalScrollIndicator={false}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        windowSize={9}
      />
      <ActionSheet
        visible={menuCaballo}
        onClose={() => setMenuCaballo(false)}
        title="Ver eventos de"
        acciones={accionesCaballo}
      />
    </>
  );
}

const st = StyleSheet.create({
  barraBotones: { flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 4 },
  subtitulo: { paddingHorizontal: 20, paddingBottom: 12 },
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: 999,
    marginHorizontal: ui.inset, marginBottom: 12, paddingHorizontal: 12,
  },
  buscadorInput: { flex: 1, padding: 0 },
  chips: { gap: 8, paddingHorizontal: ui.inset, paddingBottom: 4 },
  chip: { height: 36, borderRadius: 18, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  mesHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
    paddingLeft: 36, paddingRight: 36, paddingTop: 22, paddingBottom: 7,
  },
  celda: { marginHorizontal: ui.inset, overflow: 'hidden' },
  celdaPrimera: { borderTopLeftRadius: ui.groupRadius, borderTopRightRadius: ui.groupRadius },
  celdaUltima: { borderBottomLeftRadius: ui.groupRadius, borderBottomRightRadius: ui.groupRadius },
  separador: { marginHorizontal: ui.inset },
  derecha: { alignItems: 'flex-end', marginLeft: 8, gap: 1 },
  monto: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  cargando: { padding: 20, alignItems: 'center' },
  pie: { paddingHorizontal: 36, paddingTop: 10 },
});
