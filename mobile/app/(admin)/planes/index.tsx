import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, RefreshControl } from 'react-native';
import { Search, XCircle } from 'lucide-react-native';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { Skeleton } from '../../../components/Skeleton';
import { ActionSheet } from '../../../components/ActionSheet';
import { FormSheet } from '../../../components/FormSheet';
import { useToast } from '../../../components/Toast';
import { Section, Row, Separator, Segmented, Toggle, Pill, Button, ios, ui } from '../../../components/ui';
import { CampoFila, Grupo } from '../../../components/gestion/Campos';
import { ROL_PLAN_LABEL, FEATURE_LABEL } from '../../../components/gestion/admin';
import { fechaCorta } from '../../../components/gestion/fechas';
import { useTheme } from '../../../lib/theme';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { formatMoney } from '../../../lib/currency';
import { usePlanCatalog, useAdminPlanUsers, useAdminSetPlan, type Plan, type AdminPlanUser } from '../../../hooks/use-plan';
import { useUpdatePlanCatalog } from '../../../hooks/use-superadmin';

type Vista = 'catalogo' | 'usuarios';
const ORDEN_ROLES = ['propietario', 'veterinario', 'establecimiento', 'haras'];
const FEATURES = Object.keys(FEATURE_LABEL);
const MESES = [1, 3, 6, 12];

const ROLE_LABELS: Record<string, string> = {
  propietario: 'Propietario',
  establecimiento: 'Establecimiento',
  veterinario: 'Veterinario',
  admin: 'Administrador',
};

function limites(p: Plan): string {
  const caballos = p.horse_limit == null ? 'Caballos ilimitados' : `${p.horse_limit} caballos`;
  const staff = p.staff_limit == null ? 'staff ilimitado' : `${p.staff_limit} de staff`;
  return `${caballos} · ${staff}`;
}

/** Edición de un plan del catálogo: nombre, precio, límites y funciones. */
function EditarPlanSheet({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const update = useUpdatePlanCatalog();
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [caballos, setCaballos] = useState('');
  const [staff, setStaff] = useState('');
  const [features, setFeatures] = useState<string[]>([]);

  useEffect(() => {
    if (!plan) return;
    setNombre(plan.name);
    setPrecio(String(plan.price_ars));
    setCaballos(plan.horse_limit == null ? '' : String(plan.horse_limit));
    setStaff(plan.staff_limit == null ? '' : String(plan.staff_limit));
    setFeatures(plan.features ?? []);
  }, [plan]);

  const num = (v: string) => (v.trim() === '' ? null : Math.max(0, parseInt(v.replace(/\D/g, ''), 10) || 0));

  const guardar = () => {
    if (!plan) return;
    update.mutate(
      {
        id: plan.id,
        name: nombre.trim() || plan.name,
        price_ars: num(precio) ?? 0,
        horse_limit: num(caballos),
        staff_limit: num(staff),
        features,
      },
      {
        onSuccess: () => { haptic.success(); toast.success('Plan actualizado'); onClose(); },
        onError: () => { haptic.error(); toast.error('No se pudo guardar el plan'); },
      },
    );
  };

  return (
    <FormSheet
      visible={!!plan}
      onClose={onClose}
      title={plan ? `${plan.name} · ${ROL_PLAN_LABEL[plan.role_target] ?? plan.role_target}` : 'Plan'}
      footer={<Button title="Guardar" onPress={guardar} loading={update.isPending} style={{ flex: 1 }} />}
    >
      <Grupo>
        <CampoFila label="Nombre" labelWidth={110} value={nombre} onChangeText={setNombre} alignRight />
        <Separator />
        <CampoFila label="Precio / mes" labelWidth={110} value={precio} onChangeText={setPrecio} keyboardType="number-pad" placeholder="0 = sin cargo" alignRight />
      </Grupo>
      <View>
        <Grupo>
          <CampoFila label="Caballos" labelWidth={110} value={caballos} onChangeText={setCaballos} keyboardType="number-pad" placeholder="Ilimitados" alignRight />
          <Separator />
          <CampoFila label="Staff" labelWidth={110} value={staff} onChangeText={setStaff} keyboardType="number-pad" placeholder="Ilimitado" alignRight />
        </Grupo>
        <Text style={[ios.footnote, { color: c.textMuted, paddingHorizontal: 20, marginTop: 8 }]}>Vacío = ilimitado.</Text>
      </View>
      <View>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600', paddingLeft: 20, marginBottom: 8 }]}>Funciones</Text>
        <Grupo>
          {FEATURES.map((f, i) => (
            <View key={f}>
              {i > 0 ? <Separator /> : null}
              <Row
                title={FEATURE_LABEL[f]}
                right={<Toggle value={features.includes(f)} onValueChange={(v) => setFeatures((p) => (v ? [...p, f] : p.filter((x) => x !== f)))} />}
              />
            </View>
          ))}
        </Grupo>
      </View>
    </FormSheet>
  );
}

function FilaPlan({ p, onEdit }: { p: Plan; onEdit: () => void }) {
  const { c } = useTheme();
  const toast = useToast();
  const update = useUpdatePlanCatalog();
  const apagado = !p.active;
  return (
    <Pressable
      onPress={() => { haptic.selection(); onEdit(); }}
      style={({ pressed }) => [s.plan, pressed && { backgroundColor: c.isDark ? '#2C2C2E' : '#E5E5EA' }]}
      accessibilityRole="button"
      accessibilityLabel={`${p.name}, ${p.price_ars > 0 ? `${formatMoney(p.price_ars)} por mes` : 'sin cargo'}${apagado ? ', no se ofrece' : ''}`}
      accessibilityHint="Editar precio, límites y funciones"
    >
      <View style={{ flex: 1, minWidth: 0, opacity: apagado ? 0.5 : 1 }}>
        <View style={s.planTop}>
          <Text style={[ios.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>{p.name}</Text>
          {p.price_ars > 0 ? (
            <Text style={[ios.headline, { color: c.text, fontVariant: ['tabular-nums'] }]}>
              {formatMoney(p.price_ars)} <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '400' }]}>/mes</Text>
            </Text>
          ) : (
            <Text style={[ios.body, { color: c.textMuted }]}>Sin cargo</Text>
          )}
        </View>
        <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>{limites(p)}</Text>
        {(p.features ?? []).length > 0 ? (
          <View style={s.pills}>
            {p.features.map((f) => <Pill key={f} label={FEATURE_LABEL[f] ?? f} color={c.text} />)}
          </View>
        ) : null}
        {apagado ? <Text style={[ios.footnote, { color: c.textMuted, marginTop: 4 }]}>No se ofrece a clientes nuevos</Text> : null}
      </View>
      <View style={{ marginLeft: 12 }}>
        <Toggle
          value={p.active}
          disabled={update.isPending}
          onValueChange={(v) => update.mutate({ id: p.id, active: v }, {
            onSuccess: () => haptic.success(),
            onError: () => { haptic.error(); toast.error('No se pudo cambiar'); },
          })}
        />
      </View>
    </Pressable>
  );
}

