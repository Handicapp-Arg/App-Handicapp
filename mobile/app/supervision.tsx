import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Activity, Users } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { ScreenHeader } from '../components/ScreenHeader';
import { ErrorState } from '../components/ErrorState';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { AppImage } from '../components/AppImage';
import { Avatar } from '../components/Avatar';
import { FilaSupervision, FILA_SUPERVISION_SANGRIA } from '../components/FilaSupervision';
import { BarrasRutina, EstadoRutina, textoFalta } from '../components/gestion/BarrasRutina';
import { Section, SectionTitle, Row, Card, Separator, HorseGlyph, ios, ui } from '../components/ui';
import { useEncargadoDashboard, useHoy, type EncargadoDashboard } from '../hooks/use-dashboard';
import { useRoutineSupervision } from '../hooks/use-routines';
import { CATEGORIAS, useRutinasDelDia, type CategoriaTarea } from '../hooks/use-rutina';
import { useAuth } from '../lib/auth';
import { etiquetaRol, type Avance as AvanceApi } from '../../packages/shared/src/rutina';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { usePieConBarra } from '../lib/barra';
import { Routes, nav } from '../lib/routes';
import { diaLargo } from '../lib/fechas';
import { SoloParaRol } from '../components/SoloParaRol';

type Avance = Record<CategoriaTarea, { hecho: number; total: number }>;

/** Avance del backend (`GET /routines/supervision`) por categoría. */
function avanceDe(por: Partial<Record<CategoriaTarea, AvanceApi>> | undefined): Avance {
  const v = (k: CategoriaTarea) => ({ hecho: por?.[k]?.hechas ?? 0, total: por?.[k]?.total ?? 0 });
  return { comida: v('comida'), cuidados: v('cuidados'), trabajo: v('trabajo') };
}

/**
 * Respaldo de "qué le falta" mientras no llegó la rutina tarea por tarea:
 * por categoría ("Falta: comida (2), cuidados (1)").
 */
function faltaPorCategoria(av: Avance): string {
  const partes = CATEGORIAS
    .map((k) => ({ label: k.label, n: av[k.key].total - av[k.key].hecho }))
    .filter((x) => x.n > 0)
    .map((x) => `${x.label} (${x.n})`);
  return textoFalta(partes, partes.length);
}

