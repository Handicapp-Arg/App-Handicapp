import { memo, useCallback, useEffect, useState, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, RefreshControl, ScrollView, Pressable,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScrollToTop } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Search, Plus, ChevronRight, ChevronDown, Star, KeyRound, Check, CircleCheck } from 'lucide-react-native';
import { useHorses, labelSexo } from '../../../hooks/use-horses';
import { useDashboard } from '../../../hooks/use-dashboard';
import { usePlanStatus, cobrosActivos } from '../../../hooks/use-plan';
import { SANITARY_DISEASES } from '../../../hooks/use-medical';
import { formatMoney } from '../../../lib/currency';
import { Skeleton } from '../../../components/Skeleton';
import { PressableScale } from '../../../components/PressableScale';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { ActionSheet } from '../../../components/ActionSheet';
import { Avatar } from '../../../components/Avatar';
import { AppImage } from '../../../components/AppImage';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { textoEdad } from '../../../lib/fechas';
import { VENDE_PLANES } from '../../../lib/tienda';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import type { Horse } from '../../../../packages/shared/src';
import { photoScrim } from '../../../styles/tokens';
import { usePieConBarra } from '../../../lib/barra';
import { esRolDeCampo } from '../../../lib/pestanas';
import { CaballosCampo } from '../../../components/campo/CaballosCampo';
import { AccesoRapido } from '../../../components/campo/AccesoRapido';
import { coincideCaballo, etiquetaNumero } from '../../../components/campo/campo-util';
import { HorseIcon } from '../../../components/icons/equine';
import { FotoCaballo, CampanaAvisos } from '../../../components/campo/piezas';
import {
  GlassButton, HorseGlyph, PhotoChip, Section, Row, IconTile, Segmented, Card, ios, ui,
} from '../../../components/ui';
import { chipSanitario } from '../../../components/caballo/CabeceraFicha';
import { fechaDia, esFechaReal } from '../../../components/caballo/fechas';

/* ─────────────────────────── Semáforo ─────────────────────────── */

/**
 * "Necesita atención" = vencida (rojo) o por vencer (amarillo). `sin_datos`
 * queda afuera a propósito: lo que falta cargar tiene su propio filtro.
 */
function necesitaAtencion(health: Horse['health']): boolean {
  return health?.status === 'rojo' || health?.status === 'amarillo';
}

/** Alguna vacuna de la libreta nunca se registró (aunque esté en rojo). */
function tieneSinCargar(health: Horse['health']): boolean {
  return (health?.faltan ?? 0) > 0;
}

/** Libreta completa y nada vencido ni por vencer. */
function estaAlDia(health: Horse['health']): boolean {
  return health?.status === 'verde';
}

/** "N.º 214 · Hembra · 6 años · alazana". El número va primero: es por lo que se lo busca en el campo. */
function edadReal(iso: string | null | undefined): string | null {
  return esFechaReal(iso) ? textoEdad(iso) : null;
}

function datoCaballo(h: Horse): string {
  const edad = edadReal(h.birth_date);
  return [
    etiquetaNumero(h),
    labelSexo(h.sex),
    edad,
    h.color ? h.color.toLowerCase() : null,
  ].filter(Boolean).join(' · ') || (h.activity?.name ?? h.breed?.name ?? '');
}

/** Línea de estado de las filas: "Influenza vencida · 15 sep", "Al día". */
function lineaSanitaria(h: Horse, c: ThemeColors, larga = false): { texto: string; color: string; icono: 'check' | 'bang' | null } | null {
  const hl = h.health;
  if (!hl) return null;
  const fecha = fechaDia(hl.next_due, false);
  if (hl.status === 'rojo') {
    const base = hl.name ? `${hl.name} vencida` : 'Vacuna vencida';
    return { texto: fecha ? (larga ? `${base} el ${fecha}` : `${base} · ${fecha}`) : base, color: c.danger, icono: 'bang' };
  }
  if (hl.status === 'amarillo') {
    const base = hl.name ? `${hl.name} por vencer` : 'Vacuna por vencer';
    return { texto: fecha ? (larga ? `${hl.name ?? 'Vacuna'} vence el ${fecha}` : `${base} · ${fecha}`) : base, color: c.warning, icono: 'bang' };
  }
  if (hl.status === 'sin_datos') {
    return { texto: hl.faltan === 1 ? 'Falta cargar 1 vacuna' : `Faltan ${hl.faltan} vacunas`, color: c.textMuted, icono: null };
  }
  return { texto: 'Al día', color: c.success, icono: 'check' };
}

/* ─────────────────────────── Filtros ─────────────────────────── */

type Filtro = 'todos' | 'atencion' | 'vencidas' | 'al_dia' | 'sin_cargar';

const PASA: Record<Filtro, (h: Horse) => boolean> = {
  todos: () => true,
  atencion: (h) => necesitaAtencion(h.health),
  vencidas: (h) => h.health?.status === 'rojo',
  al_dia: (h) => estaAlDia(h.health),
  sin_cargar: (h) => tieneSinCargar(h.health),
};

