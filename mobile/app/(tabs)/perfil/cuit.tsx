import { useState, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { useAuth } from '../../../lib/auth';
import { haptic } from '../../../lib/haptics';
import { useTheme } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { ScreenHeader, HeaderButton } from '../../../components/ScreenHeader';
import { Section, ios, ui } from '../../../components/ui';
import { mensajeDelServidor } from '../../../lib/errores';
import { validarCuit, formatearCuit, normalizarCuit } from '../../../../packages/shared/src/cuit';

/**
 * CUIT del veterinario firmante o del titular (propietario, establecimiento).
 * Sale en la libreta sanitaria que se entrega a SENASA.
 */
export default function CuitScreen() {
  const { user, updateProfile } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const router = useRouter();
  const navigation = useNavigation();

  const actual = user?.cuit ?? null;
  const [cuit, setCuit] = useState(actual ? formatearCuit(actual) : '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const dirty = (normalizarCuit(cuit) || null) !== actual;
  // Tras guardar con éxito el back es programático: el guardia no debe frenarlo.
  const guardado = useRef(false);
  // Salir con cambios sin guardar (atrás o gesto) pide confirmación.
  usePreventRemove(dirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const guardar = async () => {
    if (guardando || !dirty) return;
    const vacio = !normalizarCuit(cuit);
    const v = vacio ? null : validarCuit(cuit);
    if (v && !v.ok) { setError(v.error); haptic.error(); return; }
    const nuevo = v && v.ok ? v.cuit : null;
    setError('');
    setGuardando(true);
    try {
      await updateProfile({ cuit: nuevo });
      setCuit(nuevo ? formatearCuit(nuevo) : '');
      haptic.success();
      toast.success(nuevo ? 'CUIT guardado' : 'CUIT borrado');
      // Como en Ajustes: guardado, se vuelve al Perfil.
      guardado.current = true;
      if (router.canGoBack()) router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudo guardar el CUIT. Intentá de nuevo.'));
    } finally {
      setGuardando(false);
    }
  };

  const derecha = useMemo(
    () => (guardando
      ? <ActivityIndicator color={c.brand} />
      : <HeaderButton label="Guardar" onPress={guardar} disabled={!dirty} />),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [guardando, dirty, cuit, c.brand],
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
      <ScreenHeader title="CUIT" right={derecha} />

      <Section
        footer={error
          ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
          : 'Sale en la libreta sanitaria que se entrega a SENASA.'}
      >
        <View style={st.campoFila}>
          <Text style={[ios.body, st.etiqueta, { color: c.text }]}>CUIT</Text>
          <TextInput
            style={[ios.body, st.input, { color: c.text }]}
            value={cuit}
            onChangeText={(v) => { setCuit(v); if (error) setError(''); }}
            onBlur={() => { if (validarCuit(cuit).ok) setCuit(formatearCuit(cuit)); }}
            placeholder="XX-XXXXXXXX-X"
            placeholderTextColor={c.textFaint}
            keyboardType="number-pad"
            maxLength={13}
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={guardar}
            accessibilityLabel="CUIT"
          />
        </View>
      </Section>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16 },
  etiqueta: { width: 92 },
  input: { flex: 1, paddingVertical: 14 },
});
