import { useState, useCallback, useMemo, memo } from 'react';
import {
  View, Text, TextInput, FlatList, ScrollView,
  StyleSheet, ActivityIndicator, RefreshControl, TouchableOpacity,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Search, Globe, ChevronRight, XCircle, GitBranch } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { Routes, nav } from '../lib/routes';
import { useTheme, type ThemeColors } from '../lib/theme';
import { IconTile, ios, ui } from '../components/ui';
import { entradaLista } from '../styles/motion';
import { haptic } from '../lib/haptics';
import { useSearchLiveStudbook, type HorseRecord } from '../hooks/use-horse-records';
import { Skeleton } from '../components/Skeleton';
import { PressableScale } from '../components/PressableScale';
import { ScreenHeader } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import api from '../lib/api';
import { conFeature } from '../components/Proximamente';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SearchResult { items: HorseRecord[]; total: number }

// ─── Hooks ────────────────────────────────────────────────────────────────────

function useSearch(name: string) {
  return useQuery<SearchResult>({
    queryKey: ['horse-records', 'search', name],
    queryFn: () => api.get('/horse-records/search', { params: { name: name || undefined, limit: 20 } }).then(r => r.data),
    staleTime: 30_000,
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const SEX_LABEL: Record<string, string> = { macho: 'macho', hembra: 'hembra', castrado: 'castrado' };

const STATUS_LABEL: Record<string, string> = {
  verified: 'Verificado',
  pending_claim: 'Pendiente',
  disputed: 'En disputa',
  unverified: '',
};

function statusStyle(st: string, c: ThemeColors): { color: string; bg: string } {
  switch (st) {
    case 'verified':      return { color: c.success, bg: c.successSoft };
    case 'pending_claim': return { color: c.goldText, bg: c.goldSoft };
    case 'disputed':      return { color: c.danger, bg: c.dangerSoft };
    default:              return { color: c.textFaint, bg: c.surfaceAlt };
  }
}

/**
 * Fila del padrón: nombre + la ficha mínima (año · sexo · país) en una sola
 * línea de metadatos. Antes cada dato iba en su propia pastilla gris y la fila
 * parecía una nube de etiquetas.
 */
const FilaRegistro = memo(function FilaRegistro({ record, ultima, onPress, c, s }: {
  record: HorseRecord; ultima: boolean; onPress: (id: string) => void; c: ThemeColors; s: Styles;
}) {
  const st = record.ownership_status ?? 'unverified';
  const ss = statusStyle(st, c);
  const verificado = st === 'verified';
  const meta = [
    record.birth_year != null ? String(record.birth_year) : null,
    record.sex ? SEX_LABEL[record.sex] ?? record.sex : null,
    record.country_code,
    record.color,
  ].filter(Boolean).join(' · ');

  // Sin `entering` por fila: la FlatList recicla celdas al scrollear y la
  // animación se re-disparaba sobre vistas ya vistas.
  return (
      <PressableScale
        scaleTo={0.99}
        style={s.fila}
        onPress={() => onPress(record.id)}
        accessibilityRole="button"
        accessibilityLabel={`Ver ${record.name} en el padrón`}
      >
        <IconTile color={verificado ? c.sys.green : c.sys.gray}>
          <GitBranch size={17} color="#FFFFFF" strokeWidth={2.4} />
        </IconTile>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={s.filaTituloFila}>
            <Text style={s.filaTitulo} numberOfLines={1}>{record.name}</Text>
            {!!STATUS_LABEL[st] && (
              <View style={[s.chip, { backgroundColor: ss.bg }]}>
                <Text style={[s.chipText, { color: ss.color }]}>{STATUS_LABEL[st]}</Text>
              </View>
            )}
          </View>
          {!!meta && <Text style={s.filaMeta} numberOfLines={1}>{meta}</Text>}
          {(record.sire_name || record.dam_name) && (
            <Text style={s.filaPedigri} numberOfLines={1}>
              {[record.sire_name ? `Padre ${record.sire_name}` : null, record.dam_name ? `Madre ${record.dam_name}` : null]
                .filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>
        <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
        {!ultima ? <View style={[s.filaDivisor, { backgroundColor: c.border }]} /> : null}
      </PressableScale>
  );
});

// ─── Main screen ──────────────────────────────────────────────────────────────

function PadronScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);

  const { data, isLoading, isError, isFetching, refetch, isRefetching } = useSearch(query);

  // Búsqueda en vivo en el Stud Book Argentino (complemento explícito)
  const liveSearch = useSearchLiveStudbook();

  const handleSelect = useCallback((id: string) => {
    haptic.light();
    nav.push(router, `/padron/${id}`);
  }, [router]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  /**
   * `renderItem` estable: antes era una closure nueva en cada render (y cada
   * fila recibía además un `onPress` nuevo), así que cualquier tecla escrita
   * en el buscador re-renderizaba todas las celdas montadas.
   */
  const renderFila = useCallback(({ item, index }: { item: HorseRecord; index: number }) => (
    <View style={[s.celda, index === 0 && s.primera, index === items.length - 1 && s.ultima]}>
      <FilaRegistro
        record={item} ultima={index === items.length - 1}
        onPress={handleSelect} c={c} s={s}
      />
    </View>
  ), [s, items.length, handleSelect, c]);

  const term = query.trim();
  const liveActive = !!term && liveSearch.variables === term;
  const liveItems = liveActive && liveSearch.data ? liveSearch.data.items : [];
  const liveSearched = liveActive && liveSearch.isSuccess;
  // Ofrecemos la búsqueda oficial cuando lo local trae 0 o muy pocos resultados
  const offerLiveSearch = !!term && !isLoading && total <= 2 && !liveSearched;

  const runLiveSearch = useCallback(() => {
    if (!term) return;
    haptic.light();
    liveSearch.mutate(term);
  }, [term, liveSearch]);

  const header = (
    <>
      <ScreenHeader
        backTo={Routes.mas}
        title="Padrón"
        right={isFetching ? <ActivityIndicator size="small" color={c.brand} /> : undefined}
      />
      <View style={s.cuerpo}>
        {/* Buscador: campo blanco apoyado, sin borde. */}
        <View style={s.buscador}>
          <Search size={18} color={c.textMuted} strokeWidth={2.2} />
          <TextInput
            style={s.buscadorInput}
            placeholder="Buscar por nombre"
            placeholderTextColor={c.textFaint}
            selectionColor={c.brand}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="words"
            returnKeyType="search"
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => { haptic.selection(); setQuery(''); }}
              accessibilityRole="button"
              accessibilityLabel="Limpiar búsqueda"
              hitSlop={8}
            >
              <XCircle size={17} color={c.textFaint} strokeWidth={2} />
            </TouchableOpacity>
          )}
        </View>
        <Text style={s.hint}>Buscamos en el registro oficial argentino</Text>

        {total > 0 && (
          <Text style={s.grupo}>
            {query ? `${total} resultado${total !== 1 ? 's' : ''}` : `${total} caballos en total`}
          </Text>
        )}
      </View>
    </>
  );

  // Pie: la consulta al Stud Book en vivo, presentada como la salida a
  // "no lo encontré" en vez de un botón suelto en medio de la lista.
  const pie = (
    <View style={s.cuerpo}>
      {liveSearched && (
        liveItems.length > 0 ? (
          <>
            <Text style={s.grupo}>{liveItems.length} en el Stud Book Argentino</Text>
            <View style={[s.grupoLive, { backgroundColor: c.surface }]}>
              {liveItems.map((record, index) => (
                <FilaRegistro
                  key={record.id} record={record}
                  ultima={index === liveItems.length - 1}
                  onPress={handleSelect} c={c} s={s}
                />
              ))}
            </View>
          </>
        ) : (
          <Text style={s.liveEmpty}>No aparece en el Stud Book Argentino.</Text>
        )
      )}

      {liveSearch.isError && (
        <Text style={s.liveError}>No pudimos consultar el Stud Book Argentino. Reintentá en un momento.</Text>
      )}

      {(offerLiveSearch || liveSearch.isPending) && (
        <PressableScale
          style={s.tarjetaAyuda}
          onPress={runLiveSearch}
          disabled={liveSearch.isPending}
          accessibilityRole="button"
          accessibilityLabel="Buscar en el Stud Book Argentino"
        >
          <IconTile color={c.sys.blue}>
            {liveSearch.isPending
              ? <ActivityIndicator size="small" color="#FFFFFF" />
              : <Globe size={17} color="#FFFFFF" strokeWidth={2.4} />}
          </IconTile>
          <View style={{ flex: 1 }}>
            <Text style={s.ayudaTitulo}>{liveSearch.isPending ? 'Buscando en el registro' : '¿No lo encontrás?'}</Text>
            <Text style={s.ayudaMeta}>
              {liveSearch.isPending
                ? 'Puede tardar unos segundos'
                : 'Lo buscamos en el Stud Book Argentino'}
            </Text>
          </View>
          {!liveSearch.isPending && <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />}
        </PressableScale>
      )}
    </View>
  );

  return (
    <View style={s.root}>
      {isLoading && items.length === 0 ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic">
          {header}
          {/* Misma silueta que la fila real: cajita + nombre + metadatos. */}
          <View style={[s.grupoLive, { backgroundColor: c.surface, marginHorizontal: ui.inset }]}>
            {Array.from({ length: 6 }).map((_, i) => (
              <View key={i} style={s.fila}>
                <Skeleton width={30} height={30} borderRadius={8} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Skeleton width="50%" height={15} />
                  <Skeleton width="35%" height={12} />
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : isError && items.length === 0 ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic">{header}<ErrorState onRetry={() => refetch()} /></ScrollView>
      ) : (
        // La entrada es de la lista completa, una sola vez.
        <Animated.View entering={entradaLista()} style={{ flex: 1 }}>
        <FlatList
          contentInsetAdjustmentBehavior="automatic"
          data={items}
          keyExtractor={item => item.id}
          renderItem={renderFila}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={header}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />
          }
          ListFooterComponent={pie}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="Sin resultados"
              message={query ? 'No está en el padrón local.' : undefined}
            />
          }
          initialNumToRender={10}
          maxToRenderPerBatch={8}
          windowSize={9}
        />
        </Animated.View>
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  list: { paddingBottom: 40 },
  cuerpo: { paddingHorizontal: ui.inset },

  // Campo de búsqueda de iOS: relleno secundario, sin borde ni sombra.
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, paddingHorizontal: 12,
    backgroundColor: c.surfaceAlt, borderRadius: 999,
    marginTop: 4,
  },
  buscadorInput: { flex: 1, ...ios.body, color: c.text, height: '100%' },
  hint: { ...ios.footnote, color: c.textMuted, marginTop: 8, paddingHorizontal: 20 },

  grupo: { ...ios.subhead, fontWeight: '600', color: c.text, marginTop: 20, marginBottom: 8, paddingHorizontal: 20 },

  celda: { marginHorizontal: ui.inset, backgroundColor: c.surface },
  primera: { borderTopLeftRadius: ui.groupRadius, borderTopRightRadius: ui.groupRadius },
  ultima: { borderBottomLeftRadius: ui.groupRadius, borderBottomRightRadius: ui.groupRadius },
  grupoLive: { borderRadius: ui.groupRadius, overflow: 'hidden' },

  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, minHeight: ui.rowMinSub },
  filaDivisor: { position: 'absolute', left: 58, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  filaTituloFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  filaTitulo: { flexShrink: 1, ...ios.body, color: c.text },
  filaMeta: { ...ios.subhead, color: c.textMuted, marginTop: 1 },
  filaPedigri: { ...ios.footnote, color: c.textMuted, marginTop: 1 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  chipText: { ...ios.caption, fontWeight: '600' },

  tarjetaAyuda: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: c.surface, borderRadius: ui.groupRadius, paddingVertical: 14, paddingHorizontal: 16,
    marginTop: 24,
  },
  ayudaTitulo: { ...ios.body, color: c.text },
  ayudaMeta: { ...ios.subhead, color: c.textMuted, marginTop: 1 },
  liveEmpty: { ...ios.subhead, color: c.textMuted, textAlign: 'center', marginTop: 20 },
  liveError: { ...ios.subhead, color: c.danger, textAlign: 'center', marginTop: 12 },
});

// Sección "próximamente" (ver lib/features.ts): apagada, muestra Proximamente.
export default conFeature('padron', PadronScreen);
