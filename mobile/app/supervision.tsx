import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenHeader } from '../components/ScreenHeader';
import { ErrorState } from '../components/ErrorState';
import { AppImage } from '../components/AppImage';
import { Avatar } from '../components/Avatar';
import { FilaSupervision, FILA_SUPERVISION_SANGRIA } from '../components/FilaSupervision';
import { Anillos } from '../components/gestion/Anillos';
import { Section, SectionTitle, Row, Card, Separator, HorseGlyph, ios, ui } from '../components/ui';
import { useEncargadoDashboard } from '../hooks/use-dashboard';
import { useHorses } from '../hooks/use-horses';
import { useRutinasDelDia, CATEGORIAS, type CategoriaTarea, type RutinaDelDia } from '../hooks/use-rutina';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { usePieConBarra } from '../lib/barra';
import { Routes, nav } from '../lib/routes';
import { diaLargo } from '../lib/fechas';

/** Color de cada categoría de la rutina (anillo de afuera hacia adentro). */
function colorCategoria(c: ThemeColors, k: CategoriaTarea) {
  return k === 'comida' ? c.sys.orange : k === 'cuidados' ? c.sys.blue : c.sys.green;
}
/** Color de TEXTO legible de cada categoría (sobre blanco). */
function textoCategoria(c: ThemeColors, k: CategoriaTarea) {
  return k === 'comida' ? c.warning : k === 'cuidados' ? c.info : c.success;
}

type Avance = Record<CategoriaTarea, { hecho: number; total: number }>;

function avanceDe(rutinas: (RutinaDelDia | undefined)[]): Avance {
  const a: Avance = { comida: { hecho: 0, total: 0 }, cuidados: { hecho: 0, total: 0 }, trabajo: { hecho: 0, total: 0 } };
  for (const r of rutinas) {
    for (const t of r?.tareas ?? []) {
      a[t.categoria].total += 1;
      if (t.hecha) a[t.categoria].hecho += 1;
    }
  }
  return a;
}

export default function SupervisionScreen() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  const { data, isLoading, isError, refetch } = useEncargadoDashboard();
  const horses = useHorses();
  const lista = useMemo(() => horses.data ?? [], [horses.data]);
  const rutinas = useRutinasDelDia(lista.map((h) => h.id));
  const rutinasData = rutinas.map((q) => q.data);
  const rutinasKey = rutinas.map((q) => q.dataUpdatedAt).join(',');

  const alerts = useMemo(() => (data?.feed ?? []).filter((f) => f.is_alert), [data]);
  const rest = useMemo(() => (data?.feed ?? []).filter((f) => !f.is_alert), [data]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const total = useMemo(() => avanceDe(rutinasData), [rutinasKey]);
  const valores = CATEGORIAS.map((k) => ({ ...total[k.key], color: colorCategoria(c, k.key) }));

  /**
   * Por persona: quién tildó cada tarea hecha hoy.
   * TODO(rutina-v2): hoy `autor` es quien cargó la rutina del día (un autor por
   * caballo). Con tildes por tarea, este agrupado queda exacto sin tocar la UI.
   */
  const personas = useMemo(() => {
    const m = new Map<string, { nombre: string; tareas: number; caballos: Set<string>; hora?: string }>();
    lista.forEach((h, i) => {
      for (const t of rutinasData[i]?.tareas ?? []) {
        if (!t.hecha || !t.autor) continue;
        const p = m.get(t.autor) ?? { nombre: t.autor, tareas: 0, caballos: new Set<string>() };
        p.tareas += 1;
        p.caballos.add(h.name);
        if (t.hora && (!p.hora || t.hora > p.hora)) p.hora = t.hora;
        m.set(t.autor, p);
      }
    });
    return [...m.values()].sort((a, b) => b.tareas - a.tareas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lista, rutinasKey]);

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
        <View style={s.center}><ActivityIndicator size="large" color={c.brand} /></View>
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
                  const r = rutinasData[i];
                  const av = avanceDe([r]);
                  const faltan = r ? r.total - r.hechas : 0;
                  const atrasado = !!r && r.hechas < r.total / 3;
                  const sub = !r
                    ? 'Cargando…'
                    : faltan === 0 ? 'Rutina completa' : `${r.hechas} de ${r.total} · Faltan ${faltan}`;
                  return (
                    <View key={h.id}>
                      {i > 0 ? <Separator indent={16 + 44 + 12} /> : null}
                      <Row
                        title={h.name}
                        subtitle={sub}
                        subtitleStyle={atrasado ? { color: c.warning } : faltan === 0 && r ? { color: c.success } : undefined}
                        left={h.image_url
                          ? <AppImage source={{ uri: h.image_url }} style={[s.foto, { backgroundColor: c.surfaceAlt }]} />
                          : <View style={[s.foto, s.fotoVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={22} color={c.textMuted} /></View>}
                        right={<Anillos valores={CATEGORIAS.map((k) => ({ ...av[k.key], color: colorCategoria(c, k.key) }))} size={40} grosor={5} separacion={1} />}
                        chevron
                        onPress={() => goRutina(h.id)}
                        accessibilityLabel={`${h.name}, ${sub}`}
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
            <Section style={{ marginTop: 0 }}>
              <Row title="Nadie tildó tareas hoy" titleStyle={{ color: c.textMuted }} />
            </Section>
          ) : (
            <Section style={{ marginTop: 0 }} separatorIndent={64}>
              {personas.map((p) => {
                const caballos = [...p.caballos];
                return (
                  <Row
                    key={p.nombre}
                    title={p.nombre}
                    subtitle={caballos.length > 2 ? `${caballos.slice(0, 2).join(', ')} y ${caballos.length - 2} más` : caballos.join(' y ')}
                    left={<Avatar name={p.nombre} size={36} />}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[ios.headline, { color: c.text }]}>{p.tareas === 1 ? '1 tarea' : `${p.tareas} tareas`}</Text>
                        {p.hora ? <Text style={[ios.footnote, { color: c.textMuted }]}>Hoy {p.hora}</Text> : null}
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
            <Section style={{ marginTop: 0 }}>
              <Row
                title="Sin actividad todavía"
                subtitle="Cuando el equipo registre rutinas, fotos o entrenamientos, lo vas a ver acá."
                titleStyle={{ color: c.textMuted }}
              />
            </Section>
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
  center: { paddingVertical: 64, alignItems: 'center' },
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
