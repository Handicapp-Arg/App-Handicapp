import { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { Activity, CalendarCheck, Camera, Check, ListChecks, type LucideIcon } from 'lucide-react-native';

import { Section, Row, HorseGlyph, ios } from '../ui';
import { AppImage } from '../AppImage';
import { Skeleton } from '../Skeleton';
import { EstadoRutina, textoFalta } from '../gestion/BarrasRutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { hora } from '../../lib/fechas';
import { TileMono, type ResumenRutinas } from './piezas';
import type { HoyBloqueSupervision, HoyFeedItem, HoyTurno } from '../../../packages/shared/src';

/**
 * Actividad de la caballeriza en el inicio: SOLO lo de hoy, en dos bloques
 * cortos. "Pendiente" (lo que falta hacer: avisos del día, turnos sin hacer y
 * caballos con la rutina sin terminar) y "Hecho" (lo realizado hoy). Cada uno
 * muestra hasta `MAX_FILAS` y el resto queda en "Ver todo". Lo de días
 * anteriores no aparece acá: está en Supervisión.
 *
 * Los datos de hoy vienen en `bloque.hoy` de `GET /dashboard/hoy` (campo nuevo,
 * dic-2026). Si el backend todavía no lo manda, se arma lo mismo con lo que ya
 * había (el feed filtrado por fecha y los turnos de la agenda). La rutina por
 * caballo sale siempre de las rutinas locales (`useResumenRutinas`), la misma
 * fuente que la tarjeta de arriba: los dos números no pueden contradecirse.
 */

/** Espejo de `SupervisionHoy` de `backend/src/dashboard/dashboard.service.ts`. */
export type HoyPendienteItem = {
  kind: 'rutina' | 'turno' | 'aviso';
  id: string;
  horse_id: string;
  horse_name: string;
  photo_url: string | null;
  title: string;
  tareas_faltan: string[];
  tareas_hechas: number;
  tareas_total: number;
  appointment_id: string | null;
  at: string | null;
  author_name: string | null;
};

export type HoyHechoItem = {
  kind: 'rutina' | 'foto' | 'entrenamiento' | 'turno';
  id: string;
  horse_id: string;
  horse_name: string;
  author_name: string | null;
  at: string;
  title: string;
  detail: string | null;
  photo_url: string | null;
  appointment_id: string | null;
};

export type SupervisionHoy = {
  dia: string;
  pendiente: HoyPendienteItem[];
  pendiente_total: number;
  hecho: HoyHechoItem[];
  hecho_total: number;
};

/** El bloque de supervisión con el campo nuevo, opcional (backend anterior). */
export type SupervisionConHoy = HoyBloqueSupervision & { hoy?: SupervisionHoy };

/** Filas por bloque en el inicio. */
const MAX_FILAS = 5;

function esHoy(iso: string): boolean {
  const d = new Date(iso);
  const h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

/** Rutinas sin terminar, desde las rutinas locales: primero a las que más les falta. */
function rutinasPendientes(resumen: ResumenRutinas): HoyPendienteItem[] {
  return resumen.porCaballo
    .flatMap(({ horse, rutina }): HoyPendienteItem[] => {
      if (!rutina) return [];
      const faltan = rutina.tareas.filter((t) => !t.hecha);
      if (faltan.length === 0) return [];
      return [{
        kind: 'rutina',
        id: `rutina-${horse.id}`,
        horse_id: horse.id,
        horse_name: horse.name,
        photo_url: horse.image_url ?? null,
        title: textoFalta(faltan.map((t) => t.label)),
        tareas_faltan: faltan.map((t) => t.key),
        tareas_hechas: rutina.hechas,
        tareas_total: rutina.total,
        appointment_id: null,
        at: null,
        author_name: null,
      }];
    })
    .sort((a, b) => b.tareas_faltan.length - a.tareas_faltan.length || a.horse_name.localeCompare(b.horse_name, 'es'));
}

function turnoPendiente(t: HoyTurno): HoyPendienteItem {
  return {
    kind: 'turno', id: `turno-${t.id}`, horse_id: t.horse_id, horse_name: t.horse_name, photo_url: t.photo_url,
    title: t.title?.trim() || 'Turno', tareas_faltan: [], tareas_hechas: 0, tareas_total: 0,
    appointment_id: t.id, at: t.scheduled_at, author_name: t.professional,
  };
}

/** Respaldo sin `bloque.hoy`: el feed de siempre, solo lo de hoy. */
function delFeed(feed: HoyFeedItem[], turnos: HoyTurno[]): { avisosTurnos: HoyPendienteItem[]; hecho: HoyHechoItem[] } {
  const deHoy = feed.filter((f) => esHoy(f.at));
  const avisos: HoyPendienteItem[] = deHoy.filter((f) => f.is_alert || f.kind === 'aviso').map((f, i) => ({
    kind: 'aviso', id: `aviso-${f.horse_id}-${f.at}-${i}`, horse_id: f.horse_id, horse_name: f.horse_name, photo_url: null,
    title: f.title, tareas_faltan: [], tareas_hechas: 0, tareas_total: 0, appointment_id: null, at: f.at, author_name: f.author_name,
  }));
  const hecho: HoyHechoItem[] = [];
  deHoy.forEach((f, i) => {
    if (f.is_alert || f.kind === 'aviso') return;
    hecho.push({
      kind: f.kind, id: `${f.kind}-${f.horse_id}-${f.at}-${i}`, horse_id: f.horse_id, horse_name: f.horse_name,
      author_name: f.author_name, at: f.at, title: f.title, detail: f.detail, photo_url: f.photo_url, appointment_id: null,
    });
  });
  for (const t of turnos) {
    if (!t.completed) continue;
    hecho.push({
      kind: 'turno', id: `turno-${t.id}`, horse_id: t.horse_id, horse_name: t.horse_name, author_name: t.professional,
      at: t.scheduled_at, title: t.title?.trim() || 'Turno', detail: null, photo_url: null, appointment_id: t.id,
    });
  }
  hecho.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return { avisosTurnos: [...avisos, ...turnos.filter((t) => !t.completed).map(turnoPendiente)], hecho };
}

const ICONO_HECHO: Record<HoyHechoItem['kind'], LucideIcon> = {
  rutina: ListChecks,
  foto: Camera,
  entrenamiento: Activity,
  turno: CalendarCheck,
};

/** Título de bloque: "Pendiente  12" y, si hay más filas que las visibles, "Ver todo". */
function TituloBloque({ titulo, cifra, onVerTodo }: { titulo: string; cifra?: number; onVerTodo?: () => void }) {
  const { c } = useTheme();
  return (
    <View style={st.titulo}>
      <View style={st.tituloIzq}>
        <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">{titulo}</Text>
        {cifra ? <Text style={[ios.title3, st.cifra, { color: c.textFaint }]}>{cifra}</Text> : null}
      </View>
      {onVerTodo ? (
        <Pressable onPress={() => { haptic.selection(); onVerTodo(); }} hitSlop={10} accessibilityRole="button">
          <Text style={[ios.body, { color: c.brand }]}>Ver todo</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function FotoCaballo({ uri }: { uri: string | null }) {
  const { c } = useTheme();
  return uri
    ? <AppImage source={{ uri }} style={[st.foto, { backgroundColor: c.surfaceAlt }]} contentFit="cover" />
    : <View style={[st.foto, st.fotoVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={20} color={c.textFaint} /></View>;
}

/** Fila de carga con la misma silueta que una fila real (foto + dos renglones). */
function FilaCargando() {
  return (
    <View style={st.cargando}>
      <Skeleton width={40} height={40} borderRadius={20} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="45%" height={14} borderRadius={6} />
        <Skeleton width="70%" height={12} borderRadius={6} />
      </View>
    </View>
  );
}

export function BloquesHoy({ sup, resumen, turnos, verTodo }: {
  sup: SupervisionConHoy;
  /** Rutinas de hoy de los caballos (misma fuente que la tarjeta de rutina). */
  resumen: ResumenRutinas;
  /** Turnos de hoy (`agenda_hoy`), respaldo si el backend no manda `bloque.hoy`. */
  turnos: HoyTurno[];
  /** A dónde lleva "Ver todo" (Supervisión). Sin permiso, no se ofrece. */
  verTodo?: () => void;
}) {
  const router = useRouter();
  const { c } = useTheme();

  const { pendiente, hecho, hechoTotal } = useMemo(() => {
    const rutinas = rutinasPendientes(resumen);
    if (sup.hoy) {
      const otros = sup.hoy.pendiente.filter((p) => p.kind !== 'rutina');
      return { pendiente: [...otros, ...rutinas], hecho: sup.hoy.hecho, hechoTotal: sup.hoy.hecho_total };
    }
    const local = delFeed(sup.feed, turnos);
    return { pendiente: [...local.avisosTurnos, ...rutinas], hecho: local.hecho, hechoTotal: local.hecho.length };
  }, [sup, resumen, turnos]);

  const cargandoRutinas = resumen.cargando;
  const abrirPendiente = (p: HoyPendienteItem) => {
    if (p.kind === 'turno' && p.appointment_id) nav.push(router, Routes.agendaEditar(p.appointment_id));
    else if (p.kind === 'rutina') nav.push(router, `${Routes.caballo(p.horse_id)}/rutina`);
    else nav.push(router, Routes.caballo(p.horse_id));
  };
  const abrirHecho = (h: HoyHechoItem) => {
    if (h.kind === 'turno' && h.appointment_id) nav.push(router, Routes.agendaEditar(h.appointment_id));
    else if (h.kind === 'rutina') nav.push(router, `${Routes.caballo(h.horse_id)}/rutina`);
    else nav.push(router, Routes.caballo(h.horse_id));
  };

  const filasPendiente = pendiente.slice(0, MAX_FILAS).map((p) => {
    const cuando = p.at ? hora(p.at) : '';
    return (
      <Row
        key={p.id}
        title={p.horse_name}
        titleStyle={st.nombre}
        subtitle={p.title}
        subtitleStyle={[ios.footnote, p.kind === 'aviso' ? { color: c.danger } : null]}
        minHeight={62}
        left={<FotoCaballo uri={p.photo_url} />}
        right={p.kind === 'rutina'
          ? <EstadoRutina faltan={p.tareas_faltan.length} style={st.derecha} />
          : cuando ? <Text style={[ios.subhead, st.hora, { color: p.kind === 'turno' ? c.text : c.textMuted }]}>{cuando}</Text> : undefined}
        onPress={() => abrirPendiente(p)}
        accessibilityLabel={`${p.horse_name}. ${p.title}${cuando ? `, ${cuando}` : ''}`}
      />
    );
  });
  // Mientras cargan las rutinas, las filas que faltan se reservan con su silueta.
  const reservadas = cargandoRutinas ? Math.max(0, Math.min(3, MAX_FILAS - filasPendiente.length)) : 0;

  return (
    <View>
      <TituloBloque
        titulo="Pendiente"
        cifra={cargandoRutinas ? undefined : pendiente.length}
        onVerTodo={verTodo && pendiente.length > MAX_FILAS ? verTodo : undefined}
      />
      <Section separatorIndent={68} style={st.seccion}>
        {filasPendiente}
        {Array.from({ length: reservadas }, (_, i) => <FilaCargando key={`cargando-${i}`} />)}
        {filasPendiente.length === 0 && reservadas === 0 ? (
          <Row
            title="Nada pendiente"
            titleStyle={st.nombre}
            minHeight={62}
            left={<TileMono size={40} radius={20}><Check size={20} color={c.text} strokeWidth={2.6} /></TileMono>}
          />
        ) : null}
      </Section>

      <TituloBloque
        titulo="Hecho"
        cifra={hechoTotal}
        onVerTodo={verTodo && hechoTotal > MAX_FILAS ? verTodo : undefined}
      />
      <Section separatorIndent={68} style={st.seccion}>
        {hecho.slice(0, MAX_FILAS).map((h) => {
          const Icono = ICONO_HECHO[h.kind] ?? ListChecks;
          const bajada = [h.horse_name, h.author_name].filter(Boolean).join(' · ');
          const cuando = hora(h.at);
          return (
            <Row
              key={h.id}
              title={h.title}
              subtitle={bajada || undefined}
              subtitleStyle={ios.footnote}
              minHeight={62}
              left={<TileMono size={40} radius={20}><Icono size={20} color={c.text} strokeWidth={2.2} /></TileMono>}
              right={<Text style={[ios.subhead, st.hora, { color: c.textMuted }]}>{cuando}</Text>}
              onPress={() => abrirHecho(h)}
              accessibilityLabel={`${h.title}. ${bajada}. ${cuando}`}
            />
          );
        })}
        {hecho.length === 0 ? (
          <Row title="Todavía nada" titleStyle={{ color: c.textMuted }} minHeight={62} />
        ) : null}
      </Section>
    </View>
  );
}

const st = StyleSheet.create({
  titulo: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between',
    paddingHorizontal: 20, marginTop: 30, marginBottom: 12,
  },
  tituloIzq: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  cifra: { fontVariant: ['tabular-nums'] },
  seccion: { marginTop: 0 },
  nombre: { fontWeight: '600' },
  foto: { width: 40, height: 40, borderRadius: 20 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  derecha: { marginLeft: 8 },
  hora: { marginLeft: 8, fontWeight: '600', fontVariant: ['tabular-nums'] },
  cargando: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 62 },
});
