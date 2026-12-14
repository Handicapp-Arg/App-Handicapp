import { useState, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { ScreenHeader, HeaderButton } from '../../../components/ScreenHeader';
import { Section, ios, ui } from '../../../components/ui';
import { mensajeDelServidor } from '../../../lib/errores';

/** Teléfono de contacto — pantalla empujada, como Ajustes de iOS. */
export default function ContactoScreen() {
  const { user, updateProfile } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const toast = useToast();
  const router = useRouter();
  const navigation = useNavigation();

  const [phone, setPhone] = useState(user?.phone ?? '');
  const [savingPhone, setSavingPhone] = useState(false);

  const phoneDirty = phone.trim() !== (user?.phone ?? '');
  // Tras guardar con éxito el back es programático: el guardia no debe frenarlo.
  const guardado = useRef(false);
  // Salir con cambios sin guardar (atrás o gesto) pide confirmación.
  usePreventRemove(phoneDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const handleSavePhone = async () => {
    if (savingPhone || !phoneDirty) return;
    setSavingPhone(true);
    try {
      await updateProfile({ phone: phone.trim() || null });
      haptic.success();
      toast.success(phone.trim() ? 'Teléfono guardado' : 'Teléfono borrado');
      // Como en Ajustes: guardado, se vuelve al Perfil.
      guardado.current = true;
      if (router.canGoBack()) router.back();
    } catch (err) {
      haptic.error();
      toast.error(mensajeDelServidor(err, 'No se pudo guardar el teléfono. Intentá de nuevo.'));
    } finally {
      setSavingPhone(false);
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
      <ScreenHeader title="Teléfono" right={guardar} />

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
    </ScrollView>
  );
}

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16 },
  etiqueta: { width: 92 },
  input: { flex: 1, paddingVertical: 14 },
});
