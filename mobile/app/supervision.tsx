import { useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { AlertTriangle } from 'lucide-react-native';
import { ScreenHeader } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FilaSupervision, FILA_SUPERVISION_SANGRIA } from '../components/FilaSupervision';
import { useEncargadoDashboard, useHoy, type EncargadoDashboard } from '../hooks/use-dashboard';
import { AvanceRutina } from '../components/AvanceRutina';
import { useAuth } from '../lib/auth';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { Routes, nav } from '../lib/routes';
import { diaLargo } from '../lib/fechas';
import { space, text, radius, weight, shadow } from '../styles/tokens';

function StatCard({ value, label, s, alert }: { value: number; label: string; s: Styles; alert?: boolean }) {
  return (
    <View style={s.statCard}>
      <Text style={[s.statValue, alert && value > 0 && s.statValueAlert]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

export default function SupervisionScreen() {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  // El establecimiento no tiene panel de encargado en `/dashboard` (devuelve
  // su propio resumen, sin feed): su supervisión es el bloque de Hoy, igual
  // que en la web. Antes la pantalla le quedaba siempre vacía.
  const { user } = useAuth();
  const esEst = user?.role === 'establecimiento';
  const dash = useEncargadoDashboard(!esEst);
  const hoy = useHoy(esEst);
  const bloque = hoy.data?.bloque;
  const data: EncargadoDashboard | undefined = esEst
    ? (bloque?.tipo === 'supervision' ? bloque : undefined)
    : dash.data;
  const { isLoading, isError, refetch } = esEst ? hoy : dash;

  const alerts = useMemo(() => (data?.feed ?? []).filter((f) => f.is_alert), [data]);
  const rest = useMemo(() => (data?.feed ?? []).filter((f) => !f.is_alert), [data]);

  const goHorse = (id: string) => { haptic.light(); nav.push(router, Routes.caballo(id)); };

  const header = (
    <View>
      <AvanceRutina />
      <View style={s.stats}>
        <StatCard value={data?.horses_total ?? 0} label="Caballos" s={s} />
        <StatCard value={data?.activity_today ?? 0} label="Hoy" s={s} />
        <StatCard value={data?.alerts_count ?? 0} label="Alertas" s={s} alert />
      </View>

      {alerts.length > 0 && (
        <View style={s.section}>
          <View style={s.alertHeader}>
            <AlertTriangle size={16} color={c.danger} strokeWidth={2.4} />
            <Text style={s.alertTitle}>Alertas</Text>
          </View>
          <View>
            {alerts.map((item, i) => (
              <Animated.View key={`${item.horse_id}-${item.at}-${i}`} entering={FadeInDown.delay(Math.min(i, 6) * 40).duration(300)}>
                {i > 0 && <View style={s.divider} />}
                <FilaSupervision item={item} onPress={() => goHorse(item.horse_id)} />
              </Animated.View>
            ))}
          </View>
        </View>
      )}

      {rest.length > 0 && (
        <Text style={s.feedHeading}>Actividad reciente</Text>
      )}
    </View>
  );

  return (
    <View style={s.screen}>
      <ScreenHeader title="Supervisión" subtitle={diaLargo(new Date().toISOString())} showBack backTo={Routes.mas} />

      {isLoading ? (
        <View style={s.center}><ActivityIndicator size="large" color={c.brand} /></View>
      ) : isError ? (
        <ErrorState onRetry={refetch} />
      ) : (data?.feed?.length ?? 0) === 0 ? (
        <>
          {header}
          <EmptyState
            icon="file-tray-outline"
            title="Sin actividad todavía"
            message="Cuando el equipo registre rutinas, fotos o entrenamientos, vas a verlo acá."
          />
        </>
      ) : (
        <FlatList
          data={rest}
          keyExtractor={(item, i) => `${item.horse_id}-${item.at}-${i}`}
          ListHeaderComponent={header}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={s.divider} />}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(Math.min(index, 8) * 40).duration(300)}>
              <FilaSupervision item={item} onPress={() => goHorse(item.horse_id)} />
            </Animated.View>
          )}
        />
      )}
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: space[16] },

  list: { paddingHorizontal: space[4], paddingBottom: space[10] },

  stats: {
    flexDirection: 'row',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingTop: space[2],
    paddingBottom: space[4],
  },
  statCard: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    paddingVertical: space[4],
    paddingHorizontal: space[2],
    alignItems: 'center',
    ...(c.isDark ? {} : shadow.sm),
  },
  statValue: { fontSize: text['2xl'], fontWeight: weight.extrabold, color: c.text },
  statValueAlert: { color: c.danger },
  statLabel: { fontSize: text.xs, fontWeight: weight.medium, color: c.textFaint, marginTop: 2 },

  section: { paddingHorizontal: space[4], marginBottom: space[4] },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: space[1] + 2, marginBottom: space[2], paddingHorizontal: space[1] },
  alertTitle: {
    fontSize: text.xs, fontWeight: weight.bold,
    color: c.danger, textTransform: 'uppercase', letterSpacing: 1,
  },

  feedHeading: {
    fontSize: text.xs, fontWeight: weight.bold,
    color: c.textFaint, textTransform: 'uppercase', letterSpacing: 1,
    paddingHorizontal: space[1], marginBottom: space[2],
  },

  divider: { height: 1, backgroundColor: c.border, marginLeft: FILA_SUPERVISION_SANGRIA },
});
