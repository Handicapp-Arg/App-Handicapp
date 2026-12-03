import { memo, useCallback, useEffect, useState, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  RefreshControl, ScrollView, TextInput,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScrollToTop } from '@react-navigation/native';
import { ShieldCheck, Building2, Search, Plus } from 'lucide-react-native';
import { useHorses } from '../../../hooks/use-horses';
import { formatMoney } from '../../../lib/currency';
import { useDashboard } from '../../../hooks/use-dashboard';
import { HorseCardSkeleton } from '../../../components/Skeleton';
import { PressableScale } from '../../../components/PressableScale';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { edadEnAnios } from '../../../lib/fechas';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import type { Horse } from '../../../../packages/shared/src';
import { AppImage } from '../../../components/AppImage';
import { space, text, radius, weight, shadow, touch } from '../../../styles/tokens';
import { usePieConBarra } from '../../../lib/barra';
import { entradaLista } from '../../../styles/motion';
import { esRolDeCampo } from '../../../lib/pestanas';
import { CaballosCampo } from '../../../components/campo/CaballosCampo';
import { HorseshoeH } from '../../../components/icons/equine';

/**
 * El semáforo sanitario que manda el backend, traducido a color. El verde no
 * lleva chip: "todo en orden" no merece ocupar una línea de la tarjeta, y si
 * pintáramos los tres estados la lista entera quedaría llena de globitos.
 */
const SEMAFORO = {
  rojo:     { fondo: (c: ThemeColors) => c.dangerSoft, punto: (c: ThemeColors) => c.danger,  texto: (c: ThemeColors) => c.danger },
  amarillo: { fondo: (c: ThemeColors) => c.goldSoft,   punto: (c: ThemeColors) => c.warning, texto: (c: ThemeColors) => c.goldText },
  verde:    { fondo: (c: ThemeColors) => c.brandSoft,  punto: (c: ThemeColors) => c.brand,   texto: (c: ThemeColors) => c.brand },
  // "Falta cargar" no es una alarma: usa el ámbar sutil que ya existe, con el
  // punto apagado (textFaint) para que a simple vista se lea como información
  // incompleta y nunca se confunda con el rojo de una vacuna vencida.
  sin_datos: { fondo: (c: ThemeColors) => c.goldSoft,  punto: (c: ThemeColors) => c.textFaint, texto: (c: ThemeColors) => c.goldText },
} as const;

/**
 * Un caballo "necesita atención" solo si el semáforo está en rojo (vencida) o
 * amarillo (por vencer): lo que está mal y tiene nombre, como dice el glosario.
 * `sin_datos` queda afuera a propósito: antes entraba y, como casi todos los
 * caballos tienen alguna vacuna sin cargar, el filtro dejaba la lista casi
 * igual y parecía roto. Lo que falta cargar tiene su propio filtro.
 */
function necesitaAtencion(health: Horse['health']): boolean {
  return health?.status === 'rojo' || health?.status === 'amarillo';
}

/**
 * "Sin cargar": alguna vacuna de la libreta nunca se registró. Se mira `faltan`
 * y no el status porque un caballo con una vacuna vencida y otra sin cargar
 * está en rojo, pero igual tiene libreta incompleta y debe aparecer acá.
 */
function tieneSinCargar(health: Horse['health']): boolean {
  return (health?.faltan ?? 0) > 0;
}

/** El texto del chip sanitario. Devuelve null cuando no hay nada que decir. */
function textoSemaforo(health: NonNullable<Horse['health']>): string | null {
  if (health.status === 'rojo') return `${health.name} vencida`;
  if (health.status === 'amarillo') return `${health.name} por vencer`;
  if (health.status === 'sin_datos') {
    return health.faltan === 1 ? 'Falta cargar 1 vacuna' : `Faltan ${health.faltan} vacunas`;
  }
  return null; // verde: no lleva chip.
}

