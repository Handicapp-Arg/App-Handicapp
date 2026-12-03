import { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator } from 'react-native';
import { MessageCircle } from 'lucide-react-native';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { ScreenHeader, HeaderButton } from '../../../components/ScreenHeader';
import { Section, Row, IconTile, Toggle, ios, ui } from '../../../components/ui';

/** Teléfono y aviso por WhatsApp — pantalla empujada, como Ajustes de iOS. */
export default function ContactoScreen() {
  const { user, updateProfile } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const toast = useToast();

  const [phone, setPhone] = useState(user?.phone ?? '');
  const [optIn, setOptIn] = useState(!!user?.whatsapp_opt_in);
  const [savingPhone, setSavingPhone] = useState(false);
  const [togglingOptIn, setTogglingOptIn] = useState(false);

  const phoneDirty = phone.trim() !== (user?.phone ?? '');

  const handleSavePhone = async () => {
    if (savingPhone) return;
    setSavingPhone(true);
    try {
      await updateProfile({ phone: phone.trim() || null });
      haptic.success();
      toast.success('Teléfono guardado');
    } catch {
      haptic.error();
      toast.error('No se pudo guardar el teléfono. Intentá de nuevo.');
    } finally {
      setSavingPhone(false);
    }
  };

  const handleToggle = async (next: boolean) => {
    setOptIn(next);
    setTogglingOptIn(true);
    try {
      await updateProfile({ whatsapp_opt_in: next });
    } catch {
      setOptIn(!next); // revertir en caso de error
      toast.error('No se pudo actualizar la preferencia. Intentá de nuevo.');
    } finally {
      setTogglingOptIn(false);
    }
  };

  const guardar = useMemo(
    () => (savingPhone
      ? <ActivityIndicator color={c.brand} />
      : <HeaderButton label="Guardar" onPress={handleSavePhone} disabled={!phoneDirty} />),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savingPhone, phoneDirty, phone, c.brand],
  );

  if (!user) return null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader title="Contacto y avisos" right={guardar} />

      <Section header="Teléfono" footer="Formato internacional, con código de país.">
        <View style={s.campoFila}>
          <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Celular</Text>
          <TextInput
            style={[ios.body, s.input, { color: c.text }]}
            value={phone}
            onChangeText={setPhone}
            placeholder="+54 9 11 5555 1234"
            placeholderTextColor={c.textFaint}
            keyboardType="phone-pad"
            autoCapitalize="none"
            textContentType="telephoneNumber"
            returnKeyType="done"
            onSubmitEditing={handleSavePhone}
            accessibilityLabel="Teléfono celular"
          />
        </View>
      </Section>

      {/* Solo WhatsApp: es el único canal que el perfil guarda hoy
          (`whatsapp_opt_in`). Push se maneja en Notificaciones. */}
      <Section header="Avisos" footer="Vencimientos y turnos. Según tu plan." separatorIndent={58}>
        <Row
          title="WhatsApp"
          subtitle="Recordatorios a tu celular"
          left={<IconTile color={c.sys.green}><MessageCircle size={18} color="#FFFFFF" strokeWidth={2.2} /></IconTile>}
          right={<Toggle value={optIn} onValueChange={handleToggle} disabled={togglingOptIn} />}
        />
      </Section>
    </ScrollView>
  );
}

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16 },
  etiqueta: { width: 92 },
  input: { flex: 1, paddingVertical: 14 },
});
