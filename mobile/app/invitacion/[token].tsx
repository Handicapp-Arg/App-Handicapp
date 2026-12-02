import { useMemo, type ReactNode } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/auth';
import { useInvitationByToken, useAcceptInvitation, ROLE_LABELS } from '../../hooks/use-organizations';
import { haptic } from '../../lib/haptics';
import { colors } from '../../lib/colors';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { space, text, radius, weight, touch, brandShadow } from '../../styles/tokens';
import { Routes, nav } from '../../lib/routes';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PressableScale } from '../../components/PressableScale';
import { useToast } from '../../components/Toast';

/**
 * Cascarón común de la pantalla: header scrolleable + cuerpo + footer con el
 * CTA fijo abajo. Los cuatro estados (sin sesión, email distinto, inválida y
 * aceptar) comparten el armado y solo cambian el contenido; así la pantalla no
 * salta de forma cuando cambia de estado.
 */
function Cascaron({ subtitle, footer, s, insets, children }: {
  subtitle?: string;
  footer?: ReactNode;
  s: Styles;
  insets: { top: number; bottom: number };
  children: ReactNode;
}) {
  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader scrollable title="Invitación" subtitle={subtitle} showBack backTo={Routes.tabsHome} />
        <View style={s.cuerpo}>{children}</View>
      </ScrollView>
      {footer && (
        // Fuera de (tabs) no hay barra: el inset inferior va a mano para no
        // quedar debajo del indicador de gestos del iPhone.
        <View style={[s.footer, { paddingBottom: insets.bottom + space[4] }]}>{footer}</View>
      )}
    </View>
  );
}

/** Aviso de que algo no cierra (link vencido, cuenta equivocada). */
function Aviso({ titulo, mensaje, s, c }: { titulo: string; mensaje: string; s: Styles; c: ThemeColors }) {
  return (
    <View style={s.aviso}>
      <View style={s.avisoIcono}>
        <AlertTriangle size={32} color={c.warning} strokeWidth={2} />
      </View>
      <Text style={s.avisoTitulo}>{titulo}</Text>
      <Text style={s.avisoTexto}>{mensaje}</Text>
    </View>
  );
}