/** Filtro rápido por sexo (haras y veterinario): yeguas o padrillos. */
type Sexo = '' | 'hembra' | 'macho';

interface FiltrosCaballos {
  sexo: Sexo;
  elegirSexo: (v: Sexo) => void;
  cuentaSexo: { hembra: number; macho: number };
  busqueda: string;
  setBusqueda: (v: string) => void;
  filtro: Filtro;
  elegirFiltro: (f: Filtro) => void;
  actividad: string;
  elegirActividad: (v: string) => void;
  establecimiento: string;
  elegirEstablecimiento: (v: string) => void;
  propietario: string;
  setPropietario: (v: string) => void;
  opcionesActividad: string[];
  opcionesEstablecimiento: string[];
  opcionesPropietario: string[];
  cuenta: Record<Filtro, number>;
  filtrados: Horse[];
}

function useFiltrosCaballos(horses: Horse[] | undefined): FiltrosCaballos {
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [actividad, setActividad] = useState('');
  const [establecimiento, setEstablecimiento] = useState('');
  const [propietario, setPropietario] = useState('');
  const [sexo, setSexo] = useState<Sexo>('');

  // Hoy manda acá con `?atencion=1` o `?sin_cargar=1`: aterrizar YA en esos
  // caballos. Es un efecto (no estado inicial) porque la pestaña queda montada.
  const { atencion: atencionParam, sin_cargar: sinCargarParam } =
    useLocalSearchParams<{ atencion?: string; sin_cargar?: string }>();
  useEffect(() => { if (atencionParam) setFiltro('atencion'); }, [atencionParam]);
  useEffect(() => { if (sinCargarParam) setFiltro('sin_cargar'); }, [sinCargarParam]);

  const lista = horses ?? [];
  const opcionesActividad = useMemo(
    () => [...new Set(lista.map((h) => h.activity?.name).filter(Boolean))] as string[], [lista],
  );
  const opcionesEstablecimiento = useMemo(
    () => [...new Set(lista.map((h) => h.establishment?.name).filter(Boolean))] as string[], [lista],
  );
  const opcionesPropietario = useMemo(
    () => [...new Set(lista.map((h) => h.owner?.name).filter(Boolean))] as string[], [lista],
  );
  const cuenta = useMemo(() => {
    const r = { todos: 0, atencion: 0, vencidas: 0, al_dia: 0, sin_cargar: 0 } as Record<Filtro, number>;
    for (const h of lista) (Object.keys(PASA) as Filtro[]).forEach((f) => { if (PASA[f](h)) r[f] += 1; });
    return r;
  }, [lista]);

  const cuentaSexo = useMemo(() => ({
    hembra: lista.filter((h) => h.sex === 'hembra').length,
    macho: lista.filter((h) => h.sex === 'macho').length,
  }), [lista]);

  // Nombre, propietario o número: en el teléfono, sobre la lista ya cargada.
  const filtrados = useMemo(
    () => lista.filter((h) =>
      PASA[filtro](h)
      && (!sexo || h.sex === sexo)
      && (!actividad || h.activity?.name === actividad)
      && (!establecimiento || h.establishment?.name === establecimiento)
      && (!propietario || h.owner?.name === propietario)
      && coincideCaballo(h, busqueda, { propietario: true })),
    [lista, filtro, sexo, actividad, establecimiento, propietario, busqueda],
  );

  const elegirFiltro = useCallback((f: Filtro) => {
    setFiltro((actual) => (actual === f && f !== 'todos' ? 'todos' : f));
    if (f === 'todos') { setActividad(''); setEstablecimiento(''); setSexo(''); }
  }, []);
  const elegirSexo = useCallback((v: Sexo) => setSexo((a) => (a === v ? '' : v)), []);
  const elegirActividad = useCallback((v: string) => setActividad((a) => (a === v ? '' : v)), []);
  const elegirEstablecimiento = useCallback((v: string) => setEstablecimiento((a) => (a === v ? '' : v)), []);

  return useMemo(() => ({
    sexo, elegirSexo, cuentaSexo,
    busqueda, setBusqueda, filtro, elegirFiltro, actividad, elegirActividad,
    establecimiento, elegirEstablecimiento, propietario, setPropietario,
    opcionesActividad, opcionesEstablecimiento, opcionesPropietario, cuenta, filtrados,
  }), [
    sexo, elegirSexo, cuentaSexo,
    busqueda, filtro, elegirFiltro, actividad, elegirActividad, establecimiento, elegirEstablecimiento,
    propietario, opcionesActividad, opcionesEstablecimiento, opcionesPropietario, cuenta, filtrados,
  ]);
}

/* ─────────────────────────── Piezas ─────────────────────────── */

type Variante = 'propietario' | 'establecimiento' | 'veterinario';

