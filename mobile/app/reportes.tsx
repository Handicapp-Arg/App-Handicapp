import { useMemo } from 'react';
import { ScrollView, View, Text, StyleSheet, RefreshControl } from 'react-native';
import type { AxiosError } from 'axios';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useRouter } from 'expo-router';
import { BarChart3, CalendarDays, DollarSign, Stethoscope } from 'lucide-react-native';
import { ScreenHeader } from '../components/ScreenHeader';
import { useTheme, type ThemeColors } from '../lib/theme';
import { usePieConBarra } from '../lib/barra';
import { Routes } from '../lib/routes';
import { VENDE_PLANES } from '../lib/tienda';
import { useReportSummary, type ReportSummary } from '../hooks/use-reports';
import { useDashboard } from '../hooks/use-dashboard';
import { useHorses } from '../hooks/use-horses';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/ErrorState';
import { Avatar } from '../components/Avatar';
import { formatMoney } from '../lib/currency';
import { fechaHumana, hora, vence } from '../lib/fechas';
import { Section, Row, Card, IconTile, SectionTitle, ProgressBar, Button, ios, ui } from '../components/ui';
import { SoloParaRol } from '../components/SoloParaRol';

const CATEGORY_LABELS: Record<string, string> = {
  alimentacion: 'Alimentación',
  veterinario: 'Veterinario',
  herradero: 'Herradero',
  entrenamiento: 'Entrenamiento',
  mantenimiento: 'Mantenimiento',
  transporte: 'Transporte',
  otros: 'Otros',
};

/** Color de cada categoría de gasto (colores del sistema). */
const colorCategoria = (cat: string, c: ThemeColors) => ({
  alimentacion: c.sys.blue,
  herradero: c.sys.orange,
  veterinario: c.sys.pink,
  entrenamiento: c.sys.green,
  mantenimiento: c.sys.indigo,
  transporte: c.sys.purple,
}[cat] ?? c.sys.gray);

const APPOINTMENT_LABELS: Record<string, string> = {
  veterinario: 'Veterinario',
  herrador: 'Herrador',
  competencia: 'Competencia',
  desparasitacion: 'Desparasitación',
  vacuna: 'Vacuna',
  entrenamiento: 'Entrenamiento',
  otro: 'Otro',
};

const fmtMonth = (ym: string) => {
  const [y, m] = ym.split('-');
  return format(new Date(Number(y), Number(m) - 1, 1), 'MMM', { locale: es });
};

/** "$300 mil" para el eje del gráfico. */
const fmtEje = (n: number) => (n >= 1000 ? `${formatMoney(Math.round(n / 1000))} mil` : formatMoney(n));

