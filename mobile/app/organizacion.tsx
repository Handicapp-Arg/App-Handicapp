import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Share, Pressable, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy, Crown, Home, Mail, Plus, Share as ShareIcon, UserPlus, UserMinus, X, Users } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import {
  useMyOrganizations, useOrganization, useOrgInvitations, useUpdateOrganization,
  useCreateInvitation, useCancelInvitation, useRemoveMember,
  useJoinRequests, useApproveJoinRequest, useRejectJoinRequest,
  ROLE_LABELS, PLAN_LABELS, type OrgRole, type JoinRequest, type OrgMember,
} from '../hooks/use-organizations';
import { useAuth } from '../lib/auth';
import { useToast } from '../components/Toast';
import { ScreenHeader } from '../components/ScreenHeader';
import { Routes, nav } from '../lib/routes';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ListRowSkeleton } from '../components/Skeleton';
import { FormSheet } from '../components/FormSheet';
import { SwipeableRow } from '../components/SwipeableRow';
import { ActionSheet } from '../components/ActionSheet';
import { Avatar } from '../components/Avatar';
import { Section, Row, Separator, Button, IconTile, Pill, ProgressBar, HorseGlyph, Segmented, ios, ui } from '../components/ui';
import { CampoFila, OpcionFila, Grupo } from '../components/gestion/Campos';
import { fechaCorta } from '../components/gestion/fechas';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { fechaHumana } from '../lib/fechas';
import {
  consultarRenspaEnSenasa, errorRenspa, limpiarRenspa, renspaParaGuardar,
} from '../lib/identificacion';
import { mensajeDelServidor } from '../lib/errores';
import { usePlanStatus, cobrosActivos } from '../hooks/use-plan';
import { SoloParaRol } from '../components/SoloParaRol';

/**
 * Tipo de establecimiento (docs/HARAS.md): caballeriza o haras. Un haras suma
 * Reproducción. Lo cambia el admin; cambiarlo no borra nada.
 */
function TipoSection({ orgId, tipo, editable }: { orgId: string; tipo: 'caballeriza' | 'haras'; editable: boolean }) {
  const toast = useToast();
  const update = useUpdateOrganization(orgId);
  const aplicar = (v: 'caballeriza' | 'haras') => {
    update.mutate({ org_type: v }, {
      onSuccess: () => { haptic.success(); toast.success(v === 'haras' ? 'Ahora es un haras' : 'Ahora es una caballeriza'); },
      onError: (err) => { haptic.error(); toast.error(mensajeDelServidor(err, 'No se pudo cambiar el tipo.')); },
    });
  };
  // Cambia lo que ve todo el equipo (suma o saca Reproducción): se confirma antes.
  const cambiar = (v: 'caballeriza' | 'haras') => {
    if (v === tipo) return;
    Alert.alert(
      v === 'haras' ? '¿Pasar a haras?' : '¿Pasar a caballeriza?',
      v === 'haras'
        ? 'Se suma Reproducción para todo el equipo. No se borra nada.'
        : 'Reproducción deja de verse para todo el equipo. No se borra nada: si volvés a haras, está todo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: v === 'haras' ? 'Pasar a haras' : 'Pasar a caballeriza', onPress: () => aplicar(v) },
      ],
    );
  };
  if (!editable) {
    return (
      <Section header="Tipo">
        <Row title={tipo === 'haras' ? 'Haras' : 'Caballeriza'} />
      </Section>
    );
  }
  return (
    <Section
      header="Tipo"
      footer={tipo === 'haras'
        ? 'Como haras tenés Reproducción: plantel, servicios, controles y partos.'
        : 'Si criás caballos, pasá a haras para sumar Reproducción. No se borra nada.'}
    >
      <View style={{ padding: 12 }}>
        <Segmented
          options={[{ value: 'caballeriza', label: 'Caballeriza' }, { value: 'haras', label: 'Haras' }] as const}
          value={tipo}
          onChange={(v) => cambiar(v as 'caballeriza' | 'haras')}
        />
      </View>
    </Section>
  );
}