/** Chip de filtro: píldora blanca; elegido en tinte con texto blanco. */
function Chip({ label, count, punto, activo, onPress, c }: {
  label: string; count?: number; punto?: string; activo: boolean; onPress: () => void; c: ThemeColors;
}) {
  return (
    <PressableScale
      scaleTo={0.95}
      onPress={() => { haptic.selection(); onPress(); }}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      accessibilityLabel={count != null ? `${label}, ${count}` : label}
      style={[st.chip, { backgroundColor: activo ? c.sel : c.surface }]}
    >
      {punto && !activo ? <View style={[st.chipPunto, { backgroundColor: punto }]} /> : null}
      <Text style={[st.chipText, { color: activo ? c.onSel : c.text }]} numberOfLines={1}>{label}</Text>
      {count != null ? (
        <Text style={[st.chipText, { color: activo ? c.onSel : c.textMuted, opacity: activo ? 0.85 : 1 }]}>{count}</Text>
      ) : null}
    </PressableScale>
  );
}

/** Tarjeta grande de foto (propietario). */
const HorseCard = memo(function HorseCard({ horse, gasto }: { horse: Horse; gasto?: number }) {
  const router = useRouter();
  const { c } = useTheme();
  const chip = chipSanitario(horse.health);
  const dato = [datoCaballo(horse), gasto && gasto > 0 ? `${formatMoney(gasto)} este mes` : null].filter(Boolean).join(' · ');
  return (
    <PressableScale
      scaleTo={0.98}
      style={[st.card, { backgroundColor: c.surfaceAlt }]}
      onPress={() => { haptic.light(); nav.push(router, Routes.caballo(horse.id)); }}
      accessibilityRole="button"
      accessibilityLabel={`${horse.name}${chip ? `, ${chip.label}` : ''}${horse.entrenamiento_pendiente ? ', entrenamiento pendiente' : ''}`}
    >
      {horse.image_url ? (
        <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} />
      ) : (
        // Sin foto: gris neutro con el caballito, igual que FotoCaballo.
        <View style={[StyleSheet.absoluteFill, st.cardSinFoto, { backgroundColor: c.surfaceAlt }]}>
          <HorseGlyph size={72} color={c.textFaint} />
        </View>
      )}
      <LinearGradient colors={[...photoScrim]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.35 }} end={{ x: 0, y: 1 }} />
      {chip ? <PhotoChip label={chip.label} tone={chip.tone} style={st.cardChip} /> : null}
      {/* Jinete: la tarea Entrenamiento de hoy todavía no está tildada. */}
      {horse.entrenamiento_pendiente ? <PhotoChip label="Entrenamiento pendiente" tone="warn" style={st.cardChipDer} /> : null}
      <View style={st.cardPie}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={st.cardNombreRow}>
            <Text style={st.cardNombre} numberOfLines={1}>{horse.name}</Text>
          </View>
          {dato ? <Text style={st.cardDato} numberOfLines={1}>{dato}</Text> : null}
        </View>
        <View style={st.cardIr}>
          <ChevronRight size={18} color="#fff" strokeWidth={2.6} />
        </View>
      </View>
    </PressableScale>
  );
});

/** Miniatura de las filas (establecimiento / veterinario): la foto de caballo de toda la app. */
function Miniatura({ horse }: { horse: Horse }) {
  return <FotoCaballo uri={horse.image_url} nombre={horse.name} size={64} />;
}

function IconoEstado({ tipo, color }: { tipo: 'check' | 'bang' | null; color: string }) {
  if (!tipo) return null;
  return (
    <View style={[st.estadoIcono, { backgroundColor: color }]}>
      {tipo === 'check'
        ? <Check size={9} color="#fff" strokeWidth={4} />
        : <Text style={st.estadoBang}>!</Text>}
    </View>
  );
}

/** Fila con miniatura (establecimiento): nombre, dato y estado sanitario. */
function FilaCaballo({ horse, c, onPress }: { horse: Horse; c: ThemeColors; onPress: () => void }) {
  const linea = lineaSanitaria(horse, c);
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={horse.name}
      style={({ pressed }) => [st.fila, pressed && { backgroundColor: c.surfaceAlt }]}
    >
      <Miniatura horse={horse} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>{horse.name}</Text>
        <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>{datoCaballo(horse)}</Text>
        {horse.entrenamiento_pendiente ? (
          <Text style={[ios.footnote, { color: c.warning, fontWeight: '600' }]} numberOfLines={1}>Entrenamiento pendiente</Text>
        ) : null}
        {linea ? (
          <View style={st.estadoRow}>
            <IconoEstado tipo={linea.icono} color={linea.icono === 'check' ? c.sys.green : linea.color === c.warning ? c.sys.orange : c.sys.red} />
            <Text style={[ios.footnote, { color: linea.color, fontWeight: '600', flexShrink: 1 }]} numberOfLines={1}>{linea.texto}</Text>
          </View>
        ) : null}
      </View>
      <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
    </Pressable>
  );
}

