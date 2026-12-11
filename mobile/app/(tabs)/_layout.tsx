import { useEffect } from 'react';
import { useSegments } from 'expo-router';
import { NativeTabs, Icon, Label, Badge } from 'expo-router/unstable-native-tabs';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { useNotifications } from '../../lib/notifications';
import { CABALLO_TAB_PNG } from '../../components/ui/HorseGlyph';
import { pestanasDelRol, recordarPestana, type Pestana } from '../../lib/pestanas';

/**
 * Barra de pestañas NATIVA de iOS (UITabBarController). En iOS 26 es el vidrio
 * líquido del sistema: se achica al scrollear, tiene su propia píldora de
 * selección y su háptica. No se dibuja nada a mano.
 *
 * Las pestañas dependen del rol (SPEC "Barra de pestañas por perfil"):
 * - Propietario, establecimiento, encargado, veterinario: Hoy · Caballos · Agenda · Perfil + "+".
 * - Jinete: Caballos · Agenda · Perfil + "+" (cargar entrenamiento).
 * - Peón: Caballos · Agenda · Perfil, sin "+".
 * El superadmin no usa este grupo: tiene el suyo, `app/(admin)`.
 *
 * El "+" es la pestaña con `role="search"`: iOS 26 la dibuja como el botón
 * redondo separado a la derecha de la barra. No es una pantalla: al tocarlo,
 * `app/(tabs)/nuevo.tsx` abre la hoja que corresponde y vuelve a la pestaña
 * donde estabas.
 *
 * `backBehavior="none"`: "atrás" nunca salta a otra pestaña. Así, cuando la
 * barra entera se apila sobre otra pantalla (Avisos → Ver libreta), volver
 * desde la ficha regresa a Avisos en vez de caer en Hoy.
 */
export default function TabsLayout() {
  const { user } = useAuth();
  const { c } = useTheme();
  const { unread } = useNotifications();
  const visibles = pestanasDelRol(user?.role);

  const ver = (p: Pestana) => !visibles.includes(p);

  return (
    <>
    <RecordarPestana />
    <NativeTabs
      tintColor={c.selText}
      iconColor={{ default: c.text, selected: c.selText }}
      labelStyle={{ default: { color: c.text, fontSize: 10, fontWeight: '600' }, selected: { color: c.selText, fontSize: 10, fontWeight: '600' } }}
      badgeBackgroundColor={c.sys.red}
      minimizeBehavior="never"
      backBehavior="none"
    >
      <NativeTabs.Trigger name="inicio" hidden={ver('inicio')}>
        <Label>Hoy</Label>
        <Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} drawable="ic_menu_today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="caballos" hidden={ver('caballos')}>
        <Label>Caballos</Label>
        <Icon src={CABALLO_TAB_PNG} />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="agenda" hidden={ver('agenda')}>
        <Label>Agenda</Label>
        <Icon sf={{ default: 'calendar', selected: 'calendar' }} drawable="ic_menu_my_calendar" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="perfil" hidden={ver('perfil')}>
        <Label>Perfil</Label>
        <Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} drawable="ic_menu_myplaces" />
        {unread > 0 ? <Badge>{unread > 9 ? '9+' : String(unread)}</Badge> : <Badge hidden />}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="nuevo" hidden={ver('nuevo')} role="search">
        <Label>Agregar</Label>
        <Icon sf="plus" drawable="ic_input_add" />
      </NativeTabs.Trigger>
    </NativeTabs>
    </>
  );
}

/**
 * Recuerda la última pestaña "real" para volver después del "+". Componente
 * aparte y sin dibujo: `useSegments` re-renderiza en cada navegación, y acá
 * adentro no arrastra a la barra de pestañas.
 */
function RecordarPestana() {
  const segments = useSegments() as string[];
  const actual = segments[1] as Pestana | undefined;
  useEffect(() => { if (actual && actual !== 'nuevo') recordarPestana(actual); }, [actual]);
  return null;
}
