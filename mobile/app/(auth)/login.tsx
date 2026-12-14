import { useState, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable,
  KeyboardAvoidingView, Platform, ScrollView, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Eye, EyeOff, ScanFace } from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackBar, BotonAcceso, CampoLinea, TituloPunto } from '../../components/auth-dark';
import { mostrarCortina, ocultarCortina } from '../../components/IngresoCurtain';
import { loginBiometrico, mensajeBiometrico, guardarCredencialesBiometricas, hayCredencialesGuardadas, biometriaDisponible } from '../../lib/biometria';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Separator, Row, ios } from '../../components/ui';
import { Grupo } from '../../components/gestion/Campos';

type DevUser = { email: string; password: string; name: string; role: string };

/**
 * Las cuentas de prueba viven en `lib/dev-usuarios.ts` y se cargan SOLO en
 * desarrollo. El `require` adentro de `if (__DEV__)` es a propósito: en el
 * bundle de producción Metro pliega `__DEV__` a `false`, borra la rama y el
 * archivo con las credenciales ni siquiera se empaqueta.
 */
function cargarDevUsers(): DevUser[] {
  if (__DEV__) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return (require('../../lib/dev-usuarios') as { DEV_USERS: DevUser[] }).DEV_USERS;
  }
  return [];
}

/** Solo en desarrollo (`__DEV__`): nunca aparece en el build de producción. */
function DevUserPicker({ onSelect }: { onSelect: (email: string, password: string) => void }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false);
  const devUsers = useMemo(cargarDevUsers, []);
  return (
    <>
      <Pressable style={s.devBtn} onPress={() => setOpen(true)} accessibilityRole="button">
        <Text style={[ios.footnote, { color: c.textFaint }]}>Acceso rápido · dev</Text>
      </Pressable>
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Acceso rápido · dev">
        <Grupo style={{ marginBottom: 8 }}>
          {devUsers.map((u, i) => (
            <View key={u.email}>
              {i > 0 ? <Separator /> : null}
              <Row title={u.role} value={u.email} onPress={() => { onSelect(u.email, u.password); setOpen(false); }} />
            </View>
          ))}
        </Grupo>
      </BottomSheet>
    </>
  );
}