/** Puntos de la libreta: cargadas (verde, rojo si hay vencida) y sin cargar (gris). */
function PuntosLibreta({ horse, c }: { horse: Horse; c: ThemeColors }) {
  const total = SANITARY_DISEASES.length;
  const faltan = Math.min(total, horse.health?.faltan ?? total);
  const cargadas = total - faltan;
  const st0 = horse.health?.status;
  return (
    <View style={st.puntosRow}>
      <View style={{ flexDirection: 'row', gap: 3 }}>
        {Array.from({ length: total }, (_, i) => {
          const color = i >= cargadas
            ? c.surfaceAlt
            : i === 0 && st0 === 'rojo' ? c.sys.red
              : i === 0 && st0 === 'amarillo' ? c.sys.orange
                : c.sys.green;
          return <View key={i} style={[st.punto, { backgroundColor: color }]} />;
        })}
      </View>
      <Text style={[ios.caption, { color: c.textMuted }]}>{cargadas} de {total}</Text>
    </View>
  );
}

/** Fila del veterinario: nombre + dato chico, vencimiento y puntos de libreta. */
function FilaVet({ horse, c, onPress }: { horse: Horse; c: ThemeColors; onPress: () => void }) {
  const linea = lineaSanitaria(horse, c, true);
  const dato = [etiquetaNumero(horse), labelSexo(horse.sex), edadReal(horse.birth_date) ??horse.color?.toLowerCase()]
    .filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={horse.name}
      style={({ pressed }) => [st.fila, pressed && { backgroundColor: c.surfaceAlt }]}
    >
      <Miniatura horse={horse} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>
          {horse.name}
          {dato ? <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '400' }]}>  {dato}</Text> : null}
        </Text>
        {linea ? (
          <View style={st.estadoRow}>
            <IconoEstado tipo={linea.icono} color={linea.icono === 'check' ? c.sys.green : linea.color === c.warning ? c.sys.orange : c.sys.red} />
            <Text style={[ios.subhead, { color: linea.color, flexShrink: 1 }]} numberOfLines={1}>{linea.texto}</Text>
          </View>
        ) : null}
        <PuntosLibreta horse={horse} c={c} />
      </View>
      <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
    </Pressable>
  );
}

/** Encabezado de grupo con avatar: "JP Juan Propietario ........ 3 caballos". */
function CabezaGrupo({ titulo, sub, derecha, c, avatar = true }: {
  titulo: string; sub?: string; derecha?: string; c: ThemeColors; avatar?: boolean;
}) {
  return (
    <View style={st.grupoCabeza}>
      {avatar ? <Avatar name={titulo} size={24} /> : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} numberOfLines={1}>{titulo}</Text>
        {sub ? <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>{sub}</Text> : null}
      </View>
      {derecha ? <Text style={[ios.subhead, { color: c.textMuted }]}>{derecha}</Text> : null}
    </View>
  );
}

/* ─────────────────────────── Encabezado ─────────────────────────── */