/**
 * La tarjeta muestra la foto al costado y el dato que importa a la derecha.
 * Antes la foto ocupaba toda la tarjeta y el nombre iba encima de un degradado:
 * se veía lindo pero no dejaba leer de un vistazo cuánto gasta cada caballo ni
 * cuál está verificado, que es a lo que se entra a esta pantalla.
 *
 * Va memoizada porque el buscador vive en el mismo árbol: sin `memo`, cada
 * tecla que se tipea vuelve a dibujar todas las tarjetas visibles (con su foto
 * y su chip) y el teclado se atrasa respecto del dedo.
 */
const HorseCard = memo(function HorseCard({ horse, monthlySpend, c, s }: {
  horse: Horse;
  monthlySpend?: number;
  c: ThemeColors;
  s: Styles;
}) {
  const router = useRouter();
  const edad = edadEnAnios(horse.birth_date);
  const subtitle = [
    horse.activity?.name ?? horse.breed?.name,
    edad != null ? `${edad} ${edad === 1 ? 'año' : 'años'}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <PressableScale
      style={s.card}
      onPress={() => { haptic.light(); router.push(`/(tabs)/caballos/${horse.id}`); }}
      accessibilityRole="button"
      accessibilityLabel={`Ver ficha de ${horse.name}`}
    >
      {horse.image_url ? (
        <AppImage source={{ uri: horse.image_url }} style={s.cardPhoto} />
      ) : (
        <View style={[s.cardPhoto, s.cardPhotoPlaceholder]}>
          <HorseshoeH size={40} color={c.textFaint} />
        </View>
      )}

      <View style={s.cardBody}>
        <View style={s.cardNameRow}>
          <Text style={s.cardName} numberOfLines={1}>{horse.name}</Text>
          {/* El escudo dice "está en el padrón": es el sello de confianza y por
              eso va pegado al nombre, no perdido en una esquina. */}
          {horse.horse_record_id ? (
            <ShieldCheck size={15} color={c.brand} strokeWidth={2.4} />
          ) : null}
        </View>

        {subtitle ? <Text style={s.cardMeta} numberOfLines={1}>{subtitle}</Text> : null}

        {horse.health && textoSemaforo(horse.health) ? (
          <View style={[s.chip, { backgroundColor: SEMAFORO[horse.health.status].fondo(c) }]}>
            <View style={[s.chipPunto, { backgroundColor: SEMAFORO[horse.health.status].punto(c) }]} />
            {/* "Influenza vencida", no "Influenza · vencida hace 12 días": el
                detalle con los días no entraba en pantallas chicas y quedaba
                cortado a la mitad. Cuántos días hace vive en la ficha. */}
            <Text style={[s.chipText, { color: SEMAFORO[horse.health.status].texto(c) }]} numberOfLines={1}>
              {textoSemaforo(horse.health)}
            </Text>
          </View>
        ) : horse.establishment?.name ? (
          <Text style={s.cardEstab} numberOfLines={1}>{horse.establishment.name}</Text>
        ) : null}

        <View style={s.cardSpacer} />

        {monthlySpend != null && monthlySpend > 0 ? (
          <View style={s.cardSpendRow}>
            <Text style={s.cardSpend}>{formatMoney(monthlySpend)}</Text>
            <Text style={s.cardSpendLabel}>este mes</Text>
          </View>
        ) : null}
      </View>
    </PressableScale>
  );
});

/* El alta de caballo es una pantalla empujada: app/(tabs)/caballos/nuevo.tsx
   (los formularios con tipeo se rompían con el teclado dentro de las hojas). */

/**
 * Todo el estado del buscador y los filtros en un solo objeto, para que el
 * encabezado y los chips no reciban dieciséis props sueltas. Vive en la
 * pantalla (no en cada componente) para que el TextInput del buscador nunca se
 * remonte ni pierda el foco mientras se escribe.
 */
interface FiltrosCaballos {
  busqueda: string;
  setBusqueda: (v: string) => void;
  actividad: string;
  establecimiento: string;
  /** "Atención" y "Sin cargar" son excluyentes: prender uno apaga el otro. */
  atencion: boolean;
  sinCargar: boolean;
  opcionesActividad: string[];
  opcionesEstablecimiento: string[];
  /** Solo se ofrece cada filtro si hay algo que mostrar: si no, es ruido. */
  hayAtencion: boolean;
  haySinCargar: boolean;
  /** Si no hay nada entre lo que elegir, la fila de chips ni se muestra. */
  hayFiltros: boolean;
  /** Los caballos que quedan después de aplicar todo. */
  filtrados: Horse[];
  limpiar: () => void;
  alternarAtencion: () => void;
  alternarSinCargar: () => void;
  elegirActividad: (act: string) => void;
  elegirEstablecimiento: (est: string) => void;
}

function useFiltrosCaballos(horses: Horse[] | undefined): FiltrosCaballos {
  const [busqueda, setBusqueda] = useState('');
  const [actividad, setActividad] = useState('');
  const [establecimiento, setEstablecimiento] = useState('');
  const [atencion, setAtencion] = useState(false);
  const [sinCargar, setSinCargar] = useState(false);

  // Hoy manda acá con `?atencion=1` (toca "y N más") o `?sin_cargar=1` (toca
  // "faltan vacunas por cargar"): la promesa es aterrizar YA en esos caballos,
  // no en la lista entera para que busque el chip. Es un efecto y no el estado
  // inicial porque la pestaña queda montada entre visitas. Cada param apaga al
  // otro filtro porque son excluyentes.
  const { atencion: atencionParam, sin_cargar: sinCargarParam } =
    useLocalSearchParams<{ atencion?: string; sin_cargar?: string }>();
  useEffect(() => {
    if (atencionParam) { setAtencion(true); setSinCargar(false); }
  }, [atencionParam]);
  useEffect(() => {
    if (sinCargarParam) { setSinCargar(true); setAtencion(false); }
  }, [sinCargarParam]);

  // Opciones de filtro dinámicas según los datos disponibles. Memoizadas: sin
  // esto se recorría la lista entera y se armaban dos Set nuevos en cada tecla
  // del buscador, y además los arrays nuevos rompían la memo del encabezado.
  const opcionesActividad = useMemo(
    () => [...new Set((horses ?? []).map((h) => h.activity?.name).filter(Boolean))] as string[],
    [horses],
  );
  const opcionesEstablecimiento = useMemo(
    () => [...new Set((horses ?? []).map((h) => h.establishment?.name).filter(Boolean))] as string[],
    [horses],
  );
  // El semáforo sanitario que ya pinta el chip de cada tarjeta es el mismo dato
  // que alimenta este filtro.
  const hayAtencion = useMemo(
    () => (horses ?? []).some((h) => necesitaAtencion(h.health)),
    [horses],
  );
  const haySinCargar = useMemo(
    () => (horses ?? []).some((h) => tieneSinCargar(h.health)),
    [horses],
  );
  const hayFiltros = opcionesActividad.length > 1 || opcionesEstablecimiento.length > 1
    || hayAtencion || haySinCargar;

  const termino = busqueda.trim().toLowerCase();
  // El filtrado también va memoizado: si devolviera un array nuevo en cada
  // render, la FlatList vería datos "distintos" aunque nada haya cambiado y
  // volvería a montar celdas mientras el dedo arrastra.
  const filtrados = useMemo(
    () => (horses ?? []).filter((h) => {
      const matchActivity = !actividad || h.activity?.name === actividad;
      const matchEstab = !establecimiento || h.establishment?.name === establecimiento;
      const matchTermino = !termino || h.name.toLowerCase().includes(termino);
      const matchAtencion = !atencion || necesitaAtencion(h.health);
      const matchSinCargar = !sinCargar || tieneSinCargar(h.health);
      return matchActivity && matchEstab && matchTermino && matchAtencion && matchSinCargar;
    }),
    [horses, actividad, establecimiento, atencion, sinCargar, termino],
  );

  // Callbacks estables: son props del encabezado memoizado, si cambiaran de
  // identidad en cada render la memo no serviría de nada.
  const limpiar = useCallback(() => {
    setActividad(''); setEstablecimiento(''); setAtencion(false); setSinCargar(false);
  }, []);
  // Prender uno apaga el otro: "lo que está mal" y "lo que falta cargar" son
  // preguntas distintas y la intersección confundiría más de lo que ayuda.
  const alternarAtencion = useCallback(() => {
    setAtencion((a) => !a); setSinCargar(false);
  }, []);
  const alternarSinCargar = useCallback(() => {
    setSinCargar((v) => !v); setAtencion(false);
  }, []);
  const elegirActividad = useCallback((act: string) => {
    setActividad((actual) => (actual === act ? '' : act));
  }, []);
  const elegirEstablecimiento = useCallback((est: string) => {
    setEstablecimiento((actual) => (actual === est ? '' : est));
  }, []);

  // Un solo objeto memoizado: cambia solo cuando cambia algo de adentro, así el
  // encabezado (memo) se vuelve a dibujar exactamente cuando hace falta.
  return useMemo(() => ({
    busqueda, setBusqueda, actividad, establecimiento, atencion, sinCargar,
    opcionesActividad, opcionesEstablecimiento, hayAtencion, haySinCargar, hayFiltros, filtrados,
    limpiar, alternarAtencion, alternarSinCargar, elegirActividad, elegirEstablecimiento,
  }), [
    busqueda, actividad, establecimiento, atencion, sinCargar,
    opcionesActividad, opcionesEstablecimiento, hayAtencion, haySinCargar, hayFiltros, filtrados,
    limpiar, alternarAtencion, alternarSinCargar, elegirActividad, elegirEstablecimiento,
  ]);
}

/** Los chips se ven compactos a propósito; el hitSlop les da los 44 táctiles. */
const HIT_CHIP = { top: 10, bottom: 10, left: 4, right: 4 };

/**
 * Los chips de filtro viven aparte del buscador y memoizados porque no dependen
 * del texto que se tipea: así tipear no obliga a volver a medir y dibujar un
 * ScrollView horizontal entero en cada tecla.
 */
const FilaChips = memo(function FilaChips({ filtros, c, s }: {
  filtros: FiltrosCaballos;
  c: ThemeColors;
  s: Styles;
}) {
  const {
    actividad, establecimiento, atencion, sinCargar, hayAtencion, haySinCargar,
    opcionesActividad, opcionesEstablecimiento,
    limpiar, alternarAtencion, alternarSinCargar, elegirActividad, elegirEstablecimiento,
  } = filtros;
  const sinFiltro = !actividad && !establecimiento && !atencion && !sinCargar;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={s.filterRow}
      style={s.filterScroll}
    >
      <PressableScale
        style={[s.filterChip, sinFiltro && s.filterChipActive]}
        onPress={() => { haptic.selection(); limpiar(); }}
        hitSlop={HIT_CHIP}
        accessibilityRole="button"
        accessibilityState={{ selected: sinFiltro }}
      >
        <Text style={[s.filterChipText, sinFiltro && s.filterChipTextActive]}>Todos</Text>
      </PressableScale>
      {/* Segundo, pegado a "Todos": es el atajo a lo urgente, no un filtro más.
          El punto rojo repite el color del chip de la tarjeta. */}
      {hayAtencion ? (
        <PressableScale
          style={[s.filterChip, atencion && s.filterChipActive]}
          onPress={() => { haptic.selection(); alternarAtencion(); }}
          hitSlop={HIT_CHIP}
          accessibilityRole="button"
          accessibilityState={{ selected: atencion }}
          accessibilityLabel="Ver solo los caballos que necesitan atención"
        >
          <View style={[s.filterChipPunto, { backgroundColor: c.danger }]} />
          <Text style={[s.filterChipText, atencion && s.filterChipTextActive]}>Atención</Text>
        </PressableScale>
      ) : null}
      {/* "Sin cargar" al lado, con el punto apagado del chip `sin_datos`: es
          información que falta, no una alarma, y el gris lo dice sin leer. */}
      {haySinCargar ? (
        <PressableScale
          style={[s.filterChip, sinCargar && s.filterChipActive]}
          onPress={() => { haptic.selection(); alternarSinCargar(); }}
          hitSlop={HIT_CHIP}
          accessibilityRole="button"
          accessibilityState={{ selected: sinCargar }}
          accessibilityLabel="Ver solo los caballos con vacunas sin cargar"
        >
          <View style={[s.filterChipPunto, { backgroundColor: c.textFaint }]} />
          <Text style={[s.filterChipText, sinCargar && s.filterChipTextActive]}>Sin cargar</Text>
        </PressableScale>
      ) : null}
      {opcionesActividad.map((act) => (
        <PressableScale
          key={act}
          style={[s.filterChip, actividad === act && s.filterChipActive]}
          onPress={() => { haptic.selection(); elegirActividad(act); }}
          hitSlop={HIT_CHIP}
          accessibilityRole="button"
          accessibilityState={{ selected: actividad === act }}
        >
          <Text style={[s.filterChipText, actividad === act && s.filterChipTextActive]}>{act}</Text>
        </PressableScale>
      ))}
      {opcionesEstablecimiento.map((est) => (
        <PressableScale
          key={est}
          style={[s.filterChip, establecimiento === est && s.filterChipActive]}
          onPress={() => { haptic.selection(); elegirEstablecimiento(est); }}
          hitSlop={HIT_CHIP}
          accessibilityRole="button"
          accessibilityState={{ selected: establecimiento === est }}
        >
          <Building2 size={12} color={establecimiento === est ? c.surface : c.textMuted} strokeWidth={2} />
          <Text style={[s.filterChipText, establecimiento === est && s.filterChipTextActive]}>{est}</Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
});

/**
 * Encabezado de la lista como componente propio y estable: si fuera un JSX
 * armado adentro del render, la FlatList lo trataría como un nodo nuevo cada
 * vez. El estado del buscador sigue viviendo en la pantalla y entra por props,
 * así el TextInput nunca se remonta y no pierde el foco mientras se escribe.
 */
const CabezaCaballos = memo(function CabezaCaballos({
  puedeCrear, onCrear, hayBuscador, filtros, c, s,
}: {
  puedeCrear: boolean;
  onCrear: () => void;
  hayBuscador: boolean;
  filtros: FiltrosCaballos;
  c: ThemeColors;
  s: Styles;
}) {
  return (
    <>
      <View style={s.header}>
        <Text style={s.title}>Tus caballos</Text>
        {puedeCrear ? (
          <PressableScale
            style={s.addBtn}
            onPress={onCrear}
            accessibilityRole="button"
            accessibilityLabel="Agregar caballo"
          >
            <Plus size={24} color={c.bg} strokeWidth={2.2} />
          </PressableScale>
        ) : null}
      </View>

      {hayBuscador ? (
        <View style={s.searchWrap}>
          <Search size={18} color={c.textFaint} strokeWidth={1.9} />
          <TextInput
            style={s.searchInput}
            value={filtros.busqueda}
            onChangeText={filtros.setBusqueda}
            placeholder="Buscar un caballo"
            placeholderTextColor={c.textFaint}
            returnKeyType="search"
            clearButtonMode="while-editing"
            autoCorrect={false}
          />
        </View>
      ) : null}

      {filtros.hayFiltros ? <FilaChips filtros={filtros} c={c} s={s} /> : null}
    </>
  );
});

function CaballosScreen() {
  const { can } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { data: horses, isLoading, isError, refetch, isRefetching } = useHorses();
  const { data: dashboard } = useDashboard();
  const router = useRouter();
  const filtros = useFiltrosCaballos(horses);
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const listRef = useRef<FlatList<Horse>>(null);
  useScrollToTop(listRef);

  const spendMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of dashboard?.spend_by_horse ?? []) map[item.horse_id] = item.total;
    return map;
  }, [dashboard?.spend_by_horse]);

  // El buscador aparece recién cuando hay tantos caballos que mirar la lista
  // deja de alcanzar; con cinco es ruido en pantalla.
  const hayBuscador = (horses ?? []).length >= 6;

  const irANuevo = useCallback(() => {
    haptic.medium();
    nav.push(router, Routes.caballoNuevo);
  }, [router]);

  const puedeCrear = can('horses', 'create');

  const renderItem = useCallback(({ item }: { item: Horse }) => (
    <HorseCard horse={item} monthlySpend={spendMap[item.id]} c={c} s={s} />
  ), [spendMap, c, s]);

  // El encabezado se arma una sola vez por dependencia real. Es un elemento de
  // un componente estable, no un JSX anonimo: la FlatList lo reconcilia en vez
  // de remontarlo, asi el TextInput del buscador conserva el foco al tipear.
  const encabezado = useMemo(() => (
    <CabezaCaballos
      puedeCrear={puedeCrear}
      onCrear={irANuevo}
      hayBuscador={hayBuscador}
      filtros={filtros}
      c={c}
      s={s}
    />
  ), [puedeCrear, irANuevo, hayBuscador, filtros, c, s]);

  if (isLoading) {
    return (
      <View style={[s.root, { paddingTop: insets.top }]}>
        <View style={s.header}>
          <Text style={s.title}>Tus caballos</Text>
        </View>
        <View style={s.skeletonWrap}>
          {[1, 2, 3].map((i) => <HorseCardSkeleton key={i} />)}
        </View>
      </View>
    );
  }

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {/* La entrada la hace el conjunto, una sola vez, desde el contenedor. Las
          celdas quedan quietas: animarlas adentro del renderItem revive la
          animación sobre cada vista reciclada al scrollear. */}
      <Animated.View entering={entradaLista()} style={s.flex}>
        <FlatList
          ref={listRef}
          data={filtros.filtrados}
          keyExtractor={(h) => h.id}
          contentContainerStyle={[s.list, { paddingBottom: pie }]}
          ListHeaderComponent={encabezado}
          ListEmptyComponent={
            isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : filtros.busqueda.trim() ? (
              <EmptyState
                icon="search-outline"
                title="Ningún caballo con ese nombre"
                message="Probá con otra parte del nombre."
              />
            ) : filtros.atencion ? (
              // Decir "no hay caballos registrados" con el filtro puesto sería
              // mentira: lo que no hay es nada pendiente.
              <EmptyState
                icon="checkmark-circle-outline"
                title="Está todo al día"
                message="Ningún caballo tiene la sanidad vencida ni por vencer."
              />
            ) : filtros.sinCargar ? (
              <EmptyState
                icon="checkmark-circle-outline"
                title="Libreta completa"
                message="Todos los caballos tienen sus vacunas cargadas."
              />
            ) : (
              <EmptyState
                icon="paw-outline"
                title="No hay caballos registrados"
                message="Registrá el primer caballo para empezar a gestionar su historial."
                actionLabel={puedeCrear ? 'Registrar caballo' : undefined}
                onAction={irANuevo}
              />
            )
          }
          renderItem={renderItem}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />
          }
          showsVerticalScrollIndicator={false}
          keyboardDismissMode="on-drag"
          // La tarjeta trae foto, chip y sombra: conviene montar pocas por tanda y
          // soltar las que quedan lejos antes que tener medio listado vivo.
          initialNumToRender={6}
          maxToRenderPerBatch={5}
          windowSize={7}
        />
      </Animated.View>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

/** El punto de estado de los chips. No hay token para algo tan chico. */
const PUNTO = 6;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  /** Contenedor de la lista: sólo existe para animar la entrada del conjunto. */
  flex: { flex: 1 },
  list: { paddingHorizontal: space[4], gap: space[4] },
  skeletonWrap: { paddingHorizontal: space[4], gap: space[4] },

  /* ─── Encabezado ───────────────────────────────────────────────────────── */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space[3],
    paddingBottom: space[2],
  },
  title: { fontSize: text['2xl'], fontWeight: weight.bold, color: c.text, letterSpacing: -1.1 },
  // Negro y no verde: el verde es la acción principal de una pantalla y acá la
  // acción principal es entrar a un caballo, no crear uno nuevo.
  addBtn: {
    width: 46, height: 46, borderRadius: radius.thumb,
    backgroundColor: c.text,
    alignItems: 'center', justifyContent: 'center',
  },

  /* ─── Buscador ─────────────────────────────────────────────────────────── */
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: space[2],
    height: space[12], borderRadius: radius.thumb,
    backgroundColor: c.surface,
    paddingHorizontal: space[4],
    marginTop: space[2],
    ...(c.isDark ? {} : shadow.sm),
  },
  searchInput: { flex: 1, fontSize: text.base, color: c.text, padding: 0 },

  /* ─── Filtros ──────────────────────────────────────────────────────────── */
  // Alto del chip más el aire vertical de la fila: el mínimo táctil justo.
  filterScroll: { maxHeight: touch.min, marginTop: space[3] },
  filterRow: { gap: space[2], paddingVertical: space[1] },
  filterChip: {
    flexDirection: 'row', alignItems: 'center', gap: space[1],
    height: space[9], paddingHorizontal: space[4],
    borderRadius: radius.full,
    backgroundColor: c.surface,
    ...(c.isDark ? {} : shadow.sm),
  },
  // Selección neutra invertida (como los toggles de apps consolidadas).
  filterChipActive: { backgroundColor: c.text },
  filterChipPunto: { width: PUNTO, height: PUNTO, borderRadius: radius.full },
  filterChipText: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  filterChipTextActive: { color: c.bg, fontWeight: weight.semibold },

  /* ─── Tarjeta ──────────────────────────────────────────────────────────── */
  card: {
    flexDirection: 'row',
    gap: space[3],
    padding: space[3],
    borderRadius: radius.card,
    backgroundColor: c.surface,
    ...(c.isDark ? {} : shadow.lg),
  },
  cardPhoto: { width: 96, height: 116, borderRadius: radius.xl, backgroundColor: c.surfaceAlt },
  cardPhotoPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  cardBody: { flex: 1, minWidth: 0, paddingVertical: space[1], paddingRight: space[1] },
  cardNameRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  cardName: {
    flexShrink: 1,
    fontSize: text.lg, fontWeight: weight.bold, color: c.text, letterSpacing: -0.5,
  },
  cardMeta: { fontSize: text.sm, color: c.textMuted, marginTop: 2 },
  cardEstab: { fontSize: text.sm, color: c.textFaint, marginTop: 2 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: space[2],
    alignSelf: 'flex-start',
    height: space[7], paddingHorizontal: space[3],
    borderRadius: radius.full,
    marginTop: space[2],
    maxWidth: '100%',
  },
  chipPunto: { width: PUNTO, height: PUNTO, borderRadius: radius.full },
  chipText: { flexShrink: 1, fontSize: text.xs, fontWeight: weight.semibold },
  cardSpacer: { flex: 1, minHeight: space[2] },
  cardSpendRow: { flexDirection: 'row', alignItems: 'baseline', gap: space[1] },
  cardSpend: {
    fontSize: text.md, fontWeight: weight.bold, color: c.text, letterSpacing: -0.5,
  },
  cardSpendLabel: { fontSize: text.xs, color: c.textFaint },
});

/**
 * Peón y jinete tienen su propia versión (modo de campo, components/campo).
 */
export default function CaballosScreenRol() {
  const { user } = useAuth();
  return esRolDeCampo(user?.role) ? <CaballosCampo /> : <CaballosScreen />;
}
