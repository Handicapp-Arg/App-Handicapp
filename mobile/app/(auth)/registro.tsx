import { useState, useEffect, useMemo, useRef } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable,
  KeyboardAvoidingView, Platform, ScrollView, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Check, Eye, EyeOff, Home, Sprout, Stethoscope } from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackground, AuthBackBar, PieLegal } from '../../components/auth-dark';
import { Button, Separator, HorseGlyph, Toggle, ios, ui } from '../../components/ui';
import { CampoFila, Grupo } from '../../components/gestion/Campos';
import { useInvitationByToken, ROLE_LABELS } from '../../hooks/use-organizations';
import api from '../../lib/api';

/** Cómo se presenta cada rol en la elección: se habla de lo que hace la
 *  persona, no del nombre técnico del rol. */
const ROLE_INFO: Record<string, { label: string; titulo: string; desc: string }> = {
  propietario:     { label: 'Propietario',     titulo: 'Tengo caballos',          desc: 'Propietario' },
  establecimiento: { label: 'Establecimiento', titulo: 'Tengo una caballeriza',   desc: 'Haras, club o pensión' },
  veterinario:     { label: 'Veterinario',     titulo: 'Trabajo con caballos',    desc: 'Veterinario, herrero, jinete' },
};

function IconoRol({ rol, color }: { rol: string; color: string }) {
  if (rol === 'establecimiento') return <Home size={22} color={color} strokeWidth={2.2} />;
  if (rol === 'veterinario') return <Stethoscope size={22} color={color} strokeWidth={2.2} />;
  return <HorseGlyph size={24} color={color} />;
}

