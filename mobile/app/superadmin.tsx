import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Pressable, Alert } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { Bell, Building2, ChevronRight, IdCard, Users, CalendarPlus, Lock } from 'lucide-react-native';
import { ScreenHeader } from '../components/ScreenHeader';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { Avatar } from '../components/Avatar';
import { ActionSheet } from '../components/ActionSheet';
import { EliminarCuentaSheet } from '../components/EliminarCuentaSheet';
import { Anillos } from '../components/gestion/Anillos';
import { FilaAlDia } from '../components/hoy/piezas';
import { Card, Section, SectionTitle, Row, IconTile, ProgressBar, HorseGlyph, ios, ui } from '../components/ui';
import { PLAN_ORG_LABEL, PLANES_ORG, orgVencida } from '../components/gestion/admin';
import { fechaCorta } from '../components/gestion/fechas';
import { useTheme, type ThemeColors } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { formatMoney } from '../lib/currency';
import { haptic } from '../lib/haptics';
import { diaLargo } from '../lib/fechas';
import { Routes, nav } from '../lib/routes';
import {
  useSuperAdminMetrics, useSuperAdminOrgs, usePendingLicenses, useSetLicenseStatus,
  type OrgPlan, type PendingLicense,
} from '../hooks/use-superadmin';

// La ruta suelta `/superadmin` no tiene puerta en el móvil: el panel del
// superadmin vive en las pestañas de `(admin)`. Quien llegue acá vuelve al inicio.
export default function SuperAdminScreen() {
  return <Redirect href={Routes.tabsHome as never} />;
}

/** Color de cada plan en la barra de ingresos (de más a menos caro). */
function colorPlan(c: ThemeColors, p: OrgPlan): string {
  if (p === 'enterprise') return c.sys.indigo;
  if (p === 'pro') return c.brand;
  if (p === 'basic') return c.sys.mint;
  return c.sys.gray;
}

