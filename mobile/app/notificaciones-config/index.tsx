import { useEffect, useState } from 'react';
import { ScrollView, ActivityIndicator, Linking, Platform, AppState } from 'react-native';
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
import { ROLES_NOTIFICACION, nombreRolNotificacion } from '../../lib/notificaciones-roles';
import { usePieConBarra } from '../../lib/barra';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useToast } from '../../components/Toast';
import { Section, Row, TileNeutro, Toggle } from '../../components/ui';
import { useNotificationSettings, useEventTypes } from '../../hooks/use-notification-settings';

/* ─── Interruptor personal de push (visible para TODOS los usuarios) ───
 * Apagarlo borra el token en el servidor: se deja de recibir de verdad, no es
 * un mute local. Prenderlo vuelve a pedir permiso y re-registra. */
function usePushMaestro() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const leer = async () => {
      const pref = await SecureStore.getItemAsync('push_enabled');
      const perm = await Notifications.getPermissionsAsync();
      setEnabled(pref !== 'off' && perm.status === 'granted');
    };
    void leer();
    // Al volver de Ajustes (donde se da o se quita el permiso) se relee: el
    // interruptor no queda mostrando lo de antes.
    const sub = AppState.addEventListener('change', (estado) => { if (estado === 'active') void leer(); });
    return () => sub.remove();
  }, []);

  const toggle = async () => {
    if (busy || enabled === null) return;
    setBusy(true);
    try {
      if (enabled) {
        await api.post('/auth/push-token', { token: null });
        await SecureStore.setItemAsync('push_enabled', 'off');
        setEnabled(false);
        haptic.selection();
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
      toast.error(enabled ? 'No se pudieron apagar las notificaciones. Probá de nuevo.' : 'No se pudieron prender las notificaciones. Probá de nuevo.');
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
  for (const role of ROLES_NOTIFICACION) settingsByRole[role] = [];
  if (settings) {
    for (const setting of settings) {
      if (!settingsByRole[setting.role]) settingsByRole[setting.role] = [];
      settingsByRole[setting.role].push(setting.event_type);
    }
  }

  const dispositivo = Platform.OS === 'ios' ? 'En este iPhone' : 'En este teléfono';

  return (
    <>
      <ScreenHeader showBack title="Notificaciones" backTo={Routes.perfil} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
      >
        <Section
          header="Por dónde"
          separatorIndent={58}
          footer="Aunque las apagues, todo queda en Avisos."
        >
          <Row
            left={<TileNeutro Icon={Bell} />}
            title="Notificaciones push"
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
              {ROLES_NOTIFICACION.map((role) => (
                <Row
                  key={role}
                  left={<TileNeutro Icon={Users} />}
                  title={nombreRolNotificacion(role)}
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
