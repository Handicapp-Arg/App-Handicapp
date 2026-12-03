import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { useState, useMemo } from 'react';
import { useRouter } from 'expo-router';
import { User, Lock, Check } from 'lucide-react-native';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { AVATAR_PALETTE } from '../../../lib/avatar-color';
import { Avatar } from '../../../components/Avatar';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Section, Row, IconTile, ios, ui } from '../../../components/ui';
import { Routes, nav } from '../../../lib/routes';

/* Editar datos y cambiar contraseña son pantallas empujadas
   (./editar.tsx y ./contrasena.tsx, patrón Ajustes de iOS). */

/**
 * Color de avatar. No hay subida de foto de perfil en el back
 * (`updateProfile` acepta name/email/phone/avatar_color/whatsapp_opt_in),
 * así que lo que se elige es el COLOR, que sí existe.
 */
function AvatarColorSection({ user, c, s }: {
  user: { name: string; avatar_color?: string | null };
  c: ThemeColors; s: Styles;
}) {
  const { updateProfile } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState<string | null>(null);
  const current = user.avatar_color ?? null;

  const choose = async (id: string | null) => {
    if (id === current || saving) return;
    haptic.selection();
    setSaving(id ?? 'auto');
    try {
      await updateProfile({ avatar_color: id });
      haptic.success();
      toast.success('Color actualizado');
    } catch {
      toast.error('No se pudo guardar el color. Intentá de nuevo.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <Section header="Cómo te ven" footer="Es el color con el que aparecés en la app para los demás.">
      <View style={s.colorCelda}>
        <Avatar name={user.name} avatarColor={current} size={64} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.colorScroll}>
          <Pressable
            onPress={() => choose(null)}
            style={[s.colorDotWrap, current === null && { borderColor: c.brand }]}
            accessibilityRole="button"
            accessibilityLabel={current === null ? 'Color automático, seleccionado' : 'Elegir color automático'}
          >
            <View style={[s.colorDot, { backgroundColor: c.surfaceAlt }]}>
              {saving === 'auto'
                ? <ActivityIndicator size="small" color={c.textMuted} />
                : <Text style={[ios.caption, { color: c.textMuted, fontWeight: '700' }]}>Auto</Text>}
            </View>
          </Pressable>
          {AVATAR_PALETTE.map((p) => {
            const active = current === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => choose(p.id)}
                style={[s.colorDotWrap, active && { borderColor: c.brand }]}
                accessibilityRole="button"
                accessibilityLabel={active ? `Color ${p.id}, seleccionado` : `Elegir color ${p.id}`}
              >
                <View style={[s.colorDot, { backgroundColor: p.to }]}>
                  {saving === p.id
                    ? <ActivityIndicator size="small" color="#FFFFFF" />
                    : active ? <Check size={16} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </Section>
  );
}

export default function CuentaScreen() {
  const { user } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const s = useMemo(() => makeStyles(c), [c]);

  if (!user) return null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title="Mis datos" />

      <Section header="Quién sos" separatorIndent={58}>
        <Row
          title="Nombre y correo"
          value={user.name}
          left={<IconTile color={c.sys.gray}><User size={18} color="#FFFFFF" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={() => nav.push(router, Routes.perfilEditar)}
        />
        <Row
          title="Contraseña"
          left={<IconTile color={c.sys.gray}><Lock size={17} color="#FFFFFF" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={() => nav.push(router, Routes.perfilContrasena)}
        />
      </Section>

      <AvatarColorSection user={user} c={c} s={s} />
    </ScrollView>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  colorCelda: { paddingVertical: 14, paddingLeft: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  colorScroll: { gap: 6, paddingRight: ui.inset, alignItems: 'center' },
  colorDotWrap: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: 'transparent',
  },
  colorDot: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
});