const Cabeza = memo(function Cabeza({
  variante, titulo, subtitulo, filtros, puedeCrear, onCrear, vista, setVista, c,
}: {
  variante: Variante;
  titulo: string;
  subtitulo: React.ReactNode;
  filtros: FiltrosCaballos;
  puedeCrear: boolean;
  onCrear: () => void;
  vista: 'propietario' | 'establecimiento';
  setVista: (v: 'propietario' | 'establecimiento') => void;
  c: ThemeColors;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { cuenta, filtro, elegirFiltro } = filtros;
  // Yeguas / Padrillos: para quien trabaja el plantel (haras, encargado, veterinario).
  const conSexo = variante !== 'propietario';

  return (
    <View>
      {/* Barra propia con botones de vidrio (como Hoy). */}
      <View style={st.barra}>
        {/* El QR ya no vive acá: es el botón grande de abajo (AccesoRapido). */}
        <CampanaAvisos />
        {/* Agregar caballo siempre a mano para quien puede (propietario y establecimiento). */}
        {(variante === 'propietario' || variante === 'establecimiento') && puedeCrear ? (
          <GlassButton onPress={onCrear} accessibilityLabel="Agregar caballo">
            <Plus size={22} color={c.brand} strokeWidth={2.6} />
          </GlassButton>
        ) : null}
        {variante === 'propietario' ? (
          <Pressable
            onPress={() => { haptic.selection(); router.navigate('/(tabs)/perfil' as never); }}
            accessibilityRole="button"
            accessibilityLabel="Tu perfil"
            hitSlop={6}
          >
            <Avatar name={user?.name} avatarColor={user?.avatar_color} size={44} />
          </Pressable>
        ) : null}
      </View>

      <View style={st.titulo}>
        <Text style={[ios.largeTitle, { color: c.text }]} accessibilityRole="header">{titulo}</Text>
        <View style={{ marginTop: 2 }}>{subtitulo}</View>
      </View>

      {/* Llegar rápido a un caballo: escanear el QR (roles de campo) y buscar
          por nombre, propietario o número. El propietario solo busca. */}
      <AccesoRapido
        valor={filtros.busqueda}
        onChange={filtros.setBusqueda}
        escanear={variante !== 'propietario'}
        placeholder={variante === 'propietario' ? 'Nombre o número' : 'Nombre, propietario o número'}
        style={{ marginTop: 14 }}
      />

      {variante === 'veterinario' ? (
        <>
          <Segmented
            style={{ marginHorizontal: ui.inset, marginTop: 14 }}
            options={[{ value: 'propietario', label: 'Por propietario' }, { value: 'establecimiento', label: 'Por establecimiento' }]}
            value={vista}
            onChange={setVista}
          />
          <View style={st.contadores}>
            {([
              ['vencidas', 'Vencidas', c.danger],
              ['al_dia', 'Al día', c.success],
              ['sin_cargar', 'Sin cargar', c.textMuted],
            ] as const).map(([f, label, color]) => (
              <Card
                key={f}
                style={[st.contador, filtro === f && { borderWidth: 2, borderColor: color }]}
                onPress={() => elegirFiltro(f)}
              >
                <Text style={[ios.bigNumber, { color }]}>{cuenta[f]}</Text>
                <Text style={[ios.footnote, { color: c.text, fontWeight: '600', marginTop: 4 }]} numberOfLines={1}>{label}</Text>
              </Card>
            ))}
          </View>
          {filtros.cuentaSexo.hembra > 0 || filtros.cuentaSexo.macho > 0 ? (
            <View style={[st.chips, { flexDirection: 'row' }]}>
              {conSexo && filtros.cuentaSexo.hembra > 0 ? <Chip label="Yeguas" count={filtros.cuentaSexo.hembra} activo={filtros.sexo === 'hembra'} onPress={() => filtros.elegirSexo('hembra')} c={c} /> : null}
              {conSexo && filtros.cuentaSexo.macho > 0 ? <Chip label="Padrillos" count={filtros.cuentaSexo.macho} activo={filtros.sexo === 'macho'} onPress={() => filtros.elegirSexo('macho')} c={c} /> : null}
            </View>
          ) : null}
        </>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.chips} style={{ flexGrow: 0 }}>
          <Chip label="Todos" count={cuenta.todos} activo={filtro === 'todos' && !filtros.actividad && !filtros.establecimiento && !filtros.sexo} onPress={() => elegirFiltro('todos')} c={c} />
          {conSexo && filtros.cuentaSexo.hembra > 0 ? <Chip label="Yeguas" count={filtros.cuentaSexo.hembra} activo={filtros.sexo === 'hembra'} onPress={() => filtros.elegirSexo('hembra')} c={c} /> : null}
          {conSexo && filtros.cuentaSexo.macho > 0 ? <Chip label="Padrillos" count={filtros.cuentaSexo.macho} activo={filtros.sexo === 'macho'} onPress={() => filtros.elegirSexo('macho')} c={c} /> : null}
          {variante === 'establecimiento' ? (
            <>
              {cuenta.vencidas > 0 ? <Chip label="Vencidas" count={cuenta.vencidas} punto={c.sys.red} activo={filtro === 'vencidas'} onPress={() => elegirFiltro('vencidas')} c={c} /> : null}
              {cuenta.atencion > cuenta.vencidas ? <Chip label="Atención" count={cuenta.atencion} punto={c.sys.orange} activo={filtro === 'atencion'} onPress={() => elegirFiltro('atencion')} c={c} /> : null}
              {cuenta.al_dia > 0 ? <Chip label="Al día" count={cuenta.al_dia} punto={c.sys.green} activo={filtro === 'al_dia'} onPress={() => elegirFiltro('al_dia')} c={c} /> : null}
            </>
          ) : (
            cuenta.atencion > 0 ? <Chip label="Necesitan atención" count={cuenta.atencion} punto={c.sys.red} activo={filtro === 'atencion'} onPress={() => elegirFiltro('atencion')} c={c} /> : null
          )}
          {cuenta.sin_cargar > 0 ? <Chip label="Sin cargar" count={cuenta.sin_cargar} punto={c.sys.gray} activo={filtro === 'sin_cargar'} onPress={() => elegirFiltro('sin_cargar')} c={c} /> : null}
          {filtros.opcionesActividad.length > 1 ? filtros.opcionesActividad.map((a) => (
            <Chip key={`a-${a}`} label={a} activo={filtros.actividad === a} onPress={() => filtros.elegirActividad(a)} c={c} />
          )) : null}
          {variante === 'propietario' && filtros.opcionesEstablecimiento.length > 1 ? filtros.opcionesEstablecimiento.map((e) => (
            <Chip key={`e-${e}`} label={e} activo={filtros.establecimiento === e} onPress={() => filtros.elegirEstablecimiento(e)} c={c} />
          )) : null}
        </ScrollView>
      )}
    </View>
  );
});

