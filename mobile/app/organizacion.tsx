import { useState, useMemo, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TextInput, ActivityIndicator,
  Alert, Share,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Share2, X, XCircle } from 'lucide-react-native';
import * as Clipboard from 'expo-clipboard';
import {
  useMyOrganizations, useOrganization, useOrgInvitations,
  useCreateInvitation, useCancelInvitation, useRemoveMember,
  useJoinRequests, useApproveJoinRequest, useRejectJoinRequest,
  ROLE_LABELS, PLAN_LABELS, type OrgRole, type JoinRequest,
} from '../hooks/use-organizations';
import { useAuth } from '../lib/auth';
import { useToast } from '../components/Toast';
import { ScreenHeader } from '../components/ScreenHeader';
import { Routes, nav } from '../lib/routes';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ListRowSkeleton } from '../components/Skeleton';
import { FormSheet } from '../components/FormSheet';
import { PressableScale } from '../components/PressableScale';
import { haptic } from '../lib/haptics';
import { colors } from '../lib/colors';
import { Avatar } from '../components/Avatar';
import { RoleBadge } from '../components/RoleBadge';
import { useTheme, type ThemeColors } from '../lib/theme';
import { space, text, radius, weight, touch } from '../styles/tokens';
import { makeCard } from '../styles/common';
import { fechaHumana } from '../lib/fechas';

// Descripciones de rol unificadas con la web (fuente de verdad: ROLE_OPTIONS de organizacion/page.tsx).
const ROLE_OPTIONS: { value: OrgRole; label: string; desc: string }[] = [
  { value: 'staff',      label: 'Staff',          desc: 'Cuidador / personal de la caballeriza — gestiona caballos y eventos' },
  { value: 'owner_role', label: 'Propietario',    desc: 'Solo ve los caballos de su propiedad' },
  { value: 'vet',        label: 'Veterinario',    desc: 'Solo ve los caballos a los que esté asignado' },
  { value: 'encargado',  label: 'Encargado',      desc: 'Brazo derecho — gestiona caballos, eventos y agenda (sin facturación ni plan)' },
  { value: 'jinete',     label: 'Jinete',         desc: 'Monta y entrena — ve caballos asignados y registra entrenamientos' },
  { value: 'peon',       label: 'Peón',           desc: 'Tareas de campo — registra tareas sobre caballos asignados' },
  { value: 'admin',      label: 'Administrador',  desc: 'Control total sobre la caballeriza' },
];

// Roles habilitados al aprobar una solicitud de ingreso (solo roles operativos, sin admin/propietario/staff).
const JOIN_ROLE_OPTIONS: { value: OrgRole; label: string; desc: string }[] = [
  { value: 'jinete',    label: 'Jinete',       desc: 'Monta y entrena — ve caballos asignados y registra entrenamientos' },
  { value: 'peon',      label: 'Peón',         desc: 'Tareas de campo — registra tareas sobre caballos asignados' },
  { value: 'encargado', label: 'Encargado',    desc: 'Brazo derecho — gestiona caballos, eventos y agenda (sin facturación ni plan)' },
  { value: 'vet',       label: 'Veterinario',  desc: 'Solo ve los caballos a los que esté asignado' },
];

function getInviteUrl(token: string): string {
  const base = (process.env.EXPO_PUBLIC_WEB_URL ?? process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.handicapp.com.ar').replace(/\/$/, '');
  return `${base}/invitacion/${token}`;
}

/**
 * Selector de rol compartido por las dos hojas (invitar y aprobar ingreso).
 * Se hunde apenas (0.98): es una fila que se elige, no un botón que se aprieta.
 */
function OpcionRol({ opt, activa, onPress, s }: { opt: { value: OrgRole; label: string; desc: string }; activa: boolean; onPress: () => void; s: Styles }) {
  return (
    <PressableScale
      scaleTo={0.98}
      style={[s.roleCard, activa && s.roleCardActive]}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: activa }}
      accessibilityLabel={opt.label}
    >
      <View style={[s.radio, activa && s.radioActive]}>
        {activa && <View style={s.radioDot} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[s.roleCardTitle, activa && s.roleCardTitleActive]}>{opt.label}</Text>
        <Text style={s.roleCardDesc}>{opt.desc}</Text>
      </View>
    </PressableScale>
  );
}