/** Un usuario: plan Pro manual (activar por N meses o revocar). Misma lógica que perfil/planes-admin. */
function FilaUsuario({ u, onActivate, onRevoke, pending }: {
  u: AdminPlanUser; onActivate: (id: string, m: number) => void; onRevoke: (id: string) => void; pending: boolean;
}) {
  const { c } = useTheme();
  const [menu, setMenu] = useState(false);
  const isPro = u.plan === 'pro';
  return (
    <>
      <Row
        title={u.name}
        subtitle={`${ROLE_LABELS[u.role] ?? u.role} · ${u.horse_count} caballos${isPro && u.plan_expires_at ? ` · vence ${fechaCorta(u.plan_expires_at)}` : ''}`}
        right={
          isPro
            ? <Button title="Revocar" kind="gray" small disabled={pending} onPress={() => Alert.alert('Revocar Pro', `¿Quitar el plan Pro a ${u.name}?`, [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Revocar', style: 'destructive', onPress: () => onRevoke(u.id) },
            ])} />
            : <Button title="Activar Pro" kind="secondary" small disabled={pending} onPress={() => setMenu(true)} />
        }
        left={<Pill label={isPro ? 'Pro' : 'Gratis'} color={isPro ? c.brand : undefined} bg={isPro ? c.brandSoft : undefined} style={{ minWidth: 52, alignItems: 'center' }} />}
      />
      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        title={`Pro para ${u.name}`}
        acciones={MESES.map((m) => ({ label: m === 1 ? '1 mes' : `${m} meses`, onPress: () => onActivate(u.id, m) }))}
      />
    </>
  );
}