/** RENSPA de la caballeriza: lo ven todos, lo edita el admin. */
function RenspaSection({ orgId, renspa, editable }: { orgId: string; renspa: string | null; editable: boolean }) {
  const { c } = useTheme();
  const toast = useToast();
  const update = useUpdateOrganization(orgId);
  const [abierta, setAbierta] = useState(false);
  const [valor, setValor] = useState('');
  const error = errorRenspa(valor);

  const guardar = async () => {
    if (error) { haptic.error(); return; }
    try {
      await update.mutateAsync({ renspa: renspaParaGuardar(valor) });
      haptic.success();
      toast.success('RENSPA guardado');
      setAbierta(false);
    } catch (err) {
      haptic.error();
      toast.error(mensajeDelServidor(err, 'No se pudo guardar el RENSPA.'));
    }
  };

  return (
    <>
      <Section
        header="Establecimiento"
        footer="Vale para los caballos sin RENSPA propio."
      >
        <Row
          title="RENSPA"
          subtitle={renspa ?? 'Sin cargar'}
          right={(
            <Button
              small
              kind="secondary"
              title="Consultar en SENASA"
              onPress={() => { consultarRenspaEnSenasa(renspa).catch(() => toast.error('No se pudo abrir SENASA.')); }}
            />
          )}
        />
        {editable ? (
          <Row title={renspa ? 'Editar RENSPA' : 'Cargar RENSPA'} tinted onPress={() => { setValor(renspa ?? ''); setAbierta(true); }} />
        ) : null}
      </Section>
      <FormSheet
        visible={abierta}
        onClose={() => setAbierta(false)}
        title="RENSPA del establecimiento"
        footer={<Button title="Guardar" onPress={guardar} loading={update.isPending} disabled={!!error} style={{ flex: 1 }} />}
      >
        <Grupo>
          <CampoFila
            label="RENSPA"
            value={valor}
            onChangeText={(v) => setValor(limpiarRenspa(v))}
            placeholder="NN.NNN.N.NNNNN/NN"
            keyboardType="numbers-and-punctuation"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={guardar}
          />
        </Grupo>
        <Text style={[ios.footnote, { color: error ? c.danger : c.textMuted, paddingHorizontal: 4, marginTop: 8 }]}>
          {error ?? 'Formato de SENASA: NN.NNN.N.NNNNN/NN. Podés pegarlo con o sin puntos.'}
        </Text>
      </FormSheet>
    </>
  );
}

// Descripciones de rol unificadas con la web (fuente de verdad: ROLE_OPTIONS de organizacion/page.tsx).
// Sin «staff»: es el rol viejo (entra como establecimiento propio); para el
// personal está Encargado. El backend lo sigue aceptando para los miembros que ya lo tienen.
const ROLE_OPTIONS: { value: OrgRole; label: string; desc: string }[] = [
  { value: 'owner_role', label: 'Propietario',    desc: 'Solo ve los caballos de su propiedad' },
  { value: 'vet',        label: 'Veterinario',    desc: 'Solo ve los caballos que tenga asignados' },
  { value: 'encargado',  label: 'Encargado',      desc: 'Caballos, eventos y agenda (sin facturación ni plan)' },
  { value: 'jinete',     label: 'Jinete',         desc: 'Caballos asignados y entrenamientos' },
  { value: 'peon',       label: 'Peón',           desc: 'Tareas de campo sobre caballos asignados' },
  { value: 'admin',      label: 'Administrador',  desc: 'Control total sobre la caballeriza' },
];

// Roles al aprobar una solicitud de ingreso: los operativos más propietario y
// veterinario, que también piden entrar con el código (sin admin).
const JOIN_ROLE_OPTIONS = ROLE_OPTIONS.filter((r) => ['owner_role', 'vet', 'encargado', 'jinete', 'peon'].includes(r.value));

