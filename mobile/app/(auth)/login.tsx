import { useState, useMemo, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable,
  KeyboardAvoidingView, Platform, ScrollView, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Eye, EyeOff, ScanFace } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackground, BrandMark, PieLegal } from '../../components/auth-dark';
import { mostrarCortina, ocultarCortina } from '../../components/IngresoCurtain';
import { loginBiometrico, mensajeBiometrico, guardarCredencialesBiometricas, hayCredencialesGuardadas, biometriaDisponible } from '../../lib/biometria';
import { BottomSheet } from '../../components/BottomSheet';
import { Button, Separator, Row, ios, ui } from '../../components/ui';
import { CampoFila, Grupo } from '../../components/gestion/Campos';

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
      setTimeout(() => ocultarCortina(), 250);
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
      setTimeout(() => ocultarCortina(), 250);
    } catch {
      ocultarCortina();
      setError('Email o contraseña incorrectos.');
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <AuthBackground />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {/* Marca: ícono de la app + nombre + promesa, centrado en el aire sobrante */}
          <Animated.View style={s.hero} entering={FadeIn.duration(420)}>
            <BrandMark size={96} />
            <Text style={[ios.largeTitle, { color: c.text, marginTop: 20 }]} accessibilityRole="header">HandicApp</Text>
            <Text style={[ios.body, { color: c.textMuted, marginTop: 4 }]}>Tus caballos, al día.</Text>
          </Animated.View>

          {error ? (
            <Animated.Text
              entering={FadeIn.duration(200)}
              style={[ios.subhead, { color: c.danger, textAlign: 'center', marginBottom: 10, paddingHorizontal: 20 }]}
              accessibilityLiveRegion="polite"
            >
              {error}
            </Animated.Text>
          ) : null}

          {/* Campos en lista agrupada */}
          <Grupo style={s.grupo}>
            <CampoFila
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="tu@email.com"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              submitBehavior="submit"
            />
            <Separator />
            <CampoFila
              ref={passwordRef}
              label="Contraseña"
              value={password}
              onChangeText={setPassword}
              placeholder="Requerida"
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
                  {showPassword ? <EyeOff size={20} color={c.textMuted} /> : <Eye size={20} color={c.textMuted} />}
                </Pressable>
              }
            />
          </Grupo>

          <Pressable
            onPress={() => { haptic.selection(); router.push('/(auth)/olvide-contrasena'); }}
            style={s.olvide}
            hitSlop={8}
            accessibilityRole="link"
          >
            <Text style={[ios.subhead, { color: c.brand }]}>Olvidé mi contraseña</Text>
          </Pressable>

          <View style={s.botones}>
            <Button title="Ingresar" onPress={() => { void handleLogin(); }} loading={loading} />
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
            <Button title="Crear cuenta" kind="secondary" onPress={() => router.push('/(auth)/registro')} />
            {__DEV__ ? <DevUserPicker onSelect={(e, p) => { setEmail(e); setPassword(p); }} /> : null}
          </View>

          <View style={s.pie}>
            <PieLegal />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 1 },
  // flexGrow + justifyContent: el bloque de marca se come el aire sobrante y
  // queda centrado en él; con el teclado abierto se comprime primero.
  hero: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 32 },
  grupo: { marginHorizontal: ui.inset },
  olvide: { alignSelf: 'flex-end', paddingHorizontal: 20, paddingVertical: 10 },
  botones: { marginHorizontal: ui.inset, gap: 12, marginTop: 8 },
  devBtn: { alignItems: 'center', paddingVertical: 8 },
  pie: { paddingHorizontal: 32, paddingTop: 28 },
});