function InviteModal({ visible, orgId, onClose, c, s }: { visible: boolean; orgId: string; onClose: () => void; c: ThemeColors; s: Styles }) {
  const create = useCreateInvitation(orgId);
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<OrgRole>('staff');

  // La hoja ya no se destruye al cerrarse, así que el formulario se limpia al abrir.
  useEffect(() => {
    if (!visible) return;
    setEmail('');
    setRole('staff');
  }, [visible]);

  const handleSubmit = async () => {
    if (!email.trim()) return;
    const inv = await create.mutateAsync({ email: email.trim().toLowerCase(), role_in_org: role });
    haptic.success();
    const link = getInviteUrl(inv.token);
    onClose();
    const message = `Te invito a HandicApp: ${link}`;
    try {
      const result = await Share.share({ message });
      if (result.action === Share.dismissedAction) {
        await Clipboard.setStringAsync(link);
        toast.success('Invitación creada — link copiado');
      }
    } catch {
      await Clipboard.setStringAsync(link);
      toast.success('Invitación creada — link copiado');
    }
  };

  const puedeEnviar = email.trim().length > 0 && !create.isPending;

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Invitar miembro"
      footer={
        // Un solo CTA: la X de la hoja ya cancela.
        <PressableScale
          style={[s.btn, s.btnPrimary, { flex: 1 }, !puedeEnviar && s.disabled]}
          disabled={!puedeEnviar}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityLabel="Generar invitación"
        >
          {create.isPending ? <ActivityIndicator color={colors.white} size="small" /> : <Text style={s.btnPrimaryText}>Generar</Text>}
        </PressableScale>
      }
    >
      <TextInput
        style={s.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Email *, ej. ejemplo@email.com"
        placeholderTextColor={c.textFaint}
        keyboardType="email-address"
        autoCapitalize="none"
        textContentType="emailAddress"
      />

      <Text style={[s.fieldLabel, { marginTop: space[3] }]}>Rol</Text>
      <View style={{ gap: space[2] }}>
        {ROLE_OPTIONS.map((opt) => (
          <OpcionRol
            key={opt.value}
            opt={opt}
            activa={role === opt.value}
            onPress={() => { haptic.selection(); setRole(opt.value); }}
            s={s}
          />
        ))}
      </View>
    </FormSheet>
  );
}

function ApproveJoinModal({
  visible, request, onClose, onConfirm, pending, c, s,
}: { visible: boolean; request: JoinRequest | null; onClose: () => void; onConfirm: (role: OrgRole) => void; pending: boolean; c: ThemeColors; s: Styles }) {
  const [role, setRole] = useState<OrgRole>('jinete');
  // La hoja no se destruye al cerrarse: durante la animación de salida seguimos
  // mostrando la última solicitud (evita que el texto desaparezca de golpe).
  const [displayRequest, setDisplayRequest] = useState<JoinRequest | null>(request);

  useEffect(() => {
    if (!visible) return;
    setRole('jinete');
    setDisplayRequest(request);
  }, [visible, request]);

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Aprobar ingreso"
      footer={
        // Un solo CTA: la X de la hoja ya cancela.
        <PressableScale
          style={[s.btn, s.btnPrimary, { flex: 1 }, pending && s.disabled]}
          disabled={pending}
          onPress={() => onConfirm(role)}
          accessibilityRole="button"
          accessibilityLabel="Aprobar ingreso"
        >
          {pending ? <ActivityIndicator color={colors.white} size="small" /> : <Text style={s.btnPrimaryText}>Aprobar</Text>}
        </PressableScale>
      }
    >
      <Text style={{ fontSize: text.sm, color: c.textMuted, marginBottom: space[1] }}>
        Asigná un rol a <Text style={{ fontWeight: weight.bold, color: c.text }}>{displayRequest?.requester.name}</Text>
      </Text>
      <View style={{ gap: space[2] }}>
        {JOIN_ROLE_OPTIONS.map((opt) => (
          <OpcionRol
            key={opt.value}
            opt={opt}
            activa={role === opt.value}
            onPress={() => { haptic.selection(); setRole(opt.value); }}
            s={s}
          />
        ))}
      </View>
    </FormSheet>
  );
}