/** Rol en la caballeriza que corresponde a la cuenta de quien pide entrar, si tiene uno propio. */
const ROL_SUGERIDO: Record<string, OrgRole> = {
  propietario: 'owner_role',
  veterinario: 'vet',
  encargado: 'encargado',
  jinete: 'jinete',
  peon: 'peon',
};

function getInviteUrl(token: string): string {
  const base = (process.env.EXPO_PUBLIC_WEB_URL ?? process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.handicapp.com.ar').replace(/\/$/, '');
  return `${base}/invitacion/${token}`;
}

function InviteModal({ visible, orgId, onClose }: { visible: boolean; orgId: string; onClose: () => void }) {
  const create = useCreateInvitation(orgId);
  const toast = useToast();
  const [email, setEmail] = useState('');
  // Sin rol marcado de entrada: quien invita lo elige.
  const [role, setRole] = useState<OrgRole | null>(null);

  // La hoja no se destruye al cerrarse, así que el formulario se limpia al abrir.
  useEffect(() => {
    if (!visible) return;
    setEmail('');
    setRole(null);
  }, [visible]);

  const handleSubmit = async () => {
    if (!email.trim() || !role) return;
    let inv;
    try {
      inv = await create.mutateAsync({ email: email.trim().toLowerCase(), role_in_org: role });
    } catch {
      haptic.error();
      toast.error('No se pudo crear la invitación');
      return;
    }
    haptic.success();
    const link = getInviteUrl(inv.token);
    onClose();
    const message = `Te invito a HandicApp: ${link}`;
    try {
      const result = await Share.share({ message });
      if (result.action === Share.dismissedAction) {
        await Clipboard.setStringAsync(link);
        toast.success('Invitación creada, link copiado');
      }
    } catch {
      await Clipboard.setStringAsync(link);
      toast.success('Invitación creada, link copiado');
    }
  };

  const puedeEnviar = email.trim().length > 0 && !!role && !create.isPending;

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Invitar miembro"
      footer={<Button title="Generar invitación" onPress={handleSubmit} disabled={!puedeEnviar} loading={create.isPending} style={{ flex: 1 }} />}
    >
      <Grupo>
        <CampoFila
          label="Email"
          labelWidth={72}
          value={email}
          onChangeText={setEmail}
          placeholder="nombre@email.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="emailAddress"
        />
      </Grupo>
      <RolPicker opciones={ROLE_OPTIONS} value={role} onChange={setRole} />
    </FormSheet>
  );
}

function RolPicker({ opciones, value, onChange }: {
  opciones: { value: OrgRole; label: string; desc: string }[]; value: OrgRole | null; onChange: (r: OrgRole) => void;
}) {
  const { c } = useTheme();
  return (
    <View>
      <Text style={[ios.subhead, { color: c.text, fontWeight: '600', paddingLeft: 20, marginBottom: 8 }]}>Rol</Text>
      <Grupo>
        {opciones.map((opt, i) => (
          <View key={opt.value}>
            {i > 0 ? <Separator /> : null}
            <OpcionFila title={opt.label} subtitle={opt.desc} selected={value === opt.value} onPress={() => onChange(opt.value)} />
          </View>
        ))}
      </Grupo>
    </View>
  );
}

function ApproveJoinModal({
  visible, request, onClose, onConfirm, pending,
}: { visible: boolean; request: JoinRequest | null; onClose: () => void; onConfirm: (role: OrgRole) => void; pending: boolean }) {
  const { c } = useTheme();
  // Nada marcado salvo que la cuenta ya tenga un rol propio (propietario, veterinario…).
  const [role, setRole] = useState<OrgRole | null>(null);
  // La hoja no se destruye al cerrarse: durante la animación de salida seguimos
  // mostrando la última solicitud (evita que el texto desaparezca de golpe).
  const [displayRequest, setDisplayRequest] = useState<JoinRequest | null>(request);

  useEffect(() => {
    if (!visible) return;
    setRole(request ? ROL_SUGERIDO[request.requester.role] ?? null : null);
    setDisplayRequest(request);
  }, [visible, request]);

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Aprobar ingreso"
      footer={<Button title="Aprobar" onPress={() => { if (role) onConfirm(role); }} disabled={!role} loading={pending} style={{ flex: 1 }} />}
    >
      <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 4 }]}>
        Elegí el rol de <Text style={{ fontWeight: '600', color: c.text }}>{displayRequest?.requester.name}</Text>
      </Text>
      <RolPicker opciones={JOIN_ROLE_OPTIONS} value={role} onChange={setRole} />
    </FormSheet>
  );
}