/* ─────────────────────────── Pantalla ─────────────────────────── */

type Item =
  | { tipo: 'card'; key: string; horse: Horse }
  | { tipo: 'grupo'; key: string; titulo: string; sub?: string; derecha?: string; horses: Horse[] };

function CaballosScreen() {
  const { can, user } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const pie = usePieConBarra();
  const { data: horses, isLoading, isError, refetch, isRefetching } = useHorses();
  const { data: dashboard } = useDashboard();
  const filtros = useFiltrosCaballos(horses);
  const listRef = useRef<FlatList<Item>>(null);
  useScrollToTop(listRef);

  const rol = user?.role;
  const variante: Variante = rol === 'veterinario' ? 'veterinario'
    : rol === 'establecimiento' || rol === 'encargado' ? 'establecimiento'
      : 'propietario';
  const esPropietario = variante === 'propietario';
  const { data: plan } = usePlanStatus();
  // Con los cobros apagados (v1) no se habla de planes: ni nombre, ni tope.
  const conPlanes = cobrosActivos(plan);
  const planLabel = conPlanes ? plan?.label : undefined;

  const [vista, setVista] = useState<'propietario' | 'establecimiento'>('propietario');
  const [menuProp, setMenuProp] = useState(false);

  const puedeCrear = can('horses', 'create');
  const total = horses?.length ?? 0;
  const enLimite = conPlanes && !!plan?.is_limited && plan.horse_limit != null && plan.horse_count >= plan.horse_limit;

  const irANuevo = useCallback(() => {
    haptic.medium();
    nav.push(router, '/agregar-caballo');
  }, [router]);
  const abrir = useCallback((h: Horse) => nav.push(router, Routes.caballo(h.id)), [router]);

  const spendMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of dashboard?.spend_by_horse ?? []) map[item.horse_id] = item.total;
    return map;
  }, [dashboard?.spend_by_horse]);

  const items: Item[] = useMemo(() => {
    const lista = filtros.filtrados;
    if (esPropietario) return lista.map((h) => ({ tipo: 'card', key: h.id, horse: h }));
    const porEst = variante === 'veterinario' && vista === 'establecimiento';
    const grupos = new Map<string, Horse[]>();
    for (const h of lista) {
      const k = porEst ? (h.establishment?.name ?? 'Sin establecimiento') : (h.owner?.name ?? 'Sin propietario');
      grupos.set(k, [...(grupos.get(k) ?? []), h]);
    }
    return [...grupos.entries()].map(([titulo, hs]) => {
      const otros = [...new Set(hs.map((h) => (porEst ? h.owner?.name : h.establishment?.name)).filter(Boolean))] as string[];
      return {
        tipo: 'grupo' as const,
        key: titulo,
        titulo,
        sub: variante === 'veterinario' && otros.length ? otros.join(' · ') : undefined,
        derecha: variante === 'veterinario' ? String(hs.length) : `${hs.length} ${hs.length === 1 ? 'caballo' : 'caballos'}`,
        horses: hs,
      };
    });
  }, [filtros.filtrados, esPropietario, variante, vista]);

  const subtitulo = useMemo(() => {
    const sub = { color: c.textMuted };
    if (variante === 'veterinario') {
      const props = filtros.opcionesPropietario.length;
      return <Text style={[ios.subhead, sub]}>{total} {total === 1 ? 'asignado' : 'asignados'} · {props} {props === 1 ? 'propietario' : 'propietarios'}</Text>;
    }
    if (variante === 'establecimiento') {
      const hayVarios = filtros.opcionesPropietario.length > 1;
      return (
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
          <Text style={[ios.subhead, sub]}>{total} {total === 1 ? 'caballo' : 'caballos'}{hayVarios ? ' · ' : ''}</Text>
          {hayVarios ? (
            <Pressable
              onPress={() => { haptic.selection(); setMenuProp(true); }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Filtrar por propietario"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
            >
              <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]} numberOfLines={1}>
                {filtros.propietario || 'Todos los propietarios'}
              </Text>
              <ChevronDown size={14} color={c.brand} strokeWidth={2.6} />
            </Pressable>
          ) : null}
        </View>
      );
    }
    return (
      <Text style={[ios.subhead, sub]}>
        {total} {total === 1 ? 'caballo' : 'caballos'}{planLabel ? ` · ${planLabel}` : ''}
      </Text>
    );
  }, [variante, total, planLabel, filtros.opcionesPropietario.length, filtros.propietario, c]);

  const encabezado = useMemo(() => (
    <Cabeza
      variante={variante}
      titulo="Caballos"
      subtitulo={subtitulo}
      filtros={filtros}
      puedeCrear={puedeCrear && !enLimite}
      onCrear={irANuevo}
      vista={vista}
      setVista={setVista}
      c={c}
    />
  ), [variante, subtitulo, filtros, puedeCrear, enLimite, irANuevo, vista, c]);

  const renderItem = useCallback(({ item }: { item: Item }) => {
    if (item.tipo === 'card') {
      return <View style={st.cardWrap}><HorseCard horse={item.horse} gasto={spendMap[item.horse.id]} /></View>;
    }
    return (
      <View style={{ marginTop: 18 }}>
        <CabezaGrupo titulo={item.titulo} sub={item.sub} derecha={item.derecha} c={c} avatar={!(variante === 'veterinario' && vista === 'establecimiento')} />
        <Section style={{ marginTop: 8 }} separatorIndent={ui.inset + 64 + 12}>
          {item.horses.map((h) => (variante === 'veterinario'
            ? <FilaVet key={h.id} horse={h} c={c} onPress={() => abrir(h)} />
            : <FilaCaballo key={h.id} horse={h} c={c} onPress={() => abrir(h)} />))}
        </Section>
      </View>
    );
  }, [spendMap, c, variante, vista, abrir]);

  const sinCargarTotal = filtros.cuenta.sin_cargar;
  const pieLista = (
    <View>
      {variante === 'establecimiento' && items.length > 0 && sinCargarTotal > 0 ? (
        <Text style={[ios.footnote, st.nota, { color: c.textMuted }]}>
          {sinCargarTotal === total
            ? `Faltan vacunas por cargar en ${total === 1 ? 'el caballo' : `los ${total} caballos`}.`
            : `Faltan vacunas por cargar en ${sinCargarTotal} ${sinCargarTotal === 1 ? 'caballo' : 'caballos'}.`}
        </Text>
      ) : null}

      {variante === 'veterinario' ? (
        <>
          {items.length > 0 ? (
            <View style={{ paddingHorizontal: 20, marginTop: 10 }}>
              <View style={st.leyenda}>
                {([[c.sys.green, 'Al día'], [c.sys.red, 'Vencida'], [c.surfaceAlt, 'Sin cargar']] as const).map(([col, l]) => (
                  <View key={l} style={st.leyendaItem}>
                    <View style={[st.punto, { backgroundColor: col }]} />
                    <Text style={[ios.caption, { color: c.textMuted }]}>{l}</Text>
                  </View>
                ))}
              </View>
              <Text style={[ios.footnote, { color: c.textMuted, marginTop: 6 }]}>
                Libreta: {SANITARY_DISEASES.map((d) => d.name).join(', ').replace(/, ([^,]*)$/, ' y $1')}.
              </Text>
            </View>
          ) : null}
          <Section
            style={{ marginTop: 28 }}
            separatorIndent={58}
            footer="Para tener un caballo en tu lista, pedile al propietario que te asigne."
          >
            <Row
              title="Unirme a una caballeriza"
              left={<IconTile color={c.sys.orange}><KeyRound size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
              chevron
              onPress={() => nav.push(router, Routes.unirme)}
            />
          </Section>
        </>
      ) : null}

      {conPlanes && esPropietario && puedeCrear && total > 0 ? (
        <Section
          header="Tu plan"
          style={{ marginTop: 28 }}
          separatorIndent={58}
          footer={enLimite
            ? `Llegaste al límite del ${plan?.label ?? 'plan'}.${VENDE_PLANES ? ' Mejorá el plan para sumar más caballos.' : ''}`
            : undefined}
        >
          <Row
            title="Agregar caballo"
            titleStyle={enLimite ? { color: c.textMuted } : undefined}
            left={<IconTile color={enLimite ? c.sys.gray : c.brand}><Plus size={18} color={enLimite ? "#fff" : c.onBrand} strokeWidth={2.6} /></IconTile>}
            value={plan?.horse_limit != null ? `${plan.horse_count} de ${plan.horse_limit}` : undefined}
            disabled={enLimite}
            onPress={enLimite ? undefined : irANuevo}
          />
          <Row
            title={VENDE_PLANES ? 'Mejorar plan' : 'Mi plan'}
            left={<IconTile color={c.brand}><Star size={16} color={c.onBrand} strokeWidth={2.2} fill={c.onBrand} /></IconTile>}
            chevron
            onPress={() => nav.push(router, Routes.miPlan)}
          />
        </Section>
      ) : null}
    </View>
  );

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 60 }}>
        <View style={{ paddingHorizontal: 20, gap: 8 }}>
          <Skeleton height={34} width="50%" />
          <Skeleton height={15} width="40%" />
        </View>
        <View style={{ paddingHorizontal: ui.inset, gap: 12, marginTop: 20 }}>
          <Skeleton height={56} borderRadius={22} />
          {/* La misma silueta que lo que llega: tarjetas de foto (propietario) o filas. */}
          {esPropietario
            ? [0, 1].map((i) => <Skeleton key={i} height={236} borderRadius={28} />)
            : (
              <View style={{ marginTop: 18, borderRadius: ui.groupRadius, overflow: 'hidden', backgroundColor: c.surface }}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={st.fila}>
                    <Skeleton width={64} height={64} borderRadius={18} />
                    <View style={{ flex: 1, gap: 6 }}>
                      <Skeleton height={17} width="55%" />
                      <Skeleton height={13} width="75%" />
                    </View>
                  </View>
                ))}
              </View>
            )}
        </View>
      </View>
    );
  }

  const vacio = isError ? (
    <ErrorState onRetry={() => refetch()} />
  ) : filtros.busqueda.trim() ? (
    <EmptyState icon={Search} title="No hay coincidencias" message="Probá con otro nombre o número." />
  ) : filtros.sexo ? (
    <EmptyState icon={HorseIcon} title={filtros.sexo === 'hembra' ? 'Sin yeguas' : 'Sin padrillos'} message="Ninguna coincide con los filtros elegidos." />
  ) : filtros.filtro === 'atencion' || filtros.filtro === 'vencidas' ? (
    <EmptyState icon={CircleCheck} title="Está todo al día" message="Ningún caballo tiene la sanidad vencida ni por vencer." />
  ) : filtros.filtro === 'sin_cargar' ? (
    <EmptyState icon={CircleCheck} title="Libreta completa" message="Todos los caballos tienen sus vacunas cargadas." />
  ) : filtros.filtro === 'al_dia' ? (
    <EmptyState icon={HorseIcon} title="Ninguno al día" message="Revisá la libreta de cada caballo." />
  ) : (
    <EmptyState
      icon={HorseIcon}
      title={variante === 'veterinario' ? 'Sin caballos asignados' : 'Todavía no hay caballos'}
      message={variante === 'veterinario'
        ? 'Cuando un propietario te asigne un caballo, aparece acá.'
        : 'Agregá el primero para empezar a llevar su historial.'}
      actionLabel={puedeCrear && !enLimite ? 'Agregar caballo' : undefined}
      onAction={irANuevo}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <FlatList
        ref={listRef}
        data={items}
        keyExtractor={(it) => it.key}
        renderItem={renderItem}
        ListHeaderComponent={encabezado}
        ListEmptyComponent={vacio}
        ListFooterComponent={pieLista}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingTop: insets.top, paddingBottom: pie }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} />}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        maxToRenderPerBatch={5}
        windowSize={7}
      />

      <ActionSheet
        visible={menuProp}
        onClose={() => setMenuProp(false)}
        title="Propietario"
        acciones={[
          { label: 'Todos los propietarios', onPress: () => filtros.setPropietario('') },
          ...filtros.opcionesPropietario.map((p) => ({ label: p, onPress: () => filtros.setPropietario(p) })),
        ]}
      />
    </View>
  );
}

