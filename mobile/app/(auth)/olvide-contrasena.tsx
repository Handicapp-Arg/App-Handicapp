import { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Keyboard, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { Check, KeyRound, Mail } from 'lucide-react-native';
import api from '../../lib/api';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackground, AuthBackBar } from '../../components/auth-dark';
import { Button, IconTile, ios, ui } from '../../components/ui';
import { CampoFila, Grupo } from '../../components/gestion/Campos';

export default function OlvideContrasenaScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    Keyboard.dismiss();
    if (!email.trim()) { setError('Ingresá tu email'); haptic.error(); return; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Revisá el email'); haptic.error(); return; }
    setError('');
    setLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
      setSent(true);
      haptic.success();
    } catch {
      setError('No se pudo procesar el pedido. Probá de nuevo.');
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <AuthBackground />
      <AuthBackBar />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{ flexGrow: 1 }} entering={FadeIn.duration(320)}>
            <View style={s.cabecera}>
              <View style={[s.icono, { backgroundColor: sent ? c.successSoft : c.brandSoft }]}>
                {sent
                  ? <Check size={36} color={c.success} strokeWidth={2.6} />
                  : <KeyRound size={34} color={c.brand} strokeWidth={2.2} />}
              </View>
              <Text style={[ios.title1, s.centro, { color: c.text, marginTop: 20 }]} accessibilityRole="header">
                {sent ? 'Revisá tu correo' : '¿Te olvidaste\nla contraseña?'}
              </Text>
              <Text style={[ios.body, s.centro, { color: c.textMuted, marginTop: 8 }]}>
                {sent
                  ? `Si hay una cuenta con ${email.trim()}, te llega el enlace para crear una contraseña nueva.`
                  : 'Poné tu email y te mandamos un enlace para crear una nueva.'}
              </Text>
            </View>

            {!sent ? (
              <>
                <Grupo style={s.grupo}>
                  <CampoFila
                    label="Email"
                    labelWidth={72}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="tu@email.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    autoComplete="email"
                    returnKeyType="go"
                    onSubmitEditing={handleSubmit}
                  />
                </Grupo>
                {error ? (
                  <Animated.Text
                    entering={FadeIn.duration(200)}
                    style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 8 }]}
                    accessibilityLiveRegion="polite"
                  >
                    {error}
                  </Animated.Text>
                ) : null}
                <Button title="Mandame el enlace" onPress={() => { void handleSubmit(); }} loading={loading} style={s.boton} />
              </>
            ) : null}

            {/* Ayuda: adelanta la duda que sigue al enviar. */}
            <View style={[s.ayuda, { backgroundColor: c.surface }]}>
              <IconTile color={c.sys.blue}><Mail size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>
              <View style={{ flex: 1 }}>
                <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>¿No te llegó?</Text>
                <Text style={[ios.subhead, { color: c.textMuted }]}>
                  Mirá en correo no deseado. Si igual no aparece, escribinos y lo resolvemos.
                </Text>
              </View>
            </View>
          </Animated.View>

          <View style={s.pie}>
            <Text style={[ios.subhead, { color: c.textMuted }]}>¿Te acordaste? </Text>
            <Pressable onPress={() => { haptic.selection(); router.replace('/(auth)/login'); }} hitSlop={8} accessibilityRole="link">
              <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Ingresar</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  cabecera: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 24, paddingBottom: 28 },
  icono: { width: 76, height: 76, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  centro: { textAlign: 'center' },
  grupo: { marginHorizontal: ui.inset },
  boton: { marginHorizontal: ui.inset, marginTop: 20 },
  ayuda: { flexDirection: 'row', gap: 12, marginHorizontal: ui.inset, marginTop: 28, borderRadius: 20, padding: 16 },
  pie: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingTop: 24 },
});
