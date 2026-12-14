import { type ReactNode } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Home, TriangleAlert } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useInvitationByToken, useAcceptInvitation, ROLE_LABELS } from '../../hooks/use-organizations';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { ScreenHeader } from '../../components/ScreenHeader';
import { EmptyState } from '../../components/EmptyState';
import { useToast } from '../../components/Toast';
import { Button, IconTile, Section, Row, ios, ui } from '../../components/ui';

/**
 * Cascarón común: scroll con header nativo + cuerpo + pie con el CTA fijo
 * abajo. Los cuatro estados (sin sesión, email distinto, inválida y aceptar)
 * comparten el armado y solo cambian el contenido.
 */
function Cascaron({ footer, children }: { footer?: ReactNode; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <ScreenHeader title="Invitación" backTo={Routes.tabsHome} />
        {children}
      </ScrollView>
      {footer ? (
        <View style={[s.footer, { paddingBottom: insets.bottom + 12, backgroundColor: c.bg }]}>{footer}</View>
      ) : null}
    </View>
  );
}

/** Aviso de que algo no cierra (link vencido, cuenta equivocada). */
function Aviso({ titulo, mensaje }: { titulo: string; mensaje: string }) {
  return <EmptyState icon={TriangleAlert} title={titulo} message={mensaje} />;
}

/** Tarjeta de la invitación: caballeriza, quién invita y con qué rol. */
function Tarjeta({ org, inviter, rol }: { org: string; inviter: string; rol: string }) {
  const { c } = useTheme();
  return (
    <View style={[s.tarjeta, { backgroundColor: c.surface }]}>
      <IconTile color={c.brand} size={64} radius={16}><Home size={30} color={c.onBrand} strokeWidth={2.2} /></IconTile>
      <Text style={[ios.title2, { color: c.text, marginTop: 12, textAlign: 'center' }]} numberOfLines={2}>{org}</Text>
      <Text style={[ios.subhead, { color: c.textMuted, marginTop: 4, textAlign: 'center' }]}>
        {inviter} te invita como <Text style={{ color: c.brand, fontWeight: '600' }}>{rol}</Text>
      </Text>
    </View>
  );
}

function SecundarioTexto({ title, onPress }: { title: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable style={s.linkBtn} onPress={() => { haptic.selection(); onPress(); }} accessibilityRole="button">
      <Text style={[ios.body, { color: c.brand }]}>{title}</Text>
    </Pressable>
  );
}

export default function InvitationScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  // El endpoint es público: mostramos la info aunque no haya sesión iniciada.
  const { data: invitation, isLoading, error } = useInvitationByToken(token);
  const accept = useAcceptInvitation();
  const { c } = useTheme();
  const toast = useToast();

  if (authLoading || isLoading) {
    return (
      <Cascaron>
        <View style={s.centro}><ActivityIndicator color={c.brand} /></View>
      </Cascaron>
    );
  }

  if (error || !invitation) {
    return (
      <Cascaron footer={<Button title="Ir al inicio" kind="gray" onPress={() => nav.replace(router, Routes.tabsHome)} />}>
        <Aviso titulo="Invitación inválida" mensaje="El link no es válido, ya se usó o venció." />
      </Cascaron>
    );
  }

  const rol = ROLE_LABELS[invitation.role_in_org];
  const tarjeta = <Tarjeta org={invitation.organization.name} inviter={invitation.inviter.name} rol={rol} />;

  // ─── Sin sesión: ofrecer crear cuenta (o iniciar sesión) para unirse ───
  if (!user) {
    return (
      <Cascaron
        footer={
          <>
            <Button
              title="Crear cuenta y unirme"
              onPress={() => nav.push(router, `${Routes.authRegistro}?invitation=${encodeURIComponent(token)}`)}
            />
            {/* El token viaja al login: al entrar vuelve acá para aceptar. */}
            <SecundarioTexto
              title="Ya tengo cuenta"
              onPress={() => nav.replace(router, `${Routes.authLogin}?invitation=${encodeURIComponent(token)}`)}
            />
          </>
        }
      >
        {tarjeta}
        <Section footer="Creá tu cuenta con este email y te sumás solo a la caballeriza con tu rol.">
          <Row title="Email" value={invitation.email} />
        </Section>
      </Cascaron>
    );
  }

  const emailMatch = invitation.email.toLowerCase() === user.email.toLowerCase();

  if (!emailMatch) {
    // Salir y volver a Ingresar con la invitación: al entrar con la cuenta
    // correcta se abre esta misma pantalla para aceptarla.
    const cambiarCuenta = async () => {
      await logout();
      router.replace(`${Routes.authLogin}?invitation=${encodeURIComponent(token)}` as never);
    };
    return (
      <Cascaron footer={<Button title="Entrar con otra cuenta" kind="gray" onPress={() => { void cambiarCuenta(); }} />}>
        {tarjeta}
        <Aviso
          titulo="El email no coincide"
          mensaje={`La invitación es para ${invitation.email} y entraste como ${user.email}. Entrá con la cuenta correcta para aceptarla.`}
        />
      </Cascaron>
    );
  }

  const handleAccept = async () => {
    try {
      await accept.mutateAsync(token);
      haptic.success();
      nav.replace(router, Routes.organizacion);
    } catch {
      haptic.error();
      toast.error('No se pudo aceptar la invitación. Probá de nuevo.');
    }
  };

  return (
    <Cascaron
      footer={
        <>
          <Button title="Aceptar invitación" onPress={handleAccept} loading={accept.isPending} />
          <SecundarioTexto title="Ahora no" onPress={() => nav.replace(router, Routes.tabsHome)} />
        </>
      }
    >
      {tarjeta}
      <Text style={[ios.footnote, s.nota, { color: c.textMuted }]}>
        Al aceptar colaborás con la caballeriza según tu rol. Podés salir cuando quieras.
      </Text>
    </Cascaron>
  );
}

const s = StyleSheet.create({
  centro: { paddingVertical: 64, alignItems: 'center' },
  tarjeta: { marginHorizontal: ui.inset, marginTop: 8, borderRadius: ui.groupRadius, alignItems: 'center', paddingVertical: 24, paddingHorizontal: 20 },
  nota: { paddingHorizontal: 36, marginTop: 12 },
  footer: { paddingHorizontal: ui.inset, paddingTop: 8, gap: 4 },
  linkBtn: { alignItems: 'center', justifyContent: 'center', minHeight: 44 },
});
