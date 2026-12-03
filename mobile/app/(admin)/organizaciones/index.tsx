import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, Pressable, Alert, RefreshControl } from 'react-native';
import { Search, XCircle, Plus, Crown, RotateCw, Ban, ChevronsUpDown } from 'lucide-react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { ListRowSkeleton } from '../../../components/Skeleton';
import { SwipeableRow } from '../../../components/SwipeableRow';
import { ActionSheet, type Accion } from '../../../components/ActionSheet';
import { FormSheet } from '../../../components/FormSheet';
import { useToast } from '../../../components/Toast';
import { Segmented, Separator, Button, ios, ui } from '../../../components/ui';
import { CampoFila, OpcionFila, Grupo } from '../../../components/gestion/Campos';
import {
  PLAN_ORG_LABEL, PLANES_ORG, ESTADO_ORG_LABEL, colorEstadoOrg, orgVencida,
} from '../../../components/gestion/admin';
import { fechaCorta } from '../../../components/gestion/fechas';
import { avatarColor, initialsOf } from '../../../lib/avatar-color';
import { useTheme } from '../../../lib/theme';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { formatMoney } from '../../../lib/currency';
import {
  useSuperAdminOrgs, useSetOrgStatus, useSetOrgPlan, useDeleteOrg, useCreateOrg,
  type SuperAdminOrg, type OrgPlan, type OrgStatus,
} from '../../../hooks/use-superadmin';

type Filtro = 'todas' | OrgStatus;
const FILTROS: { value: Filtro; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'active', label: 'Activas' },
  { value: 'trial', label: 'Prueba' },
  { value: 'suspended', label: 'Suspendidas' },
];
const MESES = [1, 3, 6, 12];

/** Alta de organización (POST /superadmin/organizations). */
function NuevaOrgSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const crear = useCreateOrg();
  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState<OrgPlan>('free');
  const [meses, setMeses] = useState(1);

  useEffect(() => {
    if (!visible) return;
    setNombre(''); setEmail(''); setPlan('free'); setMeses(1);
  }, [visible]);

  const valido = nombre.trim().length > 0 && /\S+@\S+\.\S+/.test(email);

  const guardar = () => {
    crear.mutate(
      { name: nombre.trim(), owner_email: email.trim().toLowerCase(), plan, months: plan === 'free' ? undefined : meses },
      {
        onSuccess: () => { haptic.success(); toast.success('Organización creada'); onClose(); },
        onError: () => { haptic.error(); toast.error('No se pudo crear. Revisá el email del dueño.'); },
      },
    );
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Nueva organización"
      footer={<Button title="Crear" onPress={guardar} disabled={!valido} loading={crear.isPending} style={{ flex: 1 }} />}
    >
      <Grupo>
        <CampoFila label="Nombre" labelWidth={80} value={nombre} onChangeText={setNombre} placeholder="Haras La Esperanza" autoCapitalize="words" />
        <Separator />
        <CampoFila
          label="Dueño"
          labelWidth={80}
          value={email}
          onChangeText={setEmail}
          placeholder="email del dueño"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
      </Grupo>
      <View>
        <Text style={[ios.subhead, s.sheetHeader, { color: c.text }]}>Plan</Text>
        <Grupo>
          {PLANES_ORG.map((p, i) => (
            <View key={p}>
              {i > 0 ? <Separator /> : null}
              <OpcionFila title={PLAN_ORG_LABEL[p]} selected={plan === p} onPress={() => setPlan(p)} />
            </View>
          ))}
        </Grupo>
      </View>
      {plan !== 'free' ? (
        <View>
          <Text style={[ios.subhead, s.sheetHeader, { color: c.text }]}>Duración</Text>
          <Segmented
            options={MESES.map((m) => ({ value: String(m), label: m === 1 ? '1 mes' : `${m} meses` }))}
            value={String(meses)}
            onChange={(v) => setMeses(Number(v))}
          />
        </View>
      ) : null}
    </FormSheet>
  );
}