export default function OrganizacionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const s = useMemo(() => makeStyles(c), [c]);
  const { data: myOrgs, isLoading: loadingOrgs, isError: errorOrgs, refetch: refetchOrgs } = useMyOrganizations();
  const orgId = myOrgs?.[0]?.id ?? null;
  const { data: org, isLoading: loadingOrg, isError: errorOrg, refetch: refetchOrg } = useOrganization(orgId);
  const { data: invitations } = useOrgInvitations(orgId);
  const cancelInv = useCancelInvitation(orgId ?? '');
  const removeMember = useRemoveMember(orgId ?? '');
  const { data: joinRequests } = useJoinRequests(orgId);
  const approveJoin = useApproveJoinRequest(orgId ?? '');
  const rejectJoin = useRejectJoinRequest(orgId ?? '');
  const [showInvite, setShowInvite] = useState(false);
  const [approveTarget, setApproveTarget] = useState<JoinRequest | null>(null);

  const myMember = org?.members.find((m) => m.user_id === user?.id);
  const isAdmin = myMember?.role_in_org === 'admin' || (org && org.owner_id === user?.id);
  const pendingJoins = (joinRequests ?? []).filter((r) => r.status === 'pending');

  if (loadingOrgs || loadingOrg) {
    return (
      <View style={s.root}>
        <ScreenHeader title="Caballeriza" showBack backTo={Routes.mas} />
        <View style={{ padding: space[4], gap: space[2] }}>
          {Array.from({ length: 6 }).map((_, i) => <ListRowSkeleton key={i} />)}
        </View>
      </View>
    );
  }

  if (errorOrgs || errorOrg) {
    return (
      <View style={s.root}>
        <ScreenHeader title="Caballeriza" showBack backTo={Routes.mas} />
        <ErrorState onRetry={() => { refetchOrgs(); refetchOrg(); }} />
      </View>
    );
  }

  if (!org) {
    return (
      <View style={s.root}>
        <ScreenHeader title="Caballeriza" showBack backTo={Routes.mas} />
        <EmptyState
          icon="business-outline"
          title="No pertenecés a ninguna caballeriza"
          message="Las caballerizas permiten centralizar el plan, los miembros y los caballos. Si te compartieron un código, unite para pedir el ingreso."
          actionLabel="Unirme con un código"
          onAction={() => { haptic.medium(); nav.push(router, Routes.unirme); }}
        />
      </View>
    );
  }

  const horseLimit = org.horse_limit;
  const pct = horseLimit ? Math.min((org.horse_count / horseLimit) * 100, 100) : 0;

  return (
    <View style={s.root}>
      <ScreenHeader title="Caballeriza" showBack backTo={Routes.mas} />

      {/* Fuera de (tabs) no hay barra que reserve el pie: el inset va a mano. */}
      <ScrollView
        contentContainerStyle={{ padding: space[4], paddingBottom: insets.bottom + space[6], gap: space[6] }}
        showsVerticalScrollIndicator={false}
      >
        {/* Info de la caballeriza — vive directo sobre el fondo, sin envoltorio */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' }}>
            <Text style={s.orgName}>{org.name}</Text>
            <View style={[s.badge, org.plan === 'free' ? s.badgeGray : s.badgeGold]}>
              <Text style={[s.badgeText, org.plan === 'free' ? s.badgeTextGray : s.badgeTextGold]}>
                {PLAN_LABELS[org.plan]}
              </Text>
            </View>
          </View>
          {horseLimit && (
            <View style={{ marginTop: space[3], gap: space[2] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: text.xs, color: c.textMuted }}>
                  {org.horse_count} de {horseLimit} caballos
                </Text>
                <Text style={{ fontSize: text.xs, fontWeight: weight.semibold, color: pct >= 80 ? c.warning : c.textMuted }}>
                  {Math.round(pct)}%
                </Text>
              </View>
              <View style={s.progressTrack}>
                <View style={[s.progressFill, {
                  width: `${pct}%` as any,
                  backgroundColor: pct >= 100 ? c.danger : pct >= 80 ? c.warning : c.brand,
                }]} />
              </View>
            </View>
          )}
        </View>

        {/* Código de invitación — dato copiable autónomo: conserva superficie */}
        {isAdmin && org.join_code && (
          <View style={{ gap: space[2] }}>
            <Text style={s.sectionLabel}>Código de invitación</Text>
            <View style={s.codeBlock}>
              <Text style={s.codeValue}>{org.join_code}</Text>
              <PressableScale
                style={s.codeBtn}
                onPress={async () => {
                  haptic.light();
                  await Share.share({ message: `Unite a ${org.name} en HandicApp con el código: ${org.join_code}` });
                }}
                accessibilityRole="button"
                accessibilityLabel="Compartir código de invitación"
              >
                <Share2 size={15} color={c.brand} strokeWidth={2.2} />
                <Text style={s.codeBtnText}>Compartir</Text>
              </PressableScale>
            </View>
          </View>
        )}

        {/* Invitaciones pendientes — filas planas sobre el fondo */}
        {invitations && invitations.length > 0 && (
          <View style={{ gap: space[2] }}>
            <Text style={s.sectionLabel}>Invitaciones pendientes ({invitations.length})</Text>
            <View>
              {invitations.map((inv, index) => (
                <Animated.View
                  key={inv.id}
                  entering={FadeInDown.duration(320).delay(Math.min(index, 8) * 45)}
                  style={[s.invRow, index > 0 && s.rowDivider]}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.invEmail} numberOfLines={1}>{inv.email}</Text>
                    <Text style={s.invMeta} numberOfLines={1}>{ROLE_LABELS[inv.role_in_org]} · expira {fechaHumana(inv.expires_at)}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: space[1] }}>
                    <PressableScale
                      onPress={() => Share.share({ message: `Te invito a HandicApp: ${getInviteUrl(inv.token)}` })}
                      style={s.invBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Compartir invitación"
                      hitSlop={8}
                    >
                      <Share2 size={14} color={c.brand} strokeWidth={2} />
                    </PressableScale>
                    {isAdmin && (
                      <PressableScale
                        onPress={() => cancelInv.mutate(inv.id)}
                        style={s.invBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Cancelar invitación"
                        hitSlop={8}
                      >
                        <X size={16} color={c.danger} strokeWidth={2} />
                      </PressableScale>
                    )}
                  </View>
                </Animated.View>
              ))}
            </View>
          </View>
        )}

        {/* Solicitudes de ingreso — filas expandidas: info + acciones en la misma fila, sin envoltorio */}
        {isAdmin && pendingJoins.length > 0 && (
          <View style={{ gap: space[2] }}>
            <Text style={s.sectionLabel}>Solicitudes de ingreso ({pendingJoins.length})</Text>
            <View>
              {pendingJoins.map((req, index) => (
                <Animated.View
                  key={req.id}
                  entering={FadeInDown.duration(320).delay(Math.min(index, 8) * 45)}
                  style={[s.joinRow, index > 0 && s.rowDivider]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
                    <Avatar name={req.requester.name} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={s.memberName} numberOfLines={1}>{req.requester.name}</Text>
                      <Text style={s.memberEmail} numberOfLines={1}>{req.requester.email}</Text>
                    </View>
                  </View>
                  {req.message ? <Text style={s.joinMessage} numberOfLines={3}>“{req.message}”</Text> : null}
                  <View style={{ flexDirection: 'row', gap: space[2], marginTop: space[1] }}>
                    <PressableScale
                      style={[s.btn, s.btnSecondary, { flex: 1 }]}
                      onPress={() => {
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
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Rechazar a ${req.requester.name}`}
                    >
                      <Text style={s.btnSecondaryText}>Rechazar</Text>
                    </PressableScale>
                    <PressableScale
                      style={[s.btn, s.btnPrimary, { flex: 1 }]}
                      onPress={() => { haptic.medium(); setApproveTarget(req); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Aprobar a ${req.requester.name}`}
                    >
                      <Text style={s.btnPrimaryText}>Aprobar</Text>
                    </PressableScale>
                  </View>
                </Animated.View>
              ))}
            </View>
          </View>
        )}

        {/* Miembros — filas planas, patrón de "Más" */}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space[2] }}>
            <Text style={s.sectionLabel}>Miembros ({org.members.length})</Text>
            {isAdmin && (
              <PressableScale
                style={s.inviteBtn}
                onPress={() => { haptic.medium(); setShowInvite(true); }}
                accessibilityRole="button"
                accessibilityLabel="Invitar miembro"
              >
                <Text style={s.inviteBtnText}>+ Invitar</Text>
              </PressableScale>
            )}
          </View>

          <View>
            {org.members.map((m, index) => {
              const isOrgOwner = m.user_id === org.owner_id;
              return (
                <Animated.View
                  key={m.id}
                  entering={FadeInDown.duration(320).delay(Math.min(index, 8) * 45)}
                  style={[s.memberRow, index > 0 && s.rowDivider]}
                >
                  <Avatar name={m.user.name} avatarColor={m.user.avatar_color} size={36} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={s.memberName} numberOfLines={1}>
                      {m.user.name}
                      {m.user_id === user?.id && <Text style={s.vos}> (vos)</Text>}
                    </Text>
                    <Text style={s.memberEmail} numberOfLines={1}>{m.user.email}</Text>
                  </View>
                  {isOrgOwner ? (
                    <View style={[s.roleBadge, s.roleBadgeOwner]}>
                      <Text style={[s.roleBadgeText, s.roleBadgeTextOwner]}>Dueño</Text>
                    </View>
                  ) : (
                    <RoleBadge role={m.role_in_org} size="sm" />
                  )}
                  {isAdmin && !isOrgOwner && m.user_id !== user?.id && (
                    <PressableScale
                      onPress={() => {
                        Alert.alert('Quitar miembro', `¿Quitar a ${m.user.name} de la caballeriza?`, [
                          { text: 'Cancelar', style: 'cancel' },
                          {
                            text: 'Quitar', style: 'destructive', onPress: () => {
                              removeMember.mutate(m.id, { onError: () => toast.error('No se pudo quitar al miembro') });
                            },
                          },
                        ]);
                      }}
                      style={s.invBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Quitar a ${m.user.name}`}
                      hitSlop={8}
                    >
                      <XCircle size={18} color={c.textFaint} strokeWidth={2} />
                    </PressableScale>
                  )}
                </Animated.View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <InviteModal visible={showInvite} orgId={orgId ?? ''} onClose={() => setShowInvite(false)} c={c} s={s} />
      <ApproveJoinModal
        visible={!!approveTarget}
        request={approveTarget}
        pending={approveJoin.isPending}
        onClose={() => setApproveTarget(null)}
        onConfirm={(role) => {
          if (!approveTarget) return;
          haptic.success();
          approveJoin.mutate(
            { id: approveTarget.id, role_in_org: role },
            {
              onSuccess: () => { toast.success('Solicitud aprobada'); setApproveTarget(null); },
              onError: () => toast.error('No se pudo aprobar'),
            },
          );
        }}
        c={c}
        s={s}
      />
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  sectionLabel: { fontSize: text.xs, fontWeight: weight.bold, color: c.textFaint, textTransform: 'uppercase', letterSpacing: 0.5 },

  orgName: { fontSize: text.lg, fontWeight: weight.bold, color: c.text, letterSpacing: -0.5 },
  badge: { alignSelf: 'flex-start', borderRadius: radius.full, paddingHorizontal: space[3], paddingVertical: space[1] },
  badgeGray: { backgroundColor: c.surfaceAlt },
  badgeGold: { backgroundColor: c.goldSoft, borderWidth: 1, borderColor: c.goldBorder },
  badgeText: { fontSize: text.xs, fontWeight: weight.bold },
  badgeTextGray: { color: c.textMuted },
  badgeTextGold: { color: c.goldText },

  progressTrack: { height: space[2], borderRadius: radius.full, backgroundColor: c.surfaceAlt, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.full },

  // Código de invitación: único bloque que conserva superficie — es un dato
  // autónomo copiable ("hero de dato"), no una fila de menú.
  codeBlock: {
    ...makeCard(c).padded,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3],
  },
  // Sin monoespaciada: la familia la pone fuente-global. El espaciado ancho y
  // los dígitos tabulares ya hacen que el código se lea como código.
  codeValue: { fontSize: text.xl, fontWeight: weight.bold, color: c.brand, letterSpacing: 2, fontVariant: ['tabular-nums'] },
  codeBtn: {
    flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: touch.min,
    borderRadius: radius.full, backgroundColor: c.brandSoft, paddingHorizontal: space[4],
  },
  codeBtnText: { fontSize: text.sm, fontWeight: weight.semibold, color: c.brand },

  joinRow: { gap: space[2], paddingVertical: space[3] },
  joinMessage: { fontSize: text.sm, color: c.textMuted, fontStyle: 'italic' },

  invRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[3] },
  invEmail: { fontSize: text.base, fontWeight: weight.semibold, color: c.text },
  invMeta: { fontSize: text.sm, color: c.textFaint, marginTop: 2 },
  // Botón de ícono al mínimo táctil de Apple; antes medía 28 y se erraba el toque.
  invBtn: { width: touch.min, height: touch.min, borderRadius: radius.full, justifyContent: 'center', alignItems: 'center' },

  // Hairline separador DENTRO de una lista de filas (permitido por la regla de bordes).
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border },

  inviteBtn: { borderRadius: radius.full, backgroundColor: c.brand, paddingHorizontal: space[4], minHeight: touch.min, justifyContent: 'center' },
  inviteBtnText: { fontSize: text.sm, fontWeight: weight.semibold, color: colors.white },

  memberRow: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: space[3] },
  memberName: { fontSize: text.base, fontWeight: weight.semibold, color: c.text },
  memberEmail: { fontSize: text.sm, color: c.textFaint, marginTop: 2 },
  vos: { color: c.textFaint, fontSize: text.xs, fontWeight: weight.regular },
  roleBadge: { borderRadius: radius.full, backgroundColor: c.surfaceAlt, paddingHorizontal: space[2], paddingVertical: space[1] },
  roleBadgeOwner: { backgroundColor: c.goldSoft, borderWidth: 1, borderColor: c.goldBorder },
  roleBadgeText: { fontSize: text.xs, fontWeight: weight.semibold, color: c.textMuted },
  roleBadgeTextOwner: { color: c.goldText },

  fieldLabel: { fontSize: text.sm, fontWeight: weight.semibold, color: c.text },
  input: {
    minHeight: touch.field, borderRadius: radius.field, paddingHorizontal: space[4], paddingVertical: space[3],
    fontSize: text.base, color: c.text, backgroundColor: c.surfaceAlt,
  },

  roleCard: { flexDirection: 'row', alignItems: 'flex-start', gap: space[3], borderRadius: radius.field, backgroundColor: c.surfaceAlt, padding: space[3] },
  roleCardActive: { backgroundColor: c.brandSoft },
  radio: { width: space[5], height: space[5], borderRadius: radius.full, borderWidth: 1.5, borderColor: c.borderStrong, marginTop: 2, justifyContent: 'center', alignItems: 'center' },
  radioActive: { borderColor: c.brand },
  radioDot: { width: space[2], height: space[2], borderRadius: radius.full, backgroundColor: c.brand },
  roleCardTitle: { fontSize: text.base, fontWeight: weight.bold, color: c.text },
  roleCardTitleActive: { color: c.brand },
  roleCardDesc: { fontSize: text.sm, color: c.textFaint, marginTop: 2, lineHeight: 18 },

  btn: { height: touch.button, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  btnPrimary: { backgroundColor: c.brand },
  btnPrimaryText: { fontSize: text.md, fontWeight: weight.semibold, color: colors.white },
  btnSecondary: { backgroundColor: c.surfaceAlt },
  btnSecondaryText: { fontSize: text.md, fontWeight: weight.semibold, color: c.textMuted },
  disabled: { opacity: 0.5 },
});