const st = StyleSheet.create({
  barra: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 10, paddingHorizontal: ui.inset, paddingTop: 6, height: 56 },
  titulo: { paddingHorizontal: 20, marginTop: 4 },
  chips: { gap: 8, paddingHorizontal: ui.inset, paddingTop: 14, paddingBottom: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999 },
  chipPunto: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontSize: 15, lineHeight: 20, fontWeight: '600', letterSpacing: -0.24 },
  contadores: { flexDirection: 'row', gap: 10, paddingHorizontal: ui.inset, marginTop: 14 },
  contador: { flex: 1, paddingVertical: 14, paddingHorizontal: 14 },

  cardWrap: { paddingHorizontal: ui.inset, marginTop: 14 },
  card: { width: '100%', aspectRatio: 370 / 236, borderRadius: 28, overflow: 'hidden' },
  cardSinFoto: { alignItems: 'center', justifyContent: 'center' },
  cardChip: { position: 'absolute', top: 12, left: 12 },
  cardChipDer: { position: 'absolute', top: 12, right: 12 },
  cardPie: { position: 'absolute', left: 18, right: 14, bottom: 14, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  cardNombreRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardNombre: { color: '#fff', fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.44, flexShrink: 1 },
  cardDato: { color: 'rgba(255,255,255,0.85)', fontSize: 13, lineHeight: 18, marginTop: 1 },
  cardIr: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' },

  grupoCabeza: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 32, paddingRight: 36 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: ui.inset },
  estadoRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  estadoIcono: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  estadoBang: { color: '#fff', fontSize: 10, fontWeight: '800', lineHeight: 12 },
  puntosRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  punto: { width: 14, height: 4, borderRadius: 2 },
  leyenda: { flexDirection: 'row', gap: 16 },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nota: { paddingHorizontal: 36, marginTop: 8 },
});

/**
 * Peón y jinete tienen su propia versión (modo de campo, components/campo).
 */
export default function CaballosScreenRol() {
  const { user } = useAuth();
  const { c } = useTheme();
  // Sin el usuario todavía no se sabe qué versión va: elegir una de más dejaría
  // configurada la barra de la otra (en el jinete aparecía la de la Agenda común).
  if (!user) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return esRolDeCampo(user.role) ? <CaballosCampo /> : <CaballosScreen />;
}