export default function LoginScreen() {
  const { login } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const passwordRef = useRef<TextInput>(null);
  // Llegó desde un link de invitación con «Ya tengo cuenta»: al entrar se vuelve a ella para aceptarla.
  const { invitation: invitationToken } = useLocalSearchParams<{ invitation?: string }>();

  /**
   * Después de entrar. La guardia de rutas (lib/auth) ya manda al inicio del rol
   * apenas se publica el usuario; con invitación, una vez hecho eso, se abre la
   * invitación encima (mismo momento en que se levanta la cortina).
   */
  const alEntrar = () => {
    setTimeout(() => {
      ocultarCortina();
      if (invitationToken) router.push(`/invitacion/${encodeURIComponent(invitationToken)}` as never);
    }, 250);
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  /** Solo se prende si el Face ID automático no entró: ver el botón más abajo. */
  const [bioReintento, setBioReintento] = useState(false);

  /**
   * `silencioso` es para el intento automático al abrir la pantalla: ahí no
   * corresponde mostrar ningún cartel, porque el usuario no pidió nada. Cuando
   * toca el botón a propósito, sí tiene que enterarse de qué pasó.
   */
  const entrarConBiometria = async (silencioso = false) => {
    const r = await loginBiometrico();
    if (!r.ok) {
      // Quedó a mitad de camino: recién ahora ofrecemos reintentar a mano.
      if (r.motivo === 'cancelado' || r.motivo === 'fallo') setBioReintento(true);
      if (!silencioso) {
        const msg = mensajeBiometrico(r.motivo);
        if (msg) { setError(msg); haptic.error(); }
      }
      return;
    }
    setLoading(true);
    mostrarCortina();
    try {
      await login(r.email, r.password);
      haptic.success();
      alEntrar();
    } catch {
      ocultarCortina();
      setError('No pudimos ingresar con Face ID. Probá con tu contraseña.');
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  // Al abrir el login, si ya hay una contraseña guardada, la cara se lee sola.
  // Va en silencio: el usuario todavía no pidió nada, y si cancela no hay que
  // retarlo con un cartel — alcanza con ofrecerle el botón de reintento.
  useEffect(() => {
    (async () => {
      if (!(await biometriaDisponible())) return;
      if (await hayCredencialesGuardadas()) void entrarConBiometria(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (!email || !password) { setError('Completá el email y la contraseña'); haptic.error(); return; }
    setError('');
    setLoading(true);
    mostrarCortina();
    try {
      await login(email.trim().toLowerCase(), password);
      void guardarCredencialesBiometricas(email.trim().toLowerCase(), password);
      haptic.success();
      // La navegación al Home ya ocurrió por debajo: revelarla con calma.
      alEntrar();
    } catch (err) {
      ocultarCortina();
      const status = (err as { response?: { status?: number } }).response?.status;
      setError(
        !status ? 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.'
          : status === 429 ? 'Demasiados intentos. Esperá un minuto y probá de nuevo.'
          : 'Email o contraseña incorrectos.',
      );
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
          <AuthBackBar fallback="/(auth)/bienvenida" />

          <View style={s.cuerpo}>
            <Animated.View entering={entra(0)}>
              <TituloPunto style={{ marginTop: 26, marginBottom: 22 }}>Ingresá</TituloPunto>
            </Animated.View>

            {error ? (
              <Animated.Text
                entering={FadeIn.duration(200)}
                style={[ios.subhead, { color: c.danger, marginBottom: 4 }]}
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
                // «username»: iOS ofrece la cuenta guardada del llavero y la
                // asocia con la contraseña de abajo.
                textContentType="username"
                autoComplete="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                submitBehavior="submit"
              />
            </Animated.View>
            <Animated.View entering={entra(2)}>
              <CampoLinea
                ref={passwordRef}
                nombre="Contraseña"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="password"
                returnKeyType="go"
                onSubmitEditing={handleLogin}
                right={
                  <Pressable
                    onPress={() => { haptic.selection(); setShowPassword((v) => !v); }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {showPassword ? <EyeOff size={22} color="#8E8E93" /> : <Eye size={22} color="#8E8E93" />}
                  </Pressable>
                }
              />
              <Pressable
                onPress={() => { haptic.selection(); router.push('/(auth)/olvide-contrasena'); }}
                style={s.olvide}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={s.olvideTexto}>Olvidé mi contraseña</Text>
              </Pressable>
            </Animated.View>

            <Animated.View entering={entra(3)} style={s.botones}>
              {/*
                El botón de Face ID NO se muestra en el camino normal: al abrir el
                login la cara ya se lee sola y se entra. Aparece únicamente cuando
                ese intento automático no entró (lo cancelaste), para reintentar.
              */}
              {bioReintento ? (
                <Button
                  title="Ingresar con Face ID"
                  kind="gray"
                  icon={<ScanFace size={20} color={c.text} strokeWidth={2} />}
                  onPress={() => { void entrarConBiometria(); }}
                />
              ) : null}
              <BotonAcceso title="Continuar" onPress={() => { void handleLogin(); }} loading={loading} />
              {__DEV__ ? <DevUserPicker onSelect={(e, p) => { setEmail(e); setPassword(p); }} /> : null}
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Entrada escalonada de los bloques al llegar desde la bienvenida. */
const entra = (orden: number) => FadeIn.delay(40 + orden * 40).duration(260);

const s = StyleSheet.create({
  scroll: { flexGrow: 1 },
  cuerpo: { flex: 1, paddingHorizontal: 24 },
  olvide: { alignSelf: 'flex-start', paddingVertical: 16 },
  olvideTexto: {
    color: '#FFFFFF', fontSize: 15, fontWeight: '600',
    textDecorationLine: 'underline', textDecorationColor: 'rgba(255,255,255,0.45)',
  },
  // marginTop auto: el botón queda abajo y sube con el teclado.
  botones: { marginTop: 'auto', gap: 12, paddingTop: 24 },
  devBtn: { alignItems: 'center', paddingVertical: 8 },
});