function Metrica({ titulo, valor, sub, icono, c }: { titulo: string; valor: string; sub?: string; icono: React.ReactNode; c: ThemeColors }) {
  return (
    <Card style={s.metrica}>
      <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]} numberOfLines={1}>{titulo}</Text>
      <View style={s.metricaFila}>
        <Text style={[ios.bigNumber, { color: c.text, flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{valor}</Text>
        {icono}
      </View>
      {sub ? <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={2}>{sub}</Text> : null}
    </Card>
  );
}

/** Panel del superadmin (rol `admin`): ingresos, métricas y lo que requiere revisión. */
export function SuperAdminScreenMovil() {
  const { user, logout } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const esAdmin = user?.role === 'admin';
  const [menuCuenta, setMenuCuenta] = useState(false);
  const [borrarCuenta, setBorrarCuenta] = useState(false);
  const [licencia, setLicencia] = useState<PendingLicense | null>(null);

  const metrics = useSuperAdminMetrics(esAdmin);
  const orgs = useSuperAdminOrgs(undefined, esAdmin);
  const licencias = usePendingLicenses(esAdmin);
  const setLicense = useSetLicenseStatus();

  const ingresosPorPlan = useMemo(() => {
    const m = new Map<OrgPlan, { total: number; orgs: number }>();
    for (const o of orgs.data ?? []) {
      if (o.monthly_revenue_ars <= 0) continue;
      const v = m.get(o.plan) ?? { total: 0, orgs: 0 };
      v.total += o.monthly_revenue_ars; v.orgs += 1;
      m.set(o.plan, v);
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total);
  }, [orgs.data]);

  const revisar = useMemo(() => {
    const lista = orgs.data ?? [];
    return {
      suspendidas: lista.filter((o) => o.status === 'suspended'),
      vencidas: lista.filter((o) => o.status !== 'suspended' && orgVencida(o) && o.plan !== 'free'),
      prueba: lista.filter((o) => o.status === 'trial' && !orgVencida(o)),
    };
  }, [orgs.data]);

  const dia = diaLargo(new Date().toISOString());
  const subtitulo = dia.charAt(0).toUpperCase() + dia.slice(1);

  const barra = (
    <View style={s.barraDer}>
      <Pressable
        onPress={() => { haptic.selection(); nav.abrir(router, Routes.notificaciones); }}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Notificaciones"
      >
        <Bell size={22} color={c.text} strokeWidth={2.2} />
      </Pressable>
      <Pressable onPress={() => { haptic.selection(); setMenuCuenta(true); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Tu cuenta">
        <Avatar name={user?.name} size={32} />
      </Pressable>
    </View>
  );

  if (!esAdmin) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1 }}>
        <ScreenHeader title="Panel" large />
        <EmptyState icon={Lock} title="Acceso restringido" message="Solo el administrador de HandicApp puede ver esto." />
      </ScrollView>
    );
  }

  const m = metrics.data;
  const totalRevisar = (licencias.data?.length ?? 0) + revisar.suspendidas.length + revisar.vencidas.length + revisar.prueba.length;
  const maxPlan = Math.max(1, ...PLANES_ORG.map((p) => m?.by_plan?.[p] ?? 0));
  const activas = m?.active_organizations ?? 0;
  const total = m?.total_organizations ?? 0;

  const refrescar = () => { metrics.refetch(); orgs.refetch(); licencias.refetch(); };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={metrics.isRefetching} onRefresh={refrescar} tintColor={c.brand} />}
      >
        <ScreenHeader title="Panel" subtitle={subtitulo} large right={barra} />

        {metrics.isLoading ? (
          <View style={{ paddingHorizontal: ui.inset, gap: 12, marginTop: 8 }}>
            <Skeleton height={180} borderRadius={ui.groupRadius} />
            <Skeleton height={130} borderRadius={ui.groupRadius} />
          </View>
        ) : metrics.isError || !m ? (
          <ErrorState onRetry={refrescar} />
        ) : (
          <>
            {/* Ingreso mensual */}
            <Card style={s.ingreso}>
              <View style={s.ingresoTop}>
                <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Ingreso mensual</Text>
                <View style={s.mrr}>
                  <View style={[s.punto, { backgroundColor: c.sys.green }]} />
                  <Text style={[ios.footnote, { color: c.success, fontWeight: '600' }]}>MRR activo</Text>
                </View>
              </View>
              <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(m.mrr_ars)}</Text>
              <Text style={[ios.footnote, { color: c.textMuted }]}>Anual (ARR) {formatMoney(m.arr_ars)}</Text>
              {ingresosPorPlan.length > 0 ? (
                <>
                  <View style={[s.apilada, { backgroundColor: c.surfaceAlt }]}>
                    {ingresosPorPlan.map(([p, v]) => (
                      <View key={p} style={{ flex: v.total, backgroundColor: colorPlan(c, p) }} />
                    ))}
                  </View>
                  {ingresosPorPlan.map(([p, v]) => (
                    <View key={p} style={s.leyenda}>
                      <View style={[s.punto, { backgroundColor: colorPlan(c, p) }]} />
                      <Text style={[ios.subhead, { color: c.text, flex: 1 }]} numberOfLines={1}>
                        {PLAN_ORG_LABEL[p]} <Text style={{ color: c.textMuted }}>· {v.orgs} {v.orgs === 1 ? 'org' : 'orgs'}</Text>
                      </Text>
                      <Text style={[ios.subhead, { color: c.text, fontWeight: '600', fontVariant: ['tabular-nums'] }]}>{formatMoney(v.total)}</Text>
                    </View>
                  ))}
                </>
              ) : null}
            </Card>

            {/* Métricas */}
            <View style={s.grilla}>
              <Metrica
                titulo="Organizaciones"
                valor={String(total)}
                sub={[`${activas} activas`, m.suspended_count ? `${m.suspended_count} suspendidas` : null].filter(Boolean).join(' · ')}
                icono={<Anillos valores={[{ hecho: activas, total: Math.max(total, 1), color: c.brand }]} size={36} grosor={6} />}
                c={c}
              />
              <Metrica
                titulo="Caballos"
                valor={String(m.total_horses)}
                sub={`~${Math.round(m.avg_horses_per_org)} por organización`}
                icono={<View style={[s.circulo, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={20} color={c.text} /></View>}
                c={c}
              />
              <Metrica
                titulo="Usuarios"
                valor={String(m.total_users)}
                icono={<View style={[s.circulo, { backgroundColor: c.surfaceAlt }]}><Users size={18} color={c.text} strokeWidth={2.2} /></View>}
                c={c}
              />
              <Metrica
                titulo="Nuevas · 30 días"
                valor={String(m.new_orgs_30d)}
                sub={m.expired_count ? `${m.expired_count} con plan vencido` : undefined}
                icono={<View style={[s.circulo, { backgroundColor: c.surfaceAlt }]}><CalendarPlus size={18} color={c.text} strokeWidth={2.2} /></View>}
                c={c}
              />
            </View>

            {/* Organizaciones por plan */}
            <Card style={s.porPlan} onPress={() => router.navigate('/(admin)/organizaciones' as never)}>
              <View style={s.ingresoTop}>
                <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Organizaciones por plan</Text>
                <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
              </View>
              {PLANES_ORG.map((p) => {
                const n = m.by_plan?.[p] ?? 0;
                return (
                  <View key={p} style={s.planFila}>
                    <Text style={[ios.subhead, { color: c.text, width: 110 }]} numberOfLines={1}>{PLAN_ORG_LABEL[p]}</Text>
                    <ProgressBar value={n / maxPlan} height={6} color={c.brand} style={{ flex: 1 }} />
                    <Text style={[ios.subhead, { color: c.text, fontWeight: '600', width: 28, textAlign: 'right' }]}>{n}</Text>
                  </View>
                );
              })}
            </Card>
          </>
        )}

        {/* Requiere revisión */}
        <View style={s.tituloFila}>
          <SectionTitle title="Requiere revisión" style={{ flex: 1, paddingHorizontal: 0, marginTop: 0, marginBottom: 0 }} />
          {totalRevisar > 0 ? <Text style={[ios.body, { color: c.textMuted }]}>{totalRevisar}</Text> : null}
        </View>
        {totalRevisar === 0 && !orgs.isLoading && !licencias.isLoading ? (
          <Section style={{ marginTop: 0 }}>
            <FilaAlDia texto="No hay matrículas ni cuentas para revisar." />
          </Section>
        ) : (
          <Section header="Cuentas y matrículas" separatorIndent={58} style={{ marginTop: 4 }}>
            {[
              ...(licencias.data ?? []).map((l) => (
                <Row
                  key={`lic-${l.id}`}
                  title="Matrícula pendiente"
                  subtitle={[l.name, l.vet_license_number ? `MP ${l.vet_license_number}` : null, l.vet_province].filter(Boolean).join(' · ')}
                  left={<IconTile color={c.sys.indigo}><IdCard size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                  chevron
                  onPress={() => setLicencia(l)}
                />
              )),
              ...revisar.suspendidas.map((o) => (
                <Row
                  key={`sus-${o.id}`}
                  title={o.name}
                  subtitle={`Suspendida${o.plan_expires_at && orgVencida(o) ? ` · plan vencido el ${fechaCorta(o.plan_expires_at)}` : ''}`}
                  subtitleStyle={{ color: c.danger }}
                  left={<IconTile color={c.sys.gray}><Building2 size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                  chevron
                  onPress={() => router.navigate('/(admin)/organizaciones' as never)}
                />
              )),
              ...revisar.vencidas.map((o) => (
                <Row
                  key={`ven-${o.id}`}
                  title={o.name}
                  subtitle={`Plan vencido el ${fechaCorta(o.plan_expires_at)}`}
                  subtitleStyle={{ color: c.danger }}
                  left={<IconTile color={c.sys.gray}><Building2 size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                  chevron
                  onPress={() => router.navigate('/(admin)/organizaciones' as never)}
                />
              )),
              ...revisar.prueba.map((o) => (
                <Row
                  key={`pru-${o.id}`}
                  title={o.name}
                  subtitle={o.plan_expires_at ? `Prueba · vence el ${fechaCorta(o.plan_expires_at)}` : 'Prueba'}
                  subtitleStyle={{ color: c.warning }}
                  left={<IconTile color={c.sys.gray}><Building2 size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
                  chevron
                  onPress={() => router.navigate('/(admin)/organizaciones' as never)}
                />
              )),
            ]}
          </Section>
        )}
      </ScrollView>

      <ActionSheet
        visible={menuCuenta}
        onClose={() => setMenuCuenta(false)}
        title={user?.email}
        acciones={[
          // Lo legal y borrar la cuenta, como en el Perfil del resto (App Store 5.1.1).
          { label: 'Privacidad', onPress: () => nav.push(router, '/legal?doc=privacidad') },
          { label: 'Términos', onPress: () => nav.push(router, '/legal?doc=terminos') },
          { label: 'Cerrar sesión', destructiva: true, onPress: () => { void logout(); } },
          { label: 'Borrar cuenta', destructiva: true, onPress: () => setBorrarCuenta(true) },
        ]}
      />
      <EliminarCuentaSheet visible={borrarCuenta} onClose={() => setBorrarCuenta(false)} />
      <ActionSheet
        visible={!!licencia}
        onClose={() => setLicencia(null)}
        title={licencia ? `${licencia.name}${licencia.vet_license_number ? ` · MP ${licencia.vet_license_number}` : ''}` : undefined}
        acciones={licencia ? [
          {
            label: 'Aprobar matrícula',
            onPress: () => setLicense.mutate({ userId: licencia.id, status: 'approved' }, {
              onSuccess: () => haptic.success(),
              onError: () => { haptic.error(); Alert.alert('No se pudo aprobar'); },
            }),
          },
          {
            label: 'Rechazar',
            destructiva: true,
            onPress: () => setLicense.mutate({ userId: licencia.id, status: 'rejected' }, {
              onSuccess: () => haptic.success(),
              onError: () => { haptic.error(); Alert.alert('No se pudo rechazar'); },
            }),
          },
        ] : []}
      />
    </>
  );
}

const s = StyleSheet.create({
  barraDer: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ingreso: { marginHorizontal: ui.inset, marginTop: 8 },
  ingresoTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  mrr: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  apilada: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2, marginTop: 14, marginBottom: 6 },
  leyenda: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: ui.inset, marginTop: 12 },
  metrica: { flexBasis: '47%', flexGrow: 1, gap: 4 },
  metricaFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  circulo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  porPlan: { marginHorizontal: ui.inset, marginTop: 12, gap: 10 },
  planFila: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tituloFila: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 20, marginTop: 28, marginBottom: 6 },
});