export default function RegistroScreen() {
  const { register } = useAuth();
  const { c } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { invitation: invitationToken } = useLocalSearchParams<{ invitation?: string }>();
  // Con invitación el rol lo define el link; ocultamos la elección.
  const { data: invitation } = useInvitationByToken(invitationToken || null);

  const apellidoRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verPassword, setVerPassword] = useState(false);
  const [role, setRole] = useState('propietario');
  const [esHaras, setEsHaras] = useState(false);
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (invitationToken) return;
    api.get('/roles').then(({ data }) => {
      const visible = data.filter((r: { name: string }) => r.name !== 'admin');
      setRoles(visible);
      if (visible.length > 0) setRole(visible[0].name);
    }).catch(() => {});
  }, [invitationToken]);

  // Prefijar el email de la invitación (debe coincidir en el backend).
  useEffect(() => {
    if (invitation?.email) setEmail(invitation.email);
  }, [invitation?.email]);

  const emailBloqueado = Boolean(invitation);
  const nombreCompleto = [nombre.trim(), apellido.trim()].filter(Boolean).join(' ');

  /** Fuerza de la contraseña, 0 a 4: solo indicador visual; la validación
   *  real sigue siendo la de siempre (mínimo 6 caracteres). */
  const fuerza = useMemo(() => {
    let n = 0;
    if (password.length >= 6) n++;
    if (password.length >= 10) n++;
    if (/\d/.test(password)) n++;
    if (/[^a-zA-Z0-9]/.test(password) || (/[a-z]/.test(password) && /[A-Z]/.test(password))) n++;
    return n;
  }, [password]);

  const handleRegister = async () => {
    Keyboard.dismiss();
    if (!nombreCompleto) { setError('Escribí tu nombre'); haptic.error(); return; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Revisá el email'); haptic.error(); return; }
    if (password.length < 6) { setError('La contraseña necesita al menos 6 caracteres'); haptic.error(); return; }
    if (!role) { setError('Elegí qué hacés con caballos'); haptic.error(); return; }
    setError('');
    setLoading(true);
    try {
      // Con invitación el backend deriva el rol de la invitación; role va como fallback.
      await register(
        email.trim().toLowerCase(), password, nombreCompleto, role, invitationToken || undefined,
        role === 'establecimiento' && esHaras && !invitationToken ? 'haras' : undefined,
      );
      haptic.success();
    } catch {
      setError('No se pudo crear la cuenta. El email puede estar en uso o no coincidir con la invitación.');
      haptic.error();
    } finally {
      setLoading(false);
    }
  };

  const rolesVisibles = roles.filter((r) => ROLE_INFO[r.name]);
  const colorFuerza = fuerza <= 1 ? c.sys.red : fuerza === 2 ? c.sys.orange : c.sys.green;

  return (
    <View style={{ flex: 1 }}>
      <AuthBackground />
      <AuthBackBar />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.titulo}>
            <Text style={[ios.largeTitle, { color: c.text }]} accessibilityRole="header">Crear cuenta</Text>
            <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
              {invitation ? 'Completá tus datos para entrar.' : 'Empezá a gestionar tus caballos.'}
            </Text>
          </View>

          {invitation ? (
            <View style={[s.invitacion, { backgroundColor: c.brandSoft }]}>
              <Text style={[ios.subhead, { color: c.text }]}>
                Te unís a <Text style={{ fontWeight: '600' }}>{invitation.organization.name}</Text> como{' '}
                <Text style={{ fontWeight: '600', color: c.brand }}>{ROLE_LABELS[invitation.role_in_org]}</Text>.
              </Text>
            </View>
          ) : null}

          {/* Tus datos */}
          <Text style={[ios.subhead, s.header, { color: c.text }]}>Tus datos</Text>
          <Grupo style={s.grupo}>
            <CampoFila
              label="Nombre"
              value={nombre}
              onChangeText={setNombre}
              placeholder="Requerido"
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              returnKeyType="next"
              onSubmitEditing={() => apellidoRef.current?.focus()}
              submitBehavior="submit"
            />
            <Separator />
            <CampoFila
              ref={apellidoRef}
              label="Apellido"
              value={apellido}
              onChangeText={setApellido}
              placeholder="Opcional"
              autoCapitalize="words"
              autoComplete="family-name"
              textContentType="familyName"
              returnKeyType="next"
              onSubmitEditing={() => (emailBloqueado ? passwordRef.current?.focus() : emailRef.current?.focus())}
              submitBehavior="submit"
            />
          </Grupo>
          <Text style={[ios.footnote, s.footer, { color: c.textMuted }]}>Así te reconocen los demás en la app.</Text>

          {/* Acceso */}
          <Text style={[ios.subhead, s.header, { color: c.text }]}>Acceso</Text>
          <Grupo style={s.grupo}>
            <CampoFila
              ref={emailRef}
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="tu@email.com"
              editable={!emailBloqueado}
              style={emailBloqueado ? { color: c.textMuted } : undefined}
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
              secureTextEntry={!verPassword}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="newPassword"
              autoComplete="new-password"
              returnKeyType="done"
              right={
                <Pressable
                  onPress={() => { haptic.selection(); setVerPassword((v) => !v); }}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                >
                  {verPassword ? <EyeOff size={20} color={c.textMuted} /> : <Eye size={20} color={c.textMuted} />}
                </Pressable>
              }
            />
          </Grupo>
          <View style={s.fuerza} accessibilityLabel={`Fuerza de la contraseña: ${fuerza} de 4`}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={[s.fuerzaTramo, { backgroundColor: i < fuerza ? colorFuerza : c.surfaceAlt }]} />
            ))}
          </View>
          <Text style={[ios.footnote, s.footer, { color: c.textMuted }]}>Seis caracteres o más, mejor con un número.</Text>

          {/* Rol (sin invitación) */}
          {!invitationToken && rolesVisibles.length > 0 ? (
            <>
              <Text style={[ios.subhead, s.header, { color: c.text }]}>¿Qué hacés con caballos?</Text>
              <View style={s.tarjetas} accessibilityRole="radiogroup">
                {rolesVisibles.map((r) => {
                  const info = ROLE_INFO[r.name];
                  const activo = role === r.name;
                  return (
                    <Pressable
                      key={r.id}
                      style={[s.tarjeta, { backgroundColor: c.surface, borderColor: activo ? c.selText : 'transparent' }]}
                      onPress={() => { haptic.selection(); setRole(r.name); }}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: activo }}
                      accessibilityLabel={`${info.titulo}, ${info.desc}`}
                    >
                      <View style={[s.tarjetaIcono, { backgroundColor: activo ? c.selSoft : c.surfaceAlt }]}>
                        <IconoRol rol={r.name} color={activo ? c.selText : c.textMuted} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[ios.headline, { color: c.text }]}>{info.titulo}</Text>
                        <Text style={[ios.subhead, { color: c.textMuted }]}>{info.desc}</Text>
                      </View>
                      <View style={[s.radio, activo ? { backgroundColor: c.brand, borderColor: c.brand } : { borderColor: c.borderStrong }]}>
                        {activo ? <Check size={14} color={c.onBrand} strokeWidth={3.2} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {role === 'establecimiento' ? (
                <View style={[s.haras, { backgroundColor: c.surface }]}>
                  <View style={[s.tarjetaIcono, { backgroundColor: esHaras ? c.brandSoft : c.surfaceAlt }]}>
                    <Sprout size={22} color={esHaras ? c.brand : c.textMuted} strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[ios.headline, { color: c.text }]}>Soy un haras</Text>
                    <Text style={[ios.subhead, { color: c.textMuted }]}>Me dedico a la cría</Text>
                  </View>
                  <Toggle value={esHaras} onValueChange={setEsHaras} />
                </View>
              ) : null}
              <Text style={[ios.footnote, s.footer, { color: c.textMuted }]}>Con esto armamos tu pantalla de inicio.</Text>
            </>
          ) : null}

          {error ? (
            <Animated.Text
              entering={FadeIn.duration(200)}
              style={[ios.subhead, { color: c.danger, textAlign: 'center', marginTop: 20, paddingHorizontal: 24 }]}
              accessibilityLiveRegion="polite"
            >
              {error}
            </Animated.Text>
          ) : null}

          <View style={s.acciones}>
            <Button title="Crear mi cuenta" onPress={() => { void handleRegister(); }} loading={loading} />
            <PieLegal prefijo="Al crearla aceptás los" />
            <View style={s.volverLogin}>
              <Text style={[ios.subhead, { color: c.textMuted }]}>¿Ya tenés cuenta? </Text>
              <Pressable
                onPress={() => { haptic.selection(); router.canGoBack() ? router.back() : router.replace('/(auth)/login'); }}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>Ingresar</Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  titulo: { paddingHorizontal: 20, paddingTop: 4 },
  invitacion: { marginHorizontal: ui.inset, marginTop: 16, borderRadius: 18, padding: 14 },
  header: { fontWeight: '600', paddingHorizontal: 36, marginTop: 22, marginBottom: 8 },
  grupo: { marginHorizontal: ui.inset },
  footer: { paddingHorizontal: 36, marginTop: 8 },
  fuerza: { flexDirection: 'row', gap: 4, marginHorizontal: 36, marginTop: 12 },
  fuerzaTramo: { flex: 1, height: 4, borderRadius: 2 },
  tarjetas: { marginHorizontal: ui.inset, gap: 12 },
  tarjeta: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 2,
  },
  haras: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 14, marginHorizontal: ui.inset, marginTop: 12 },
  tarjetaIcono: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  acciones: { marginHorizontal: ui.inset, marginTop: 28, gap: 16 },
  volverLogin: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
});