export default function AdminPlanes() {
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const esAdmin = user?.role === 'admin';
  const [vista, setVista] = useState<Vista>('catalogo');
  const [editando, setEditando] = useState<Plan | null>(null);
  const [busqueda, setBusqueda] = useState('');

  const catalogo = usePlanCatalog();
  const usuarios = useAdminPlanUsers(esAdmin && vista === 'usuarios');
  const setPlan = useAdminSetPlan();

  const grupos = useMemo(() => {
    const m = new Map<string, Plan[]>();
    for (const p of catalogo.data ?? []) {
      const l = m.get(p.role_target) ?? [];
      l.push(p); m.set(p.role_target, l);
    }
    for (const l of m.values()) l.sort((a, b) => a.tier - b.tier);
    return [...m.entries()].sort((a, b) => ORDEN_ROLES.indexOf(a[0]) - ORDEN_ROLES.indexOf(b[0]));
  }, [catalogo.data]);

  const filtrados = (usuarios.data ?? []).filter((u) => {
    const q = busqueda.trim().toLowerCase();
    return !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
  });

  const activar = (userId: string, months: number) => setPlan.mutate({ userId, plan: 'pro', months }, {
    onSuccess: () => { haptic.success(); toast.success(`Pro activado por ${months === 1 ? '1 mes' : `${months} meses`}`); },
    onError: () => { haptic.error(); toast.error('No se pudo activar'); },
  });
  const revocar = (userId: string) => setPlan.mutate({ userId, plan: 'free' }, {
    onSuccess: () => { haptic.success(); toast.success('Plan Pro revocado'); },
    onError: () => { haptic.error(); toast.error('No se pudo revocar'); },
  });

  const total = catalogo.data?.length ?? 0;

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl
          refreshing={vista === 'catalogo' ? catalogo.isRefetching : usuarios.isRefetching}
          onRefresh={() => (vista === 'catalogo' ? catalogo.refetch() : usuarios.refetch())}
          tintColor={c.brand}
        />}
      >
        <ScreenHeader
          title="Planes"
          large
          subtitle={vista === 'catalogo' && total ? `${total} planes · precios por mes, en pesos` : undefined}
        />

        {!esAdmin ? (
          <EmptyState icon="lock-closed-outline" title="Acceso restringido" message="Solo el administrador de HandicApp." />
        ) : (
          <>
            <Segmented
              options={[{ value: 'catalogo', label: 'Catálogo' }, { value: 'usuarios', label: 'Usuarios' }]}
              value={vista}
              onChange={setVista}
              style={s.seg}
            />

            {vista === 'catalogo' ? (
              catalogo.isLoading ? (
                <View style={{ paddingHorizontal: ui.inset, marginTop: 20, gap: 12 }}>
                  <Skeleton height={220} borderRadius={ui.groupRadius} />
                  <Skeleton height={160} borderRadius={ui.groupRadius} />
                </View>
              ) : catalogo.isError ? (
                <ErrorState onRetry={() => catalogo.refetch()} />
              ) : grupos.length === 0 ? (
                <EmptyState icon="receipt-outline" title="Sin planes cargados" />
              ) : (
                <>
                  {grupos.map(([rol, planes]) => (
                    <Section
                      key={rol}
                      header={ROL_PLAN_LABEL[rol] ?? rol}
                      headerRight={<Text style={[ios.subhead, { color: c.textMuted }]}>{planes.length === 1 ? '1 plan' : `${planes.length} planes`}</Text>}
                    >
                      {planes.map((p) => <FilaPlan key={p.id} p={p} onEdit={() => setEditando(p)} />)}
                    </Section>
                  ))}
                  <Text style={[ios.footnote, s.pie, { color: c.textMuted }]}>
                    Tocá un plan para editar precio, límites y funciones. Apagado, no se ofrece a clientes nuevos.
                  </Text>
                </>
              )
            ) : (
              <>
                <View style={[s.buscador, { backgroundColor: c.surfaceAlt }]}>
                  <Search size={18} color={c.textMuted} strokeWidth={2.2} />
                  <TextInput
                    style={[ios.body, { flex: 1, color: c.text, height: '100%' }]}
                    value={busqueda}
                    onChangeText={setBusqueda}
                    placeholder="Buscar por nombre o correo"
                    placeholderTextColor={c.textFaint}
                    selectionColor={c.brand}
                    autoCapitalize="none"
                    autoCorrect={false}
                    accessibilityLabel="Buscar usuarios"
                  />
                  {busqueda ? (
                    <Pressable onPress={() => setBusqueda('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Limpiar búsqueda">
                      <XCircle size={17} color={c.textMuted} strokeWidth={2.2} />
                    </Pressable>
                  ) : null}
                </View>
                {usuarios.isLoading ? (
                  <View style={{ paddingHorizontal: ui.inset, marginTop: 20 }}><Skeleton height={260} borderRadius={ui.groupRadius} /></View>
                ) : usuarios.isError ? (
                  <ErrorState onRetry={() => usuarios.refetch()} />
                ) : filtrados.length === 0 ? (
                  <EmptyState icon="people-outline" title={busqueda ? 'Sin resultados' : 'Sin usuarios'} />
                ) : (
                  <Section
                    header="Plan Pro manual"
                    separatorIndent={16 + 52 + 12}
                    footer="Activá o revocá el plan Pro de propietarios y establecimientos."
                  >
                    {filtrados.map((u) => (
                      <FilaUsuario key={u.id} u={u} onActivate={activar} onRevoke={revocar} pending={setPlan.isPending} />
                    ))}
                  </Section>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>
      <EditarPlanSheet plan={editando} onClose={() => setEditando(null)} />
    </>
  );
}

const s = StyleSheet.create({
  seg: { marginHorizontal: ui.inset, marginTop: 4 },
  plan: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, minHeight: ui.rowMinSub },
  planTop: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  pie: { paddingHorizontal: 36, marginTop: 8 },
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, paddingHorizontal: 12, borderRadius: 999,
    marginHorizontal: ui.inset, marginTop: 16,
  },
});