/** Gastos del año + barras mes a mes. */
function Gastos({ data, c }: { data: ReportSummary; c: ThemeColors }) {
  const chrono = [...data.expenses.monthly].reverse();
  const max = Math.max(1, ...chrono.map((m) => m.total));
  const mesActual = format(new Date(), 'MMMM', { locale: es });
  const caballos = data.horses.total === 1 ? 'En tu caballo' : `En tus ${data.horses.total} caballos`;
  const ALTO = 120;

  return (
    <Card style={st.cardInset}>
      <View style={st.cardHead}>
        <View style={st.rotulo}>
          <DollarSign size={17} color={c.sys.blue} strokeWidth={2.6} />
          <Text style={[ios.subhead, { color: c.sys.blue, fontWeight: '600' }]}>Gastos</Text>
        </View>
        <Text style={[ios.subhead, { color: c.textMuted }]}>{new Date().getFullYear()}</Text>
      </View>
      <Text style={[ios.bigNumber, { color: c.text, marginTop: 6 }]}>{formatMoney(data.expenses.year_total)}</Text>
      <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
        {caballos} · {formatMoney(data.expenses.month_total)} en {mesActual}
      </Text>

      {chrono.length > 0 ? (
        <View style={st.grafico}>
          <View style={{ flex: 1 }}>
            <View style={[st.barras, { height: ALTO }]}>
              {[0, 0.5, 1].map((k) => (
                <View key={k} style={[st.guia, { bottom: ALTO * k, backgroundColor: c.border }]} />
              ))}
              {chrono.map((m) => {
                const alto = Math.max(4, Math.round((m.total / max) * ALTO));
                return (
                  <View key={m.month} style={st.col}>
                    <View style={[st.barra, { height: alto, backgroundColor: m.total > 0 ? c.sys.blue : c.surfaceAlt }]} />
                  </View>
                );
              })}
            </View>
            <View style={st.etiquetas}>
              {chrono.map((m, i) => {
                const actual = i === chrono.length - 1;
                return (
                  <Text key={m.month} style={[ios.footnote, st.etiqueta, { color: actual ? c.text : c.textMuted, fontWeight: actual ? '700' : '400' }]}>
                    {fmtMonth(m.month)}
                  </Text>
                );
              })}
            </View>
          </View>
          <View style={[st.eje, { height: ALTO }]}>
            <Text style={[ios.caption, { color: c.textMuted }]}>{fmtEje(max)}</Text>
            <Text style={[ios.caption, { color: c.textMuted }]}>{fmtEje(max / 2)}</Text>
            <Text style={[ios.caption, { color: c.textMuted }]}>$0</Text>
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/** Sanidad en tres números (al día, por vencer, vencidas) + barra proporcional. */
function Sanidad({ health, c }: { health: ReportSummary['health']; c: ThemeColors }) {
  const alDia = Math.max(0, health.total - health.rojo - health.amarillo);
  const cajas = [
    { valor: alDia, label: 'Al día', tinta: c.success, barra: c.sys.green },
    { valor: health.amarillo, label: 'Por vencer', tinta: c.text, barra: c.sys.orange },
    { valor: health.rojo, label: 'Vencidas', tinta: c.danger, barra: c.sys.red },
  ];
  return (
    <Card style={[st.cardInset, { marginTop: 16 }]}>
      <View style={st.rotulo}>
        <Stethoscope size={18} color={c.sys.pink} strokeWidth={2.4} />
        <Text style={[ios.subhead, { color: c.sys.pink, fontWeight: '600' }]}>Sanidad</Text>
      </View>
      <View style={st.numeros}>
        {cajas.map((k) => (
          <View key={k.label} style={{ flex: 1 }}>
            <Text style={[ios.bigNumber, { color: k.valor > 0 ? k.tinta : c.text }]}>{k.valor}</Text>
            <Text style={[ios.footnote, { color: c.textMuted }]}>{k.label}</Text>
          </View>
        ))}
      </View>
      {health.total > 0 ? (
        <View style={st.apilada}>
          {cajas.filter((k) => k.valor > 0).map((k) => (
            <View key={k.label} style={{ flex: k.valor, height: 6, borderRadius: 3, backgroundColor: k.barra }} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** Cuánto sale cada caballo (de /dashboard `spend_by_horse`, ya cacheado). */
function PorCaballo({ c }: { c: ThemeColors }) {
  const { data: dashboard } = useDashboard();
  const { data: horses } = useHorses();
  const filas = dashboard?.spend_by_horse ?? [];
  if (filas.length === 0) return null;
  const max = Math.max(1, ...filas.map((f) => f.total));
  const foto = (id: string) => horses?.find((h) => h.id === id)?.image_url ?? null;

  return (
    <>
      <SectionTitle title="Por caballo" />
      <Section style={{ marginTop: 0 }} separatorIndent={64}>
        {filas.map((f) => (
          <View key={f.horse_id} style={st.filaBarra}>
            <Avatar name={f.horse_name} avatarUrl={foto(f.horse_id)} size={36} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={st.filaBarraHead}>
                <Text style={[ios.body, { color: c.text, flex: 1 }]} numberOfLines={1}>{f.horse_name}</Text>
                <Text style={[ios.headline, { color: c.text, fontVariant: ['tabular-nums'] }]}>{formatMoney(f.total)}</Text>
              </View>
              <ProgressBar value={f.total / max} color={c.sys.blue} height={6} style={{ marginTop: 6 }} />
            </View>
          </View>
        ))}
      </Section>
    </>
  );
}

/** En qué se va: barra apilada por categoría + filas con punto, porcentaje y monto. */
function PorCategoria({ expenses, c }: { expenses: ReportSummary['expenses']; c: ThemeColors }) {
  const cats = expenses.by_category.filter((x) => x.total > 0);
  if (cats.length === 0) return null;
  const total = cats.reduce((a, x) => a + x.total, 0) || 1;
  return (
    <>
      <SectionTitle title="Por categoría" />
      <Section style={{ marginTop: 0 }} separatorIndent={38}>
        {[
          <View key="barra" style={[st.apilada, { marginTop: 0, padding: 16, paddingBottom: 4 }]}>
            {cats.map((x) => (
              <View key={x.category} style={{ flex: x.total, height: 8, borderRadius: 4, backgroundColor: colorCategoria(x.category, c) }} />
            ))}
          </View>,
          ...cats.map((x) => (
            <Row
              key={x.category}
              title={CATEGORY_LABELS[x.category] ?? x.category}
              left={<View style={[st.punto, { backgroundColor: colorCategoria(x.category, c) }]} />}
              right={
                <View style={st.catDerecha}>
                  <Text style={[ios.subhead, { color: c.textMuted, fontVariant: ['tabular-nums'] }]}>{Math.round((x.total / total) * 100)} %</Text>
                  <Text style={[ios.headline, { color: c.text, fontVariant: ['tabular-nums'], minWidth: 84, textAlign: 'right' }]}>{formatMoney(x.total)}</Text>
                </View>
              }
            />
          )),
        ]}
      </Section>
    </>
  );
}

/** Lo que se viene: turnos (tile rojo) y vencimientos sanitarios (tile rosa). */
function Proximos({ upcoming, c }: { upcoming: ReportSummary['upcoming']; c: ThemeColors }) {
  const router = useRouter();
  const filas = [
    ...upcoming.appointments.map((a) => ({
      key: `turno-${a.id}`, tile: c.sys.red, Icon: CalendarDays,
      title: a.title,
      sub: `${a.horse_name} · ${APPOINTMENT_LABELS[a.type] ?? a.type}`,
      arriba: fechaHumana(a.scheduled_at),
      abajo: hora(a.scheduled_at),
    })),
    ...upcoming.medical.map((m) => ({
      key: `medico-${m.id}`, tile: c.sys.pink, Icon: Stethoscope,
      title: m.name,
      sub: m.horse_name,
      arriba: vence(m.next_due),
      abajo: '',
    })),
  ];
  if (filas.length === 0) return null;

  return (
    <>
      <SectionTitle title="Lo que se viene" action="Agenda" onAction={() => router.navigate(Routes.tabsAgenda as never)} />
      <Section style={{ marginTop: 0 }} separatorIndent={58}>
        {filas.map((f) => (
          <Row
            key={f.key}
            title={f.title}
            subtitle={f.sub}
            left={<IconTile color={f.tile}><f.Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            right={
              <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
                <Text style={[ios.subhead, { color: c.textMuted }]}>{f.arriba}</Text>
                {f.abajo ? <Text style={[ios.subhead, { color: c.textMuted, fontVariant: ['tabular-nums'] }]}>{f.abajo}</Text> : null}
              </View>
            }
          />
        ))}
      </Section>
    </>
  );
}

function NoPlanState({ c }: { c: ThemeColors }) {
  const router = useRouter();
  return (
    <View style={st.noPlan}>
      <BarChart3 size={48} color={c.textFaint} strokeWidth={1.8} />
      <Text style={[ios.title3, { color: c.text, textAlign: 'center' }]}>
        {VENDE_PLANES ? 'Tu plan no incluye reportes' : 'Los reportes no están disponibles para tu cuenta'}
      </Text>
      {/* En iOS no se invita a cambiar de plan (App Store 3.1.1, ver lib/tienda). */}
      {VENDE_PLANES ? (
        <>
          <Text style={[ios.subhead, { color: c.textMuted, textAlign: 'center' }]}>
            Actualizá tu plan para ver el resumen de tus caballos, la sanidad, los gastos y lo que se viene.
          </Text>
          <Button title="Ver Mi plan" small kind="secondary" onPress={() => router.navigate(Routes.miPlan as never)} style={{ marginTop: 4 }} />
        </>
      ) : null}
    </View>
  );
}

export default function ReportesScreen() {
  return <SoloParaRol seccion="reportes"><ReportesPantalla /></SoloParaRol>;
}

function ReportesPantalla() {
  const { c } = useTheme();
  const pie = usePieConBarra();
  const { data, isLoading, error, refetch, isRefetching } = useReportSummary();
  const status = (error as AxiosError | null)?.response?.status;
  const subtitulo = useMemo(() => (data ? 'Tus caballos, salud, gastos y agenda' : undefined), [data]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader large title="Reportes" subtitle={subtitulo} backTo="/(tabs)/perfil" />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 8, gap: 16 }}>
          <Skeleton width="100%" height={280} borderRadius={ui.groupRadius} />
          <Skeleton width="100%" height={150} borderRadius={ui.groupRadius} />
        </View>
      ) : status === 403 ? (
        <NoPlanState c={c} />
      ) : error ? (
        <ErrorState onRetry={refetch} titulo="No pudimos cargar tus reportes" />
      ) : data ? (
        <>
          <Gastos data={data} c={c} />
          <Sanidad health={data.health} c={c} />
          <PorCaballo c={c} />
          <PorCategoria expenses={data.expenses} c={c} />
          <Proximos upcoming={data.upcoming} c={c} />
        </>
      ) : null}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  cardInset: { marginHorizontal: ui.inset, marginTop: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rotulo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  grafico: { flexDirection: 'row', gap: 8, marginTop: 20 },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  guia: { position: 'absolute', left: 0, right: 0, height: StyleSheet.hairlineWidth },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barra: { width: '78%', borderRadius: 4 },
  etiquetas: { flexDirection: 'row', gap: 10, marginTop: 6 },
  etiqueta: { flex: 1, textAlign: 'center' },
  eje: { justifyContent: 'space-between', alignItems: 'flex-start', marginTop: -6 },
  numeros: { flexDirection: 'row', marginTop: 12 },
  apilada: { flexDirection: 'row', gap: 4, marginTop: 14 },
  filaBarra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  filaBarraHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  punto: { width: 10, height: 10, borderRadius: 5 },
  catDerecha: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  noPlan: { paddingVertical: 48, paddingHorizontal: 32, alignItems: 'center', gap: 10 },
});