export default function InvitationScreen() {
  const insets = useSafeAreaInsets();
  const { token } = useLocalSearchParams<{ token: string }>();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  // El endpoint es público: mostramos la info aunque no haya sesión iniciada.
  const { data: invitation, isLoading, error } = useInvitationByToken(token);
  const accept = useAcceptInvitation();
  const { c } = useTheme();
  const toast = useToast();
  const s = useMemo(() => makeStyles(c), [c]);

  if (authLoading || isLoading) {
    return (
      <Cascaron s={s} insets={insets}>
        <View style={s.centro}>
          <ActivityIndicator color={c.brand} />
        </View>
      </Cascaron>
    );
  }

  if (error || !invitation) {
    return (
      <Cascaron
        s={s}
        insets={insets}
        footer={
          <PressableScale
            style={s.cta}
            onPress={() => { haptic.light(); nav.replace(router, Routes.tabsHome); }}
            accessibilityRole="button"
            accessibilityLabel="Ir al inicio"
          >
            <Text style={s.ctaText}>Ir al inicio</Text>
          </PressableScale>
        }
      >
        <Aviso titulo="Invitación inválida" mensaje="El link que abriste no es válido, ya fue usado o expiró." s={s} c={c} />
      </Cascaron>
    );
  }

  const copy = (
    <Text style={s.copy}>
      <Text style={{ fontWeight: weight.bold }}>{invitation.inviter.name}</Text> te invita a unirte a{' '}
      <Text style={{ fontWeight: weight.bold }}>{invitation.organization.name}</Text> como{' '}
      <Text style={{ fontWeight: weight.bold, color: c.brand }}>{ROLE_LABELS[invitation.role_in_org]}</Text>.
    </Text>
  );

  // ─── Sin sesión: ofrecer crear cuenta (o iniciar sesión) para unirse ───
  if (!user) {
    return (
      <Cascaron
        s={s}
        insets={insets}
        subtitle={invitation.organization.name}
        footer={
          <>
            <PressableScale
              style={s.cta}
              onPress={() => { haptic.light(); nav.push(router, `${Routes.authRegistro}?invitation=${encodeURIComponent(token)}`); }}
              accessibilityRole="button"
              accessibilityLabel="Crear cuenta y unirme"
            >
              <Text style={s.ctaText}>Crear cuenta y unirme</Text>
            </PressableScale>
            <PressableScale
              style={s.linkBtn}
              onPress={() => { haptic.light(); nav.replace(router, Routes.authLogin); }}
              accessibilityRole="button"
              accessibilityLabel="Ya tengo cuenta"
            >
              <Text style={s.linkBtnText}>Ya tengo cuenta</Text>
            </PressableScale>
          </>
        }
      >
        {copy}
        <Text style={s.nota}>
          Creá tu cuenta con el email {invitation.email} y vas a sumarte automáticamente a la caballeriza con tu rol asignado.
        </Text>
      </Cascaron>
    );
  }

  const emailMatch = invitation.email.toLowerCase() === user.email.toLowerCase();

  if (!emailMatch) {
    return (
      <Cascaron s={s} insets={insets} subtitle={invitation.organization.name}>
        <Aviso
          titulo="Email no coincide"
          mensaje={`La invitación es para ${invitation.email}, pero estás logueado como ${user.email}. Cerrá sesión y entrá con la cuenta correcta.`}
          s={s}
          c={c}
        />
      </Cascaron>
    );
  }

  const handleAccept = async () => {
    haptic.medium();
    try {
      await accept.mutateAsync(token);
      haptic.success();
      nav.replace(router, Routes.organizacion);
    } catch {
      haptic.error();
      toast.error('No se pudo aceptar la invitación. Intentá de nuevo.');
    }
  };

  return (
    <Cascaron
      s={s}
      insets={insets}
      subtitle={invitation.organization.name}
      footer={
        <>
          <PressableScale
            style={[s.cta, accept.isPending && s.disabled]}
            onPress={handleAccept}
            disabled={accept.isPending}
            accessibilityRole="button"
            accessibilityLabel="Aceptar invitación"
          >
            {accept.isPending
              ? <ActivityIndicator color={colors.white} size="small" />
              : <Text style={s.ctaText}>Aceptar invitación</Text>}
          </PressableScale>
          <PressableScale
            style={s.linkBtn}
            onPress={() => { haptic.light(); nav.replace(router, Routes.tabsHome); }}
            accessibilityRole="button"
            accessibilityLabel="No gracias"
          >
            <Text style={s.linkBtnText}>No gracias</Text>
          </PressableScale>
        </>
      }
    >
      {copy}
      <Text style={s.nota}>
        Al aceptar vas a poder colaborar con la caballeriza dentro de HandicApp según tu rol asignado.
        Podés salir en cualquier momento.
      </Text>
    </Cascaron>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  content: { paddingBottom: space[10] },
  cuerpo: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
  centro: { paddingVertical: space[16], alignItems: 'center' },

  copy: { fontSize: text.md, color: c.text, lineHeight: 26 },
  nota: { fontSize: text.sm, color: c.textFaint, lineHeight: 20 },

  aviso: { alignItems: 'center', paddingTop: space[8] },
  avisoIcono: {
    width: space[16], height: space[16], borderRadius: radius.full, backgroundColor: c.warningSoft,
    justifyContent: 'center', alignItems: 'center', marginBottom: space[4],
  },
  avisoTitulo: { fontSize: text.lg, fontWeight: weight.bold, color: c.text, letterSpacing: -0.5 },
  avisoTexto: { fontSize: text.base, color: c.textMuted, textAlign: 'center', marginTop: space[2], lineHeight: 22 },

  footer: { paddingHorizontal: space[4], paddingTop: space[3], backgroundColor: c.bg, gap: space[1] },
  cta: {
    height: touch.button, borderRadius: radius.button, backgroundColor: c.brand,
    alignItems: 'center', justifyContent: 'center', ...(c.isDark ? {} : brandShadow(c.brand)),
  },
  ctaText: { fontSize: text.base, fontWeight: weight.semibold, color: colors.white },
  disabled: { opacity: 0.5 },
  // CTA secundario como link de texto: el primario tiene que quedar solo, sin competencia visual.
  linkBtn: { alignItems: 'center', justifyContent: 'center', minHeight: touch.min },
  linkBtnText: { fontSize: text.base, fontWeight: weight.semibold, color: c.textMuted },
});
