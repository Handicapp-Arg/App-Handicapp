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
import { Anillos } from '../components/gestion/Anillos';
import { Section, SectionTitle, Row, Card, Separator, HorseGlyph, ios, ui } from '../components/ui';
import { useEncargadoDashboard, useHoy, type EncargadoDashboard } from '../hooks/use-dashboard';
import { useRoutineSupervision } from '../hooks/use-routines';
import { CATEGORIAS, type CategoriaTarea } from '../hooks/use-rutina';
import { useAuth } from '../lib/auth';
import { etiquetaRol, type Avance as AvanceApi } from '../../packages/shared/src/rutina';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { usePieConBarra } from '../lib/barra';
import { Routes, nav } from '../lib/routes';
import { diaLargo } from '../lib/fechas';
import { SoloParaRol } from '../components/SoloParaRol';

/** Color de cada categoría de la rutina (anillo de afuera hacia adentro). */
function colorCategoria(c: ThemeColors, k: CategoriaTarea) {
  return k === 'comida' ? c.sys.orange : k === 'cuidados' ? c.sys.blue : c.sys.green;
}
/** Color de TEXTO legible de cada categoría (sobre blanco). */
function textoCategoria(c: ThemeColors, k: CategoriaTarea) {
  return k === 'comida' ? c.warning : k === 'cuidados' ? c.info : c.success;
}

type Avance = Record<CategoriaTarea, { hecho: number; total: number }>;

/** Avance del backend (`GET /routines/supervision`) → anillos. */
function avanceDe(por: Partial<Record<CategoriaTarea, AvanceApi>> | undefined): Avance {
  const v = (k: CategoriaTarea) => ({ hecho: por?.[k]?.hechas ?? 0, total: por?.[k]?.total ?? 0 });
  return { comida: v('comida'), cuidados: v('cuidados'), trabajo: v('trabajo') };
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
  const valores = CATEGORIAS.map((k) => ({ ...total[k.key], color: colorCategoria(c, k.key) }));
  const lista = sup.data?.caballos ?? [];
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
          <Skeleton height={250} borderRadius={ui.groupRadius} />
          <Skeleton height={180} borderRadius={ui.groupRadius} />
        </View>
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <>
          {/* Resumen del día: anillos por categoría + contadores */}
          <Text style={[ios.subhead, s.dia, { color: c.text }]} accessibilityRole="header">{diaTitulo}</Text>
          <Card style={s.resumen}>
            <View style={s.resumenTop}>
              <Anillos valores={valores} size={150} />
              <View style={s.leyenda}>
                {CATEGORIAS.map((k) => (
                  <View key={k.key} accessible accessibilityLabel={`${k.label}: ${total[k.key].hecho} de ${total[k.key].total}`}>
                    <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>{k.label}</Text>
                    <Text style={[ios.title2, { color: textoCategoria(c, k.key), fontVariant: ['tabular-nums'] }]}>
                      {total[k.key].hecho}/{total[k.key].total}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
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
                  const av = avanceDe(h.por_categoria);
                  const faltan = r.total - r.hechas;
                  const atrasado = r.hechas < r.total / 3;
                  const ultima = horaDe(h.ultima);
                  const sub = faltan === 0
                    ? 'Rutina completa'
                    : `${r.hechas} de ${r.total} · Faltan ${faltan}${ultima ? ` · última ${ultima}` : ''}`;
                  return (
                    <View key={h.horse_id}>
                      {i > 0 ? <Separator indent={16 + 44 + 12} /> : null}
                      <Row
                        title={h.horse_name}
                        subtitle={sub}
                        subtitleStyle={atrasado ? { color: c.warning } : faltan === 0 ? { color: c.success } : undefined}
                        left={h.photo_url
                          ? <AppImage source={{ uri: h.photo_url }} style={[s.foto, { backgroundColor: c.surfaceAlt }]} />
                          : <View style={[s.foto, s.fotoVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={22} color={c.textMuted} /></View>}
                        right={<Anillos valores={CATEGORIAS.map((k) => ({ ...av[k.key], color: colorCategoria(c, k.key) }))} size={40} grosor={5} separacion={1} />}
                        chevron
                        onPress={() => goRutina(h.horse_id)}
                        accessibilityLabel={`${h.horse_name}, ${sub}`}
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
  dia: { fontWeight: '600', paddingHorizontal: 36, marginTop: 8, marginBottom: 8 },
  resumen: { marginHorizontal: ui.inset, paddingBottom: 8 },
  resumenTop: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingBottom: 16 },
  leyenda: { flex: 1, gap: 8 },
  stats: { flexDirection: 'row', alignItems: 'center', paddingTop: 12 },
  stat: { flex: 1, alignItems: 'center' },
  statDiv: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  grupo: { marginHorizontal: ui.inset, borderRadius: ui.groupRadius, overflow: 'hidden' },
  foto: { width: 44, height: 44, borderRadius: 22 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  filaPad: { paddingHorizontal: 16 },
});