function horaDe(iso: string | null | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  return isNaN(d.getTime()) ? undefined : `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function SupervisionScreen() {
  return <SoloParaRol seccion="supervision"><SupervisionPantalla /></SoloParaRol>;
}

function SupervisionPantalla() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  // El establecimiento no tiene panel de encargado en `/dashboard`: su
  // supervisión es el bloque de Hoy, igual que en la web.
  const { user } = useAuth();
  const esEst = user?.role === 'establecimiento';
  const dash = useEncargadoDashboard(!esEst);
  const hoy = useHoy(esEst);
  const bloque = hoy.data?.bloque;
  const data: EncargadoDashboard | undefined = esEst
    ? (bloque?.tipo === 'supervision' ? bloque : undefined)
    : dash.data;
  const { isLoading, isError, refetch } = esEst ? hoy : dash;
  // Avance de la rutina por categoría, caballo y persona (rutina v2: autor y hora por tarea).
  const sup = useRoutineSupervision();

  const alerts = useMemo(() => (data?.feed ?? []).filter((f) => f.is_alert), [data]);
  const rest = useMemo(() => (data?.feed ?? []).filter((f) => !f.is_alert), [data]);

  const total = useMemo(
    () => avanceDe(Object.fromEntries((sup.data?.categorias ?? []).map((k) => [k.key, k]))),
    [sup.data],
  );
  const barras = CATEGORIAS
    .map((k) => ({ key: k.key, label: k.label, hechas: total[k.key].hecho, total: total[k.key].total }))
    .filter((v) => !sup.data || v.total > 0);
  // Primero a los que más les falta; los completos, al final.
  const lista = useMemo(
    () => [...(sup.data?.caballos ?? [])].sort(
      (a, b) => (b.avance.total - b.avance.hechas) - (a.avance.total - a.avance.hechas),
    ),
    [sup.data],
  );
  // La rutina tarea por tarea de cada caballo (misma caché que Hoy y la ficha):
  // de ahí sale QUÉ le falta, en palabras.
  const ids = useMemo(() => lista.map((h) => h.horse_id), [lista]);
  const rutinas = useRutinasDelDia(ids);
  const personas = sup.data?.personas ?? [];

  const goHorse = (id: string) => { haptic.light(); nav.push(router, Routes.caballo(id)); };
  const goRutina = (id: string) => nav.push(router, `${Routes.caballo(id)}/rutina`);

  const dia = diaLargo(new Date().toISOString());
  const diaTitulo = dia.charAt(0).toUpperCase() + dia.slice(1);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Supervisión" backTo={Routes.mas} />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 12, gap: 16 }}>
          <Skeleton height={290} borderRadius={ui.groupRadius} />
          <Skeleton height={198} borderRadius={ui.groupRadius} />
        </View>
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <>
          {/* Resumen del día: "hechas de total" y una barra rotulada por categoría */}
          <Text style={[ios.footnote, s.dia, { color: c.textMuted }]}>{diaTitulo}</Text>
          <Card style={s.resumen}>
            <View
              style={s.resumenTop}
              accessible
              accessibilityRole="header"
              accessibilityLabel={sup.data ? `Rutina de hoy: ${sup.data.total.hechas} de ${sup.data.total.total} tareas hechas` : 'Rutina de hoy'}
            >
              <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Rutina de hoy</Text>
              <Text style={[ios.bigNumber, { color: c.text }]} numberOfLines={1}>
                {sup.data ? sup.data.total.hechas : '—'}
                {sup.data ? <Text style={[ios.title3, { color: c.textFaint }]}> de {sup.data.total.total}</Text> : null}
              </Text>
            </View>
            <BarrasRutina valores={barras} cargando={!sup.data} style={s.barras} />
            <Separator indent={0} />
            <View style={s.stats}>
              <Stat value={data?.horses_total ?? 0} label="Caballos" c={c} />
              <View style={[s.statDiv, { backgroundColor: c.border }]} />
              <Stat value={data?.activity_today ?? 0} label="Actividad hoy" c={c} />
              <View style={[s.statDiv, { backgroundColor: c.border }]} />
              <Stat value={data?.alerts_count ?? 0} label="Alertas" c={c} alert />
            </View>
          </Card>

          {alerts.length > 0 ? (
            <Section header="Alertas" separatorIndent={16 + FILA_SUPERVISION_SANGRIA}>
              {alerts.map((item, i) => (
                <View key={`${item.horse_id}-${item.at}-${i}`} style={s.filaPad}>
                  <FilaSupervision item={item} onPress={() => goHorse(item.horse_id)} />
                </View>
              ))}
            </Section>
          ) : null}

          {/* Por caballo */}
          {lista.length > 0 ? (
            <>
              <SectionTitle title="Por caballo" action="Caballos" onAction={() => nav.push(router, Routes.tabsCaballos)} />
              <View style={[s.grupo, { backgroundColor: c.surface }]}>
                {lista.map((h, i) => {
                  const r = h.avance;
                  const faltan = r.total - r.hechas;
                  // Qué le falta, en palabras: tarea por tarea si ya llegó su
                  // rutina; si no, por categoría (lo que manda la supervisión).
                  const tareas = rutinas[i]?.data?.tareas;
                  const pendientes = tareas?.filter((t) => !t.hecha).map((t) => t.label);
                  const ultima = horaDe(h.ultima);
                  const sub = faltan === 0
                    ? (ultima ? `Terminó ${ultima}` : undefined)
                    : pendientes && pendientes.length === faltan
                      ? textoFalta(pendientes)
                      : faltaPorCategoria(avanceDe(h.por_categoria));
                  return (
                    <View key={h.horse_id}>
                      {i > 0 ? <Separator indent={16 + 44 + 12} /> : null}
                      <Row
                        title={h.horse_name}
                        titleStyle={{ fontWeight: '600' }}
                        subtitle={sub}
                        subtitleStyle={ios.footnote}
                        minHeight={66}
                        left={h.photo_url
                          ? <AppImage source={{ uri: h.photo_url }} style={[s.foto, { backgroundColor: c.surfaceAlt }]} />
                          : <View style={[s.foto, s.fotoVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={22} color={c.textMuted} /></View>}
                        right={<EstadoRutina faltan={faltan} style={{ marginLeft: 8 }} />}
                        chevron
                        onPress={() => goRutina(h.horse_id)}
                        accessibilityLabel={`${h.horse_name}. ${faltan === 0 ? 'Completo' : `Falta ${faltan}. ${sub ?? ''}`}`}
                      />
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}

          {/* Por persona */}
          <SectionTitle title="Por persona" />
          {personas.length === 0 ? (
            <Card style={s.vacio}>
              <EmptyState compact icon={Users} title="Nadie tildó tareas hoy" message="Cuando el equipo marque la rutina, ves quién hizo qué." />
            </Card>
          ) : (
            <Section style={{ marginTop: 0 }} separatorIndent={64}>
              {personas.map((p) => {
                const nombre = p.name ?? 'Sin nombre';
                const hora = horaDe(p.ultima);
                return (
                  <Row
                    key={p.user_id}
                    title={nombre}
                    subtitle={[etiquetaRol(p.role), p.caballos === 1 ? '1 caballo' : `${p.caballos} caballos`].filter(Boolean).join(' · ')}
                    left={<Avatar name={nombre} size={36} />}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[ios.headline, { color: c.text }]}>{p.tildes === 1 ? '1 tarea' : `${p.tildes} tareas`}</Text>
                        {hora ? <Text style={[ios.footnote, { color: c.textMuted }]}>Hoy {hora}</Text> : null}
                      </View>
                    }
                  />
                );
              })}
            </Section>
          )}

          {/* Actividad */}
          <SectionTitle title="Actividad" />
          {rest.length === 0 ? (
            <Card style={s.vacio}>
              <EmptyState compact icon={Activity} title="Sin actividad todavía" message="Rutinas, fotos y entrenamientos del equipo aparecen acá." />
            </Card>
          ) : (
            <Section style={{ marginTop: 0 }} separatorIndent={16 + FILA_SUPERVISION_SANGRIA}>
              {rest.map((item, i) => (
                <View key={`${item.horse_id}-${item.at}-${i}`} style={s.filaPad}>
                  <FilaSupervision item={item} onPress={() => goHorse(item.horse_id)} />
                </View>
              ))}
            </Section>
          )}
        </>
      )}
    </ScrollView>
  );
}

function Stat({ value, label, c, alert }: { value: number; label: string; c: ThemeColors; alert?: boolean }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <Text style={[ios.title2, { color: alert && value > 0 ? c.danger : c.text, fontVariant: ['tabular-nums'] }]}>{value}</Text>
      <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  vacio: { marginHorizontal: ui.inset },
  dia: { fontWeight: '600', paddingHorizontal: 20, marginTop: 8, marginBottom: 8 },
  resumen: { marginHorizontal: ui.inset, padding: 20, paddingBottom: 12 },
  resumenTop: { gap: 2, paddingBottom: 16 },
  barras: { paddingBottom: 18 },
  stats: { flexDirection: 'row', alignItems: 'center', paddingTop: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statDiv: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  grupo: { marginHorizontal: ui.inset, borderRadius: ui.groupRadius, overflow: 'hidden' },
  foto: { width: 44, height: 44, borderRadius: 22 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  filaPad: { paddingHorizontal: 16 },
});
