import { useEffect, useState } from 'react';
import { ScrollView, ActivityIndicator, Linking, Platform } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell, Users } from 'lucide-react-native';
import * as SecureStore from '../../lib/secure-storage';
import * as Notifications from 'expo-notifications';
import api from '../../lib/api';
import { registerForPushNotifications } from '../../lib/push-notifications';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { useTheme } from '../../lib/theme';
import { colors } from '../../lib/colors';
import { usePieConBarra } from '../../lib/barra';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Section, Row, IconTile, Toggle } from '../../components/ui';
import { useNotificationSettings, useEventTypes } from '../../hooks/use-notification-settings';

const ROLE_LABELS: Record<string, string> = {
  admin:         'Administrador',
  propietario:   'Propietario',
  establecimiento: 'Establecimiento',
  veterinario:   'Veterinario',
  staff:         'Staff',
  owner_role:    'Propietario en org',
  vet:           'Veterinario en org',
};

const ROLE_NAMES = ['propietario', 'establecimiento', 'veterinario', 'admin', 'staff', 'owner_role', 'vet'];

/* ─── Interruptor personal de push (visible para TODOS los usuarios) ───
 * Apagarlo borra el token en el servidor: se deja de recibir de verdad, no es
 * un mute local. Prenderlo vuelve a pedir permiso y re-registra. */
function usePushMaestro() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const pref = await SecureStore.getItemAsync('push_enabled');
      const perm = await Notifications.getPermissionsAsync();
      setEnabled(pref !== 'off' && perm.status === 'granted');
    })();
  }, []);

  const toggle = async () => {
    if (busy || enabled === null) return;
    setBusy(true);
    try {
      if (enabled) {
        await api.post('/auth/push-token', { token: null });
        await SecureStore.setItemAsync('push_enabled', 'off');
        setEnabled(false);
      } else {
        const token = await registerForPushNotifications();
        if (token) {
          await api.post('/auth/push-token', { token });
          await SecureStore.setItemAsync('push_enabled', 'on');
          setEnabled(true);
          haptic.success();
        } else {
          // Permiso denegado a nivel sistema: solo se revierte desde Ajustes.
          Linking.openSettings();
        }
      }
    } catch {
      haptic.error();
    } finally {
      setBusy(false);
    }
  };

  return { enabled, busy, toggle };
}

export default function NotificacionesConfigScreen() {
  const router = useRouter();
  const pie = usePieConBarra();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const { data: settings, isLoading: loadingSettings } = useNotificationSettings(isAdmin);
  const { data: eventTypes = [], isLoading: loadingTypes } = useEventTypes(isAdmin);
  const { c } = useTheme();
  const push = usePushMaestro();

  const isLoading = isAdmin && (loadingSettings || loadingTypes);

  const settingsByRole: Record<string, string[]> = {};
  for (const role of ROLE_NAMES) settingsByRole[role] = [];
  if (settings) {
    for (const setting of settings) {
      if (!settingsByRole[setting.role]) settingsByRole[setting.role] = [];
      settingsByRole[setting.role].push(setting.event_type);
    }
  }

  const dispositivo = Platform.OS === 'ios' ? 'En este iPhone' : 'En este teléfono';

  return (
    <>
      <ScreenHeader showBack title="Notificaciones" backTo={Routes.mas} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
      >
        <Section
          header="Por dónde"
          separatorIndent={58}
          footer="Aunque apagues Push, todo queda en Avisos."
        >
          <Row
            left={<IconTile color={c.sys.red}><Bell size={18} color={colors.white} strokeWidth={2.4} /></IconTile>}
            title="Push"
            subtitle={push.enabled === false ? 'No vas a recibir avisos acá' : dispositivo}
            right={push.enabled === null || push.busy
              ? <ActivityIndicator color={c.brand} />
              : <Toggle value={push.enabled} onValueChange={() => { void push.toggle(); }} />}
            accessibilityLabel="Notificaciones push"
          />
        </Section>

        {isAdmin ? (
          isLoading ? (
            <ActivityIndicator color={c.brand} style={{ marginTop: 32 }} />
          ) : (
            <Section
              header="Por tipo de evento y rol"
              separatorIndent={58}
              footer="Qué eventos le avisan a cada rol cuando se cargan."
            >
              {ROLE_NAMES.map((role) => (
                <Row
                  key={role}
                  left={<IconTile color={c.sys.blue}><Users size={17} color={colors.white} strokeWidth={2.4} /></IconTile>}
                  title={ROLE_LABELS[role] ?? role}
                  value={`${settingsByRole[role]?.length ?? 0} de ${eventTypes.length}`}
                  chevron
                  onPress={() => nav.push(router, Routes.notificacionesConfigRol(role))}
                />
              ))}
            </Section>
          )
        ) : null}
      </ScrollView>
    </>
  );
}