export default function OrganizacionScreen() {
  return <SoloParaRol seccion="organizacion"><OrganizacionPantalla /></SoloParaRol>;
}

function OrganizacionPantalla() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  // Con los cobros apagados (v1) no se muestra el plan ni el tope de caballos.
  const conPlanes = cobrosActivos(usePlanStatus().data);
  const { c } = useTheme();
  const toast = useToast();
  const { data: myOrgs, isLoading: loadingOrgs, isError: errorOrgs, refetch: refetchOrgs } = useMyOrganizations();
  const orgId = myOrgs?.[0]?.id ?? null;
  const { data: org, isLoading: loadingOrg, isError: errorOrg, refetch: refetchOrg } = useOrganization(orgId);
  const { data: invitations, refetch: refetchInvs } = useOrgInvitations(orgId);
  const cancelInv = useCancelInvitation(orgId ?? '');
  const removeMember = useRemoveMember(orgId ?? '');
  const { data: joinRequests, refetch: refetchJoins } = useJoinRequests(orgId);
  const approveJoin = useApproveJoinRequest(orgId ?? '');
  const rejectJoin = useRejectJoinRequest(orgId ?? '');
  const [showInvite, setShowInvite] = useState(false);
  const [approveTarget, setApproveTarget] = useState<JoinRequest | null>(null);
  const [menuMiembro, setMenuMiembro] = useState<OrgMember | null>(null);

  const myMember = org?.members.find((m) => m.user_id === user?.id);
  const isAdmin = myMember?.role_in_org === 'admin' || (org && org.owner_id === user?.id);
  const pendingJoins = (joinRequests ?? []).filter((r) => r.status === 'pending');

  const abrirInvitar = () => { haptic.light(); setShowInvite(true); };

  // Tirar para actualizar: miembros, invitaciones y pedidos de ingreso.
  const [tirando, setTirando] = useState(false);
  const alTirar = () => {
    setTirando(true);
    void Promise.allSettled([refetchOrgs(), refetchOrg(), refetchInvs(), refetchJoins()])
      .finally(() => setTirando(false));
  };

  const header = (
    <ScreenHeader
      title={org?.org_type === 'haras' ? 'Haras' : 'Caballeriza'}
      backTo={Routes.mas}
      right={isAdmin ? (
        <Pressable onPress={abrirInvitar} hitSlop={10} accessibilityRole="button" accessibilityLabel="Invitar miembro">
          <UserPlus size={22} color={c.brand} strokeWidth={2.2} />
        </Pressable>
      ) : undefined}
    />
  );

  if (loadingOrgs || loadingOrg) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }}>
        {header}
        <View style={{ padding: ui.inset, gap: 8 }}>
          {Array.from({ length: 6 }).map((_, i) => <ListRowSkeleton key={i} />)}
        </View>
      </ScrollView>
    );
  }

  if (errorOrgs || errorOrg) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1 }}>
        {header}
        <ErrorState onRetry={() => { refetchOrgs(); refetchOrg(); }} />
      </ScrollView>
    );
  }

  if (!org) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1 }}>
        {header}
        <EmptyState
          icon={Users}
          title="No sos parte de una caballeriza"
          message="Si te pasaron un código, pedí el ingreso con él."
          actionLabel="Unirme con un código"
          onAction={() => { haptic.light(); nav.push(router, Routes.unirme); }}
        />
      </ScrollView>
    );
  }

  const horseLimit = conPlanes ? org.horse_limit : null;
  const pct = horseLimit ? Math.min(org.horse_count / horseLimit, 1) : 0;
  const ownerEmail = org.members.find((m) => m.user_id === org.owner_id)?.user.email;

  const quitar = (m: OrgMember) => {
    Alert.alert('Quitar miembro', `¿Quitar a ${m.user.name} de la caballeriza?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive', onPress: () => {
          removeMember.mutate(m.id, {
            onSuccess: () => haptic.success(),
            onError: () => { haptic.error(); toast.error('No se pudo quitar al miembro'); },
          });
        },
      },
    ]);
  };

  const rechazar = (req: JoinRequest) => {
    Alert.alert('Rechazar solicitud', `¿Rechazar el ingreso de ${req.requester.name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Rechazar', style: 'destructive', onPress: () => {
          haptic.light();
          rejectJoin.mutate(req.id, {
            onSuccess: () => toast.info('Solicitud rechazada'),
            onError: () => toast.error('No se pudo rechazar'),
          });
        },
      },
    ]);
  };

  const compartirCodigo = async () => {
    haptic.light();
    await Share.share({ message: `Unite a ${org.name} en HandicApp con el código: ${org.join_code}` });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={tirando} onRefresh={alTirar} tintColor={c.textMuted} />}
      >
        {header}

        {/* Identidad + plan (con cobros) + caballos */}
        <View style={[s.hero, { backgroundColor: c.surface }]}>
          <View style={s.heroTop}>
            <IconTile color={c.brand} size={76} radius={18}><Home size={36} color={c.onBrand} strokeWidth={2.2} /></IconTile>
            <Text style={[ios.title2, { color: c.text, marginTop: 12, textAlign: 'center' }]} numberOfLines={2}>{org.name}</Text>
            {ownerEmail ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]} numberOfLines={1}>{ownerEmail}</Text> : null}
          </View>
          <Separator />
          {conPlanes ? (
            <>
              <Row
                title="Plan"
                value={PLAN_LABELS[org.plan] ?? org.plan}
                left={<IconTile color={c.surfaceAlt}><Crown size={17} color={c.text} strokeWidth={2.2} /></IconTile>}
                chevron
                onPress={() => nav.push(router, Routes.miPlan)}
              />
              <Separator indent={58} />
            </>
          ) : null}
          <View style={s.cupo}>
            <View style={s.cupoTop}>
              <IconTile color={c.surfaceAlt}><HorseGlyph size={18} color={c.text} /></IconTile>
              <Text style={[ios.body, { color: c.text, flex: 1, marginLeft: 12 }]}>Caballos</Text>
              <Text style={[ios.body, { color: pct >= 1 ? c.danger : c.textMuted }]}>
                {horseLimit ? `${org.horse_count} de ${horseLimit}` : String(org.horse_count)}
              </Text>
            </View>
            {horseLimit ? (
              <ProgressBar value={pct} height={6} color={pct >= 1 ? c.sys.red : pct >= 0.8 ? c.sys.orange : c.brand} style={{ marginTop: 10, marginLeft: 42 }} />
            ) : null}
          </View>
        </View>

        {/* Solicitudes de ingreso */}
        {isAdmin && pendingJoins.length > 0 ? (
          <Section
            header={pendingJoins.length === 1 ? 'Solicitud de ingreso' : `Solicitudes de ingreso (${pendingJoins.length})`}
            footer="Al aprobar, elegís su rol."
          >
            {pendingJoins.map((req) => (
              <View key={req.id} style={s.solicitud}>
                <View style={s.solicitudTop}>
                  <Avatar name={req.requester.name} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[ios.headline, { color: c.text }]} numberOfLines={1}>{req.requester.name}</Text>
                    <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>{req.requester.email}</Text>
                  </View>
                  <Text style={[ios.subhead, { color: c.textMuted }]}>{fechaHumana(req.created_at)}</Text>
                </View>
                {req.message ? (
                  <Text style={[ios.subhead, { color: c.text, marginLeft: 48 }]} numberOfLines={3}>“{req.message}”</Text>
                ) : null}
                <View style={s.solicitudBtns}>
                  <Button title="Rechazar" kind="gray" small onPress={() => rechazar(req)} style={{ flex: 1 }} accessibilityLabel={`Rechazar a ${req.requester.name}`} />
                  <Button title="Aprobar" small onPress={() => setApproveTarget(req)} style={{ flex: 1 }} accessibilityLabel={`Aprobar a ${req.requester.name}`} />
                </View>
              </View>
            ))}
          </Section>
        ) : null}

        {/* Miembros */}
        <View style={s.tituloFila}>
          <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">Miembros</Text>
          <Text style={[ios.body, { color: c.textMuted }]}>{org.members.length}</Text>
        </View>
        <Section
          style={{ marginTop: 0 }}
          separatorIndent={64}
          footer={isAdmin && org.members.length > 1 ? 'Deslizá a la izquierda para quitar a alguien.' : undefined}
        >
          {[
            ...org.members.map((m) => {
              const esDuenio = m.user_id === org.owner_id;
              const soyYo = m.user_id === user?.id;
              const sePuedeQuitar = !!isAdmin && !esDuenio && !soyYo;
              const fila = (
                <Row
                  title={`${m.user.name}${soyYo ? ' (vos)' : ''}`}
                  subtitle={ROLE_LABELS[m.role_in_org]}
                  left={<Avatar name={m.user.name} avatarColor={m.user.avatar_color} size={36} />}
                  right={esDuenio ? <Pill label="Dueño" color={c.brand} bg={c.brandSoft} /> : undefined}
                  onPress={sePuedeQuitar ? () => setMenuMiembro(m) : undefined}
                  style={{ backgroundColor: c.surface }}
                  accessibilityLabel={`${m.user.name}, ${ROLE_LABELS[m.role_in_org]}`}
                />
              );
              return sePuedeQuitar ? (
                <SwipeableRow
                  key={m.id}
                  acciones={[{ label: 'Quitar', Icon: UserMinus, color: c.sys.red, onPress: () => quitar(m), accessibilityLabel: `Quitar a ${m.user.name}` }]}
                >
                  {fila}
                </SwipeableRow>
              ) : <View key={m.id}>{fila}</View>;
            }),
            ...(isAdmin ? [
              <Row
                key="__invitar"
                title="Invitar miembro"
                tinted
                left={<View style={[s.circulo, { backgroundColor: c.brandSoft }]}><Plus size={20} color={c.brand} strokeWidth={2.4} /></View>}
                onPress={abrirInvitar}
              />,
            ] : []),
          ]}
        </Section>

        {/* Invitaciones pendientes */}
        {invitations && invitations.length > 0 ? (
          <Section header={invitations.length === 1 ? 'Invitación pendiente' : 'Invitaciones pendientes'} separatorIndent={64}>
            {invitations.map((inv) => (
              <Row
                key={inv.id}
                title={inv.email}
                subtitle={`${ROLE_LABELS[inv.role_in_org]} · vence el ${fechaCorta(inv.expires_at)}`}
                left={<View style={[s.circulo, { backgroundColor: c.surfaceAlt }]}><Mail size={18} color={c.textMuted} strokeWidth={2.2} /></View>}
                right={
                  <View style={s.invBtns}>
                    <Pressable
                      onPress={() => { haptic.light(); Share.share({ message: `Te invito a HandicApp: ${getInviteUrl(inv.token)}` }); }}
                      style={[s.miniBtn, { backgroundColor: c.brandSoft }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Compartir invitación a ${inv.email}`}
                      hitSlop={6}
                    >
                      <ShareIcon size={16} color={c.brand} strokeWidth={2.4} />
                    </Pressable>
                    {isAdmin ? (
                      <Pressable
                        onPress={() => {
                          haptic.light();
                          cancelInv.mutate(inv.id, { onError: () => toast.error('No se pudo cancelar la invitación') });
                        }}
                        style={[s.miniBtn, { backgroundColor: c.surfaceAlt }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Cancelar invitación a ${inv.email}`}
                        hitSlop={6}
                      >
                        <X size={16} color={c.textMuted} strokeWidth={2.6} />
                      </Pressable>
                    ) : null}
                  </View>
                }
              />
            ))}
          </Section>
        ) : null}

        <TipoSection orgId={org.id} tipo={org.org_type ?? 'caballeriza'} editable={!!isAdmin} />

        <RenspaSection orgId={org.id} renspa={org.renspa ?? null} editable={!!isAdmin} />

        {/* Código de la caballeriza */}
        {isAdmin && org.join_code ? (
          <Section header="Código de la caballeriza" footer="Con este código piden entrar; vos aprobás.">
            <View style={s.codigo}>
              <Text style={[s.codigoTxt, { color: c.text }]} selectable accessibilityLabel={`Código ${org.join_code.split('').join(' ')}`}>
                {org.join_code}
              </Text>
              <Pressable
                onPress={async () => { await Clipboard.setStringAsync(org.join_code ?? ''); haptic.success(); toast.success('Código copiado'); }}
                style={[s.miniBtn, { backgroundColor: c.surfaceAlt }]}
                accessibilityRole="button"
                accessibilityLabel="Copiar código"
                hitSlop={6}
              >
                <Copy size={15} color={c.text} strokeWidth={2.2} />
              </Pressable>
              <Button
                title="Compartir"
                kind="secondary"
                small
                icon={<ShareIcon size={15} color={c.brand} strokeWidth={2.4} />}
                onPress={compartirCodigo}
                accessibilityLabel="Compartir código de la caballeriza"
              />
            </View>
          </Section>
        ) : null}
      </ScrollView>

      <InviteModal visible={showInvite} orgId={orgId ?? ''} onClose={() => setShowInvite(false)} />
      <ApproveJoinModal
        visible={!!approveTarget}
        request={approveTarget}
        pending={approveJoin.isPending}
        onClose={() => setApproveTarget(null)}
        onConfirm={(role) => {
          if (!approveTarget) return;
          approveJoin.mutate(
            { id: approveTarget.id, role_in_org: role },
            {
              onSuccess: () => { haptic.success(); toast.success('Solicitud aprobada'); setApproveTarget(null); },
              onError: () => { haptic.error(); toast.error('No se pudo aprobar'); },
            },
          );
        }}
      />
      <ActionSheet
        visible={!!menuMiembro}
        onClose={() => setMenuMiembro(null)}
        title={menuMiembro?.user.name}
        acciones={menuMiembro ? [{ label: 'Quitar de la caballeriza', Icon: UserMinus, destructiva: true, onPress: () => quitar(menuMiembro) }] : []}
      />
    </View>
  );
}

const s = StyleSheet.create({
  hero: { marginHorizontal: ui.inset, marginTop: 8, borderRadius: ui.groupRadius, overflow: 'hidden' },
  heroTop: { alignItems: 'center', paddingTop: 22, paddingBottom: 16, paddingHorizontal: 16 },
  cupo: { paddingHorizontal: 16, paddingVertical: 12, minHeight: ui.rowMin, justifyContent: 'center' },
  cupoTop: { flexDirection: 'row', alignItems: 'center' },
  solicitud: { padding: 16, gap: 10 },
  solicitudTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  solicitudBtns: { flexDirection: 'row', gap: 10 },
  tituloFila: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 28, marginBottom: 10 },
  circulo: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  invBtns: { flexDirection: 'row', gap: 8, marginLeft: 8 },
  miniBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  codigo: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, minHeight: 64 },
  codigoTxt: { flex: 1, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: 4, fontVariant: ['tabular-nums'] },
});
