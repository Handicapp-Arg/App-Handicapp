import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useState, useMemo } from 'react';
import { Search } from 'lucide-react-native';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useAdminPlanUsers, useAdminSetPlan, type AdminPlanUser } from '../../../hooks/use-plan';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { ActionSheet } from '../../../components/ActionSheet';
import { EmptyState } from '../../../components/EmptyState';
import { Skeleton } from '../../../components/Skeleton';
import { Section, Row, Button, Pill, ios, ui } from '../../../components/ui';
import { fechaHumana } from '../../../lib/fechas';
import { Proximamente } from '../../../components/Proximamente';

const ROLE_LABELS: Record<string, string> = {
  propietario: 'Propietario',
  establecimiento: 'Establecimiento',
  veterinario: 'Veterinario',
  admin: 'Administrador',
};

const MONTHS_OPTIONS = [
  { label: '1 mes', value: 1 },
  { label: '3 meses', value: 3 },
  { label: '6 meses', value: 6 },
  { label: '12 meses', value: 12 },
];

/** Un usuario = un grupo: datos, duración (si es Gratis) y la acción. */
function AdminUserGroup({ u, onActivate, onRevoke, isPending }: {
  u: AdminPlanUser;
  onActivate: (userId: string, months: number) => void;
  onRevoke: (userId: string) => void;
  isPending: boolean;
}) {
  const { c } = useTheme();
  const [months, setMonths] = useState(1);
  const [showMonths, setShowMonths] = useState(false);
  const isPro = u.plan === 'pro';
  const expiresStr = u.plan_expires_at ? fechaHumana(u.plan_expires_at) : null;

  return (
    <Section style={{ marginTop: 12 }}>
      <Row
        title={u.name}
        subtitle={`${u.email}\n${ROLE_LABELS[u.role] ?? u.role} · ${u.horse_count} caballos`}
        titleStyle={{ fontWeight: '600' }}
        right={<Pill label={isPro ? 'Pro' : 'Gratis'} color={isPro ? c.goldText : undefined} bg={isPro ? c.goldSoft : undefined} />}
      />
      {isPro && expiresStr ? <Row title="Vence" value={expiresStr} /> : null}
      {!isPro ? (
        <Row
          title="Duración"
          value={MONTHS_OPTIONS.find((o) => o.value === months)?.label}
          chevron
          onPress={() => setShowMonths(true)}
        />
      ) : null}
      <View style={s.accion}>
        {isPro ? (
          <Button
            title="Revocar Pro"
            kind="gray"
            small
            disabled={isPending}
            onPress={() => Alert.alert('Revocar Pro', `¿Querés quitar el plan Pro a ${u.name}?`, [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Revocar', style: 'destructive', onPress: () => onRevoke(u.id) },
            ])}
          />
        ) : (
          <Button title="Activar Pro" small loading={isPending} onPress={() => onActivate(u.id, months)} />
        )}
      </View>
      {!isPro ? (
        <ActionSheet
          visible={showMonths}
          onClose={() => setShowMonths(false)}
          title="Duración del plan Pro"
          acciones={MONTHS_OPTIONS.map((opt) => ({
            label: months === opt.value ? `${opt.label} (elegido)` : opt.label,
            onPress: () => setMonths(opt.value),
          }))}
        />
      ) : null}
    </Section>
  );
}

// Hoy no tiene puerta en el móvil: el superadmin es solo web (ADR 0001).
// La pantalla se conserva, pero la ruta muestra Proximamente.
export default function PlanesAdminScreen() {
  return <Proximamente texto="No disponible en la app." />;
}

export function PlanesAdminScreenMovil() {
  const { c } = useTheme();
  const st = useMemo(() => makeStyles(c), [c]);
  const { data: adminUsers, isLoading: loadingAdminUsers } = useAdminPlanUsers(true);
  const setPlan = useAdminSetPlan();
  const [adminSearch, setAdminSearch] = useState('');

  const filteredAdminUsers = adminUsers?.filter((u) =>
    adminSearch
      ? u.name.toLowerCase().includes(adminSearch.toLowerCase()) ||
        u.email.toLowerCase().includes(adminSearch.toLowerCase())
      : true,
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
    >
      <ScreenHeader title="Gestión de planes" />
      <Text style={[ios.subhead, st.intro]}>Activá o revocá el plan Pro para propietarios y establecimientos.</Text>

      <View style={st.buscador}>
        <Search size={17} color={c.textMuted} strokeWidth={2.2} />
        <TextInput
          style={[ios.body, { flex: 1, color: c.text, paddingVertical: 8 }]}
          value={adminSearch}
          onChangeText={setAdminSearch}
          placeholder="Buscar por nombre o email"
          placeholderTextColor={c.textFaint}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Buscar usuarios"
        />
      </View>

      {loadingAdminUsers ? (
        <Section>
          {Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={st.esqueleto}>
              <Skeleton height={16} width="55%" />
              <Skeleton height={13} width="75%" />
            </View>
          ))}
        </Section>
      ) : !filteredAdminUsers?.length ? (
        <EmptyState
          icon="people-outline"
          title={adminSearch ? 'Sin resultados' : 'Sin usuarios'}
          message={adminSearch ? `No encontramos usuarios para "${adminSearch}".` : 'No hay usuarios registrados.'}
        />
      ) : (
        filteredAdminUsers.map((u) => (
          <AdminUserGroup
            key={u.id}
            u={u}
            onActivate={(userId, months) => setPlan.mutate({ userId, plan: 'pro', months })}
            onRevoke={(userId) => setPlan.mutate({ userId, plan: 'free' })}
            isPending={setPlan.isPending}
          />
        ))
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  accion: { paddingHorizontal: 16, paddingVertical: 12, alignItems: 'flex-start' },
});

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  intro: { color: c.textMuted, paddingHorizontal: 20, marginTop: 8 },
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: ui.inset, marginTop: 14, paddingHorizontal: 12,
    backgroundColor: c.surfaceAlt, borderRadius: 12, minHeight: 40,
  },
  esqueleto: { gap: 6, paddingHorizontal: 16, paddingVertical: 14 },
});