export default function AdminOrganizaciones() {
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const esAdmin = user?.role === 'admin';

  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [plan, setPlan] = useState<OrgPlan | ''>('');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [menuPlanFiltro, setMenuPlanFiltro] = useState(false);
  const [planDe, setPlanDe] = useState<SuperAdminOrg | null>(null);
  const [menuOrg, setMenuOrg] = useState<SuperAdminOrg | null>(null);
  const [nueva, setNueva] = useState(false);

  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const buscar = (v: string) => {
    setBusqueda(v);
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => setBusquedaDebounced(v.trim()), 350);
  };
  useEffect(() => () => { if (t.current) clearTimeout(t.current); }, []);

  const { data, isLoading, isError, refetch, isRefetching } = useSuperAdminOrgs(
    { search: busquedaDebounced || undefined, plan: plan || undefined },
    esAdmin,
  );
  const setStatus = useSetOrgStatus();
  const setOrgPlan = useSetOrgPlan();
  const borrar = useDeleteOrg();

  const lista = useMemo(
    () => (data ?? []).filter((o) => filtro === 'todas' || o.status === filtro),
    [data, filtro],
  );

  const cambiarEstado = (o: SuperAdminOrg) => {
    const next: OrgStatus = o.status === 'suspended' ? 'active' : 'suspended';
    Alert.alert(
      next === 'suspended' ? 'Suspender organización' : 'Reactivar organización',
      `¿${next === 'suspended' ? 'Suspender' : 'Reactivar'} ${o.name}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: next === 'suspended' ? 'Suspender' : 'Reactivar',
          style: next === 'suspended' ? 'destructive' : 'default',
          onPress: () => setStatus.mutate({ id: o.id, status: next }, {
            onSuccess: () => haptic.success(),
            onError: () => { haptic.error(); toast.error('No se pudo cambiar el estado'); },
          }),
        },
      ],
    );
  };

  const eliminar = (o: SuperAdminOrg) => {
    Alert.alert('Eliminar organización', `Se borra ${o.name} con sus datos. No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar', style: 'destructive', onPress: () => borrar.mutate(o.id, {
          onSuccess: () => { haptic.success(); toast.success('Organización eliminada'); },
          onError: () => { haptic.error(); toast.error('No se pudo eliminar'); },
        }),
      },
    ]);
  };

  const accionesPlan: Accion[] = planDe ? PLANES_ORG.map((p) => ({
    label: `${PLAN_ORG_LABEL[p]}${planDe.plan === p ? ' (actual)' : ''}`,
    onPress: () => {
      const aplicar = (months?: number) => setOrgPlan.mutate({ id: planDe.id, plan: p, months }, {
        onSuccess: () => { haptic.success(); toast.success(`${planDe.name}: ${PLAN_ORG_LABEL[p]}`); },
        onError: () => { haptic.error(); toast.error('No se pudo cambiar el plan'); },
      });
      if (p === 'free') { aplicar(); return; }
      Alert.alert('Duración', `¿Por cuánto tiempo ${PLAN_ORG_LABEL[p]}?`, [
        ...MESES.map((m) => ({ text: m === 1 ? '1 mes' : `${m} meses`, onPress: () => aplicar(m) })),
        { text: 'Cancelar', style: 'cancel' as const },
      ]);
    },
  })) : [];

  const header = (
    <View>
      <ScreenHeader
        title="Organizaciones"
        large
        right={esAdmin ? (
          <Pressable onPress={() => { haptic.light(); setNueva(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="Nueva organización">
            <Plus size={24} color={c.brand} strokeWidth={2.4} />
          </Pressable>
        ) : undefined}
      />
      <View style={[s.buscador, { backgroundColor: c.surfaceAlt }]}>
        <Search size={18} color={c.textMuted} strokeWidth={2.2} />
        <TextInput
          style={[ios.body, { flex: 1, color: c.text, height: '100%' }]}
          value={busqueda}
          onChangeText={buscar}
          placeholder="Buscar por nombre o correo"
          placeholderTextColor={c.textFaint}
          selectionColor={c.brand}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Buscar organizaciones"
        />
        {busqueda ? (
          <Pressable onPress={() => { buscar(''); haptic.selection(); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda">
            <XCircle size={17} color={c.textMuted} strokeWidth={2.2} />
          </Pressable>
        ) : null}
      </View>
      <Segmented options={FILTROS} value={filtro} onChange={setFiltro} style={s.seg} />
      <View style={s.resumen}>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>
          {lista.length === 1 ? '1 organización' : `${lista.length} organizaciones`}
        </Text>
        <Pressable
          onPress={() => { haptic.selection(); setMenuPlanFiltro(true); }}
          style={[s.filtroPlan, { backgroundColor: c.surfaceAlt }]}
          accessibilityRole="button"
          accessibilityLabel={`Filtrar por plan: ${plan ? PLAN_ORG_LABEL[plan] : 'todos'}`}
        >
          <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>{plan ? PLAN_ORG_LABEL[plan] : 'Todos los planes'}</Text>
          <ChevronsUpDown size={14} color={c.text} strokeWidth={2.4} />
        </Pressable>
      </View>
    </View>
  );

  if (!esAdmin) {
    return (
      <FlatList
        style={{ backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        data={[]}
        renderItem={null}
        ListHeaderComponent={<ScreenHeader title="Organizaciones" large />}
        ListEmptyComponent={<EmptyState icon="lock-closed-outline" title="Acceso restringido" message="Solo el administrador de HandicApp." />}
      />
    );
  }

  return (
    <>
      <FlatList
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        data={isLoading || isError ? [] : lista}
        keyExtractor={(o) => o.id}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: 110 }}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} />}
        ListFooterComponent={lista.length > 0 ? (
          <Text style={[ios.footnote, s.pie, { color: c.textMuted }]}>
            Montos por mes. Deslizá una fila para cambiar el plan o suspender; mantenela presionada para eliminar.
          </Text>
        ) : null}
        ListEmptyComponent={
          isLoading ? (
            <View style={{ paddingHorizontal: ui.inset, gap: 8 }}>{Array.from({ length: 5 }).map((_, i) => <ListRowSkeleton key={i} />)}</View>
          ) : isError ? (
            <ErrorState onRetry={refetch} />
          ) : (
            <EmptyState icon="business-outline" title="Sin organizaciones" message={busqueda || plan || filtro !== 'todas' ? 'Probá con otro filtro.' : undefined} />
          )
        }
        renderItem={({ item: o, index }) => {
          const estado = colorEstadoOrg(c, o.status);
          const vencida = orgVencida(o);
          const derecha = vencida && o.plan !== 'free'
            ? { txt: 'Vencido', color: c.danger, bold: true }
            : o.monthly_revenue_ars > 0
              ? { txt: formatMoney(o.monthly_revenue_ars), color: c.text, bold: true }
              : o.status === 'trial' && o.plan_expires_at
                ? { txt: `vence ${fechaCorta(o.plan_expires_at)}`, color: c.textMuted, bold: false }
                : { txt: 'Sin cargo', color: c.textMuted, bold: false };
          const primera = index === 0;
          const ultima = index === lista.length - 1;
          return (
            <View style={[s.celda, primera && s.primera, ultima && s.ultima, { backgroundColor: c.surface }]}>
              <SwipeableRow
                acciones={[
                  { label: 'Plan', Icon: Crown, color: c.sys.indigo, onPress: () => setPlanDe(o) },
                  o.status === 'suspended'
                    ? { label: 'Reactivar', Icon: RotateCw, color: c.sys.green, onPress: () => cambiarEstado(o) }
                    : { label: 'Suspender', Icon: Ban, color: c.sys.red, onPress: () => cambiarEstado(o) },
                ]}
              >
                <Pressable
                  onPress={() => { haptic.selection(); setMenuOrg(o); }}
                  onLongPress={() => { haptic.light(); eliminar(o); }}
                  style={({ pressed }) => [s.fila, { backgroundColor: pressed ? (c.isDark ? '#2C2C2E' : '#E5E5EA') : c.surface }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${o.name}, ${ESTADO_ORG_LABEL[o.status]}, ${PLAN_ORG_LABEL[o.plan]}`}
                  accessibilityHint="Abre acciones. Mantené presionado para eliminar."
                >
                  <View style={[s.avatar, { backgroundColor: avatarColor(o.name) }]}>
                    <Text style={s.avatarTxt}>{initialsOf(o.name)}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={s.lineaTop}>
                      <Text style={[ios.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>{o.name}</Text>
                      <View style={[s.punto, { backgroundColor: estado.punto }]} />
                      <Text style={[ios.footnote, { color: estado.texto, fontWeight: '600' }]}>{ESTADO_ORG_LABEL[o.status]}</Text>
                    </View>
                    {o.owner ? <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>{o.owner.email}</Text> : null}
                    <View style={s.lineaTop}>
                      <Text style={[ios.subhead, { color: c.textMuted, flex: 1 }]} numberOfLines={1}>
                        <Text style={{ color: c.text, fontWeight: '600' }}>{PLAN_ORG_LABEL[o.plan]}</Text> · {o.horse_count} caballos
                      </Text>
                      <Text style={[ios.subhead, { color: derecha.color, fontWeight: derecha.bold ? '600' : '400' }]}>{derecha.txt}</Text>
                    </View>
                  </View>
                </Pressable>
              </SwipeableRow>
              {!ultima ? <Separator indent={16 + 44 + 12} /> : null}
            </View>
          );
        }}
      />

      <ActionSheet
        visible={menuPlanFiltro}
        onClose={() => setMenuPlanFiltro(false)}
        title="Filtrar por plan"
        acciones={[
          { label: 'Todos los planes', onPress: () => setPlan('') },
          ...PLANES_ORG.map((p) => ({ label: PLAN_ORG_LABEL[p], onPress: () => setPlan(p) })),
        ]}
      />
      <ActionSheet visible={!!planDe} onClose={() => setPlanDe(null)} title={planDe ? `Plan de ${planDe.name}` : undefined} acciones={accionesPlan} />
      <ActionSheet
        visible={!!menuOrg}
        onClose={() => setMenuOrg(null)}
        title={menuOrg?.name}
        acciones={menuOrg ? [
          { label: 'Cambiar plan', Icon: Crown, onPress: () => setPlanDe(menuOrg) },
          menuOrg.status === 'suspended'
            ? { label: 'Reactivar', Icon: RotateCw, onPress: () => cambiarEstado(menuOrg) }
            : { label: 'Suspender', Icon: Ban, onPress: () => cambiarEstado(menuOrg) },
          { label: 'Eliminar', destructiva: true, onPress: () => eliminar(menuOrg) },
        ] : []}
      />
      <NuevaOrgSheet visible={nueva} onClose={() => setNueva(false)} />
    </>
  );
}

const s = StyleSheet.create({
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, paddingHorizontal: 12, borderRadius: 999,
    marginHorizontal: ui.inset, marginTop: 4,
  },
  seg: { marginHorizontal: ui.inset, marginTop: 12 },
  resumen: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: ui.inset, marginTop: 18, marginBottom: 10 },
  filtroPlan: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 12, height: 32 },
  celda: { marginHorizontal: ui.inset, overflow: 'hidden' },
  primera: { borderTopLeftRadius: ui.groupRadius, borderTopRightRadius: ui.groupRadius },
  ultima: { borderBottomLeftRadius: ui.groupRadius, borderBottomRightRadius: ui.groupRadius },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  avatar: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  lineaTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  punto: { width: 7, height: 7, borderRadius: 4 },
  pie: { paddingHorizontal: 36, marginTop: 8 },
  sheetHeader: { fontWeight: '600', paddingLeft: 20, marginBottom: 8 },
});
