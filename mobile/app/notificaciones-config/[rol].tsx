import { useEffect, useMemo, useState } from 'react';
import { ScrollView, ActivityIndicator } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AlertCircle } from 'lucide-react-native';
import { ICONO_TIPO } from '../../components/hoy/tipos';
import { haptic } from '../../lib/haptics';
import { makeEventTypeColors, colors } from '../../lib/colors';
import { useTheme } from '../../lib/theme';
import { usePieConBarra } from '../../lib/barra';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Section, Row, IconTile, Toggle } from '../../components/ui';
import {
  useNotificationSettings, useUpdateNotificationSettings, useEventTypes,
} from '../../hooks/use-notification-settings';
import { SoloParaRol } from '../../components/SoloParaRol';

const ROLE_LABELS: Record<string, string> = {
  admin:         'Administrador',
  propietario:   'Propietario',
  establecimiento: 'Establecimiento',
  veterinario:   'Veterinario',
  staff:         'Staff',
  owner_role:    'Propietario en org',
  vet:           'Veterinario en org',
};


function RolNotificacionesScreenPantalla() {
  const rawRole = useLocalSearchParams<{ rol: string }>().rol;
  const role = Array.isArray(rawRole) ? rawRole[0] : rawRole;
  const pie = usePieConBarra();
  const { c } = useTheme();
  const tipos = useMemo(() => makeEventTypeColors(c), [c]);

  const { data: settings, isLoading: loadingSettings } = useNotificationSettings();
  const { data: eventTypes = [], isLoading: loadingTypes } = useEventTypes();
  const update = useUpdateNotificationSettings();

  // Set de tipos activos para este rol, derivado del backend. Se guarda una
  // copia local para poder revertir de inmediato si la mutación falla, sin
  // esperar el refetch.
  const enabledFromServer = useMemo(
    () => new Set((settings ?? []).filter((st) => st.role === role).map((st) => st.event_type)),
    [settings, role],
  );
  const [enabled, setEnabled] = useState<Set<string>>(enabledFromServer);
  useEffect(() => {
    if (settings) setEnabled(enabledFromServer);
    // Solo cuando llega/cambia la respuesta del servidor: no queremos pisar
    // un toggle recién tocado por el usuario en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings]);

  const isLoading = loadingSettings || loadingTypes;

  const toggle = async (eventType: string) => {
    if (!role) return;
    const wasEnabled = enabled.has(eventType);

    // Autoguardado: cada toque dispara la mutación directamente, sin botón
    // Guardar ni estado "dirty" — el switch es la fuente de verdad.
    const next = new Set(enabled);
    if (wasEnabled) next.delete(eventType); else next.add(eventType);
    setEnabled(next);

    try {
      await update.mutateAsync({ role, eventTypes: [...next] });
    } catch {
      // Revierte el switch si el servidor rechazó el cambio.
      setEnabled(enabled);
      haptic.error();
    }
  };

  const color = (v: string) => (tipos[v] ?? tipos.nota)?.solid ?? c.sys.gray;

  return (
    <>
      <ScreenHeader showBack title={ROLE_LABELS[role ?? ''] ?? role ?? ''} />
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <ActivityIndicator color={c.brand} style={{ marginTop: 32 }} />
        ) : (
          <Section
            header="Tipos de evento que notifican"
            separatorIndent={58}
            footer="Este rol recibe un aviso cuando se carga un evento de los tipos prendidos."
          >
            {eventTypes.map((et) => {
              const Icon = ICONO_TIPO[et.value] ?? AlertCircle;
              return (
                <Row
                  key={et.value}
                  left={<IconTile color={color(et.value)}><Icon size={17} color={colors.white} strokeWidth={2.4} /></IconTile>}
                  title={et.label}
                  right={<Toggle value={enabled.has(et.value)} onValueChange={() => { void toggle(et.value); }} />}
                />
              );
            })}
          </Section>
        )}
      </ScrollView>
    </>
  );
}

export default function RolNotificacionesScreen() {
  return <SoloParaRol roles={['admin']}><RolNotificacionesScreenPantalla /></SoloParaRol>;
}
