import { useState } from 'react';
import { View, Text, StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Keyboard, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import api from '../../lib/api';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackBar, BotonAcceso, CampoLinea, TituloPunto } from '../../components/auth-dark';
import { ios } from '../../components/ui';

/** Entrada escalonada de los bloques, igual que en Ingresar. */
const entra = (orden: number) => FadeIn.delay(40 + orden * 40).duration(260);

export default function OlvideContrasenaScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  // Se llega desde Ingresar: volver es sacar esta pantalla, no apilar otro login encima.
  const volverAIngresar = () => {
    haptic.selection();
    if (router.canGoBack()) router.back();
    else router.replace('/(auth)/login');
  };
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
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <AuthBackBar />

          {sent ? (
            // Enviado: mismo esqueleto, sin campo. El mail va entero pero no rompe la línea.
            <Animated.View key="enviado" entering={FadeIn.duration(320)} style={s.cuerpo}>
              <TituloPunto style={s.titulo}>Revisá tu mail</TituloPunto>
              <Text style={s.bajada}>
                Si <Text style={s.fuerte}>{email.trim()}</Text> tiene cuenta, te llega el enlace.
              </Text>
              <View style={s.nota}>
                <View style={s.notaLinea} />
                <Text style={s.notaTexto}>¿No llegó? Mirá en correo no deseado.</Text>
              </View>
              <View style={s.botones}>
                <BotonAcceso title="Ingresar" onPress={volverAIngresar} />
              </View>
            </Animated.View>
          ) : (
            <View key="pedir" style={s.cuerpo}>
              <Animated.View entering={entra(0)}>
                <TituloPunto style={s.titulo}>Recuperá tu contraseña</TituloPunto>
                <Text style={s.bajada}>Te mandamos un enlace para crear una nueva.</Text>
              </Animated.View>

              {error ? (
                <Animated.Text
                  entering={FadeIn.duration(200)}
                  style={[ios.subhead, { color: c.danger, marginTop: 12, marginBottom: -8 }]}
                  accessibilityLiveRegion="polite"
                >
                  {error}
                </Animated.Text>
              ) : null}

              <Animated.View entering={entra(1)}>
                <CampoLinea
                  nombre="Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  textContentType="username"
                  autoComplete="username"
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                />
              </Animated.View>

              <Animated.View entering={entra(2)} style={s.botones}>
                <BotonAcceso title="Enviar enlace" onPress={() => { void handleSubmit(); }} loading={loading} />
                <Pressable onPress={volverAIngresar} style={s.volver} hitSlop={8} accessibilityRole="link">
                  <Text style={s.volverTexto}>Ya me acordé</Text>
                </Pressable>
              </Animated.View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Gris fijo del acceso (siempre sobre negro, no sigue el tema). */
const GRIS = '#8E8E93';

const s = StyleSheet.create({
  scroll: { flexGrow: 1 },
  cuerpo: { flex: 1, paddingHorizontal: 24 },
  titulo: { marginTop: 26, marginBottom: 10 },
  bajada: { color: GRIS, fontSize: 17, lineHeight: 23, letterSpacing: -0.3 },
  fuerte: { color: '#FFFFFF', fontWeight: '600' },
  nota: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 28 },
  notaLinea: { width: 28, height: 2, borderRadius: 2, backgroundColor: '#3A3A3C' },
  notaTexto: { flex: 1, color: GRIS, fontSize: 15, lineHeight: 20 },
  // marginTop auto: el botón queda abajo y sube con el teclado.
  botones: { marginTop: 'auto', paddingTop: 24, gap: 6 },
  volver: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  volverTexto: {
    color: '#FFFFFF', fontSize: 15, fontWeight: '600',
    textDecorationLine: 'underline', textDecorationColor: 'rgba(255,255,255,0.45)',
  },
});
