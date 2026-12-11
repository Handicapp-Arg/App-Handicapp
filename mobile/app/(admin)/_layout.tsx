import { NativeTabs, Icon, Label } from 'expo-router/unstable-native-tabs';
import { useTheme } from '../../lib/theme';

/**
 * Barra nativa del superadmin: Panel · Organizaciones · Planes · Permisos,
 * sin "+" (SPEC "Barra de pestañas por perfil").
 */
export default function AdminTabsLayout() {
  const { c } = useTheme();
  return (
    <NativeTabs
      tintColor={c.selText}
      iconColor={{ default: c.text, selected: c.selText }}
      labelStyle={{ default: { color: c.text, fontSize: 10, fontWeight: '600' }, selected: { color: c.selText, fontSize: 10, fontWeight: '600' } }}
      minimizeBehavior="never"
    >
      <NativeTabs.Trigger name="panel">
        <Label>Panel</Label>
        <Icon sf={{ default: 'square.grid.2x2', selected: 'square.grid.2x2.fill' }} drawable="ic_menu_view" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="organizaciones">
        <Label>Organizaciones</Label>
        <Icon sf={{ default: 'building.2', selected: 'building.2.fill' }} drawable="ic_menu_agenda" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="planes">
        <Label>Planes</Label>
        <Icon sf={{ default: 'crown', selected: 'crown.fill' }} drawable="ic_menu_manage" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="permisos">
        <Label>Permisos</Label>
        <Icon sf={{ default: 'checkmark.shield', selected: 'checkmark.shield.fill' }} drawable="ic_lock_lock" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
