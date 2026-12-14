import { useState, useEffect, useMemo, useRef } from 'react';
import {
  View, Text, TextInput, StyleSheet, Pressable,
  KeyboardAvoidingView, Platform, ScrollView, Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Check, Eye, EyeOff, Home, Stethoscope } from 'lucide-react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { AuthBackBar, BotonAcceso, CampoLinea, PieLegal, TituloPunto } from '../../components/auth-dark';
import { HorseGlyph, Toggle, ios } from '../../components/ui';
import { useInvitationByToken, ROLE_LABELS } from '../../hooks/use-organizations';
import api from '../../lib/api';
import { mostrarCortina, ocultarCortina } from '../../components/IngresoCurtain';

/** La misma regla que el servidor (backend/src/auth/dto/password.decorator):
 *  8 a 72 caracteres, con al menos una letra y un número. */
function problemaPassword(p: string): string | null {
  if (p.length < 8) return 'La contraseña necesita al menos 8 caracteres';
  if (p.length > 72) return 'La contraseña no puede superar 72 caracteres';
  if (!/[A-Za-z]/.test(p)) return 'La contraseña necesita al menos una letra';
  if (!/\d/.test(p)) return 'La contraseña necesita al menos un número';
  return null;
}

/** Mensaje claro según lo que contestó el servidor al crear la cuenta. */
function mensajeRegistro(err: unknown): string {
  const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } }).response;
  if (!res) return 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.';
  const msg = Array.isArray(res.data?.message) ? res.data?.message[0] : res.data?.message;
  if (res.status === 409) return 'Ya hay una cuenta con ese email. Ingresá con tu contraseña.';
  if (res.status === 400 && msg) return msg;
  if (res.status === 429) return 'Demasiados intentos. Esperá un minuto y probá de nuevo.';
  return 'No pudimos crear la cuenta. Probá de nuevo en un momento.';
}

/** Cómo se presenta cada rol en la elección: se habla de lo que hace la
 *  persona, no del nombre técnico del rol. */
const ROLE_INFO: Record<string, { label: string; titulo: string; desc: string }> = {
  propietario:     { label: 'Propietario',     titulo: 'Tengo caballos',          desc: 'Propietario' },
  establecimiento: { label: 'Establecimiento', titulo: 'Tengo una caballeriza',   desc: 'Haras, club o stud' },
  // Solo veterinario: quien elige esto queda con Matrícula y Certificar.
  // Jinete, peón y encargado entran con la invitación de su caballeriza.
  veterinario:     { label: 'Veterinario',     titulo: 'Soy veterinario',         desc: 'Atiendo caballos' },
};

/** Respaldo si la lista de roles no llega: las mismas tres opciones, en el mismo orden. */
const ROLES_FIJOS = Object.keys(ROLE_INFO).map((name) => ({ id: name, name }));

function IconoRol({ rol, color }: { rol: string; color: string }) {
  if (rol === 'establecimiento') return <Home size={22} color={color} strokeWidth={2.2} />;
  if (rol === 'veterinario') return <Stethoscope size={22} color={color} strokeWidth={2.2} />;
  return <HorseGlyph size={24} color={color} />;
}

/** Entrada escalonada de los bloques, igual que en Ingresar. */
const entra = (orden: number) => FadeIn.delay(40 + orden * 40).duration(260);

/** Alto de cada opción de rol: también reserva el lugar mientras llegan los roles. */
const ALTO_ROL = 72;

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
  // Sin opción marcada de entrada: la persona elige; no se preselecciona un rol.
  const [role, setRole] = useState('');
  const [esHaras, setEsHaras] = useState(false);
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);
  // Solo presentación: mientras llegan los roles se reserva su lugar (sin salto).
  const [rolesListos, setRolesListos] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Dos pasos: primero los datos, después qué hacés. Con invitación el rol ya viene: un solo paso.
  const [paso, setPaso] = useState<1 | 2>(1);
  const dosPasos = !invitationToken;

  useEffect(() => {
    if (invitationToken) return;
    api.get('/roles').then(({ data }) => {
      const visible = (data as { id: string; name: string }[]).filter((r) => ROLE_INFO[r.name]);
      // Sin opciones conocidas, las fijas: el paso 2 nunca queda vacío.
      setRoles(visible.length > 0 ? visible : ROLES_FIJOS);
    }).catch(() => setRoles(ROLES_FIJOS)).finally(() => setRolesListos(true));
  }, [invitationToken]);

  // Prefijar el email de la invitación (debe coincidir en el backend).
  useEffect(() => {
    if (invitation?.email) setEmail(invitation.email);
  }, [invitation?.email]);

  // El aviso de error se va apenas la persona corrige algo.
  useEffect(() => { setError(''); }, [nombre, apellido, email, password, role]);

  const emailBloqueado = Boolean(invitation);
  const nombreCompleto = [nombre.trim(), apellido.trim()].filter(Boolean).join(' ');

  /** Fuerza de la contraseña, 1 a 4: solo indicador visual. Mientras no
   *  cumpla la regla del servidor (`problemaPassword`) queda en «débil». */
  const fuerza = useMemo(() => {
    if (problemaPassword(password)) return 1;
    let n = 2;
    if (password.length >= 12) n++;
    if (/[^a-zA-Z0-9]/.test(password) || (/[a-z]/.test(password) && /[A-Z]/.test(password))) n++;
    return n;
  }, [password]);
  // Semáforo como en cualquier app: rojo, naranja, amarillo, verde.
  const NIVEL = [
    { color: LINEA, texto: '' },
    { color: '#FF453A', texto: 'Débil' },
    { color: '#FF9F0A', texto: 'Regular' },
    { color: '#FFD60A', texto: 'Buena' },
    { color: '#30D158', texto: 'Fuerte' },
  ][password ? Math.max(fuerza, 1) : 0];

  const datosValidos = () => {
    if (!nombreCompleto) { setError('Escribí tu nombre'); haptic.error(); return false; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Revisá el email'); haptic.error(); return false; }
    const problema = problemaPassword(password);
    if (problema) { setError(problema); haptic.error(); return false; }
    return true;
  };

  const continuar = () => {
    Keyboard.dismiss();
    if (!datosValidos()) return;
    setError('');
    setPaso(2);
  };

  const handleRegister = async () => {
    Keyboard.dismiss();
    if (!datosValidos()) { setPaso(1); return; }
    if (!role && !invitationToken) { setError('Elegí una opción'); haptic.error(); return; }
    setError('');
    setLoading(true);
    // Misma entrada que Ingresar: la cortina negra tapa el paso a la app.
    mostrarCortina();
    try {
      // Con invitación el backend deriva el rol de la invitación; role va como fallback.
      await register(
        email.trim().toLowerCase(), password, nombreCompleto, role || 'propietario', invitationToken || undefined,
        role === 'establecimiento' && esHaras && !invitationToken ? 'haras' : undefined,
      );
      haptic.success();
      // La guardia de rutas ya llevó al inicio del rol: se revela con calma.
      setTimeout(ocultarCortina, 250);
    } catch (err) {
      ocultarCortina();
      const msg = mensajeRegistro(err);
      setError(msg);
      haptic.error();
      // Si el problema es del email o la contraseña, se vuelve a esos campos.
      if (dosPasos && /email|contraseña|invitaci/i.test(msg)) setPaso(1);
    } finally {
      setLoading(false);
    }
  };

  const rolesVisibles = roles.filter((r) => ROLE_INFO[r.name]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000000' }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={[s.scroll, { paddingBottom: insets.bottom + 16 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          <AuthBackBar fallback="/(auth)/bienvenida" onBack={paso === 2 ? () => { setError(''); setPaso(1); } : undefined} />

          <View style={s.cuerpo}>
            <Animated.View key={`titulo-${paso}`} entering={paso === 1 ? entra(0) : FadeIn.duration(220)}>
              <TituloPunto style={s.titulo}>{paso === 2 ? '¿Qué hacés?' : 'Creá tu cuenta'}</TituloPunto>
              {invitation ? (
                <Text style={s.invitacion} numberOfLines={3}>
                  Te unís a <Text style={s.invitacionFuerte}>{invitation.organization.name}</Text> como{' '}
                  <Text style={s.invitacionFuerte}>{ROLE_LABELS[invitation.role_in_org]}</Text>.
                </Text>
              ) : null}
            </Animated.View>

            {/* Los campos del paso 1 siguen montados (ocultos) en el paso 2: así
                iOS ofrece «¿Guardar contraseña?» recién al crear la cuenta, con
                el email como usuario, y no al tocar Continuar. */}
            <View
              style={paso === 2 ? s.oculto : undefined}
              pointerEvents={paso === 2 ? 'none' : 'auto'}
              accessibilityElementsHidden={paso === 2}
              importantForAccessibility={paso === 2 ? 'no-hide-descendants' : 'auto'}
            >
            <Animated.View entering={entra(1)}>
              <CampoLinea
                nombre="Nombre"
                value={nombre}
                onChangeText={setNombre}
                autoCapitalize="words"
                autoComplete="given-name"
                textContentType="givenName"
                returnKeyType="next"
                onSubmitEditing={() => apellidoRef.current?.focus()}
                submitBehavior="submit"
              />
              <CampoLinea
                ref={apellidoRef}
                nombre="Apellido"
                value={apellido}
                onChangeText={setApellido}
                autoCapitalize="words"
                autoComplete="family-name"
                textContentType="familyName"
                returnKeyType="next"
                onSubmitEditing={() => (emailBloqueado ? passwordRef.current?.focus() : emailRef.current?.focus())}
                submitBehavior="submit"
              />
            </Animated.View>

            <Animated.View entering={entra(2)}>
              <CampoLinea
                ref={emailRef}
                nombre="Email"
                value={email}
                onChangeText={setEmail}
                editable={!emailBloqueado}
                style={emailBloqueado ? s.bloqueado : undefined}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                // «username» (no emailAddress): es lo que iOS guarda como
                // usuario junto a la contraseña nueva en el llavero.
                textContentType="username"
                autoComplete="username"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                submitBehavior="submit"
              />
              <CampoLinea
                ref={passwordRef}
                nombre="Contraseña"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!verPassword}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                autoComplete="new-password"
                passwordRules="minlength: 8; maxlength: 72; required: lower; required: digit;"
                returnKeyType={dosPasos ? 'next' : 'go'}
                onSubmitEditing={() => (dosPasos ? continuar() : void handleRegister())}
                submitBehavior="blurAndSubmit"
                right={
                  <Pressable
                    onPress={() => { haptic.selection(); setVerPassword((v) => !v); }}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  >
                    {verPassword ? <EyeOff size={22} color={GRIS} /> : <Eye size={22} color={GRIS} />}
                  </Pressable>
                }
              />
              {/* Fuerza: cuatro tramos que se pintan según el nivel (rojo a verde). */}
              <View style={s.fuerza} accessibilityLabel={NIVEL.texto ? `Contraseña ${NIVEL.texto.toLowerCase()}` : 'Fuerza de la contraseña'}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={[s.fuerzaTramo, { backgroundColor: password && i < Math.max(fuerza, 1) ? NIVEL.color : LINEA }]} />
                ))}
              </View>
              <Text style={[s.fuerzaTexto, NIVEL.texto ? { color: NIVEL.color } : s.fuerzaAyuda]}>
                {NIVEL.texto || 'Mínimo 8 caracteres, con letras y números'}
              </Text>
            </Animated.View>
            </View>

            {/* Paso 2: rol (sin invitación) */}
            {paso === 2 && (!rolesListos || rolesVisibles.length > 0) ? (
              <Animated.View entering={entra(1)} style={s.roles}>
                {rolesVisibles.length === 0 ? (
                  // Lugar reservado para las tres opciones mientras llegan.
                  <View style={{ height: ALTO_ROL * 3 }} />
                ) : (
                  <View accessibilityRole="radiogroup">
                    {rolesVisibles.map((r) => {
                      const info = ROLE_INFO[r.name];
                      const activo = role === r.name;
                      return (
                        <Pressable
                          key={r.id}
                          style={s.rol}
                          onPress={() => { haptic.selection(); setRole(r.name); }}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: activo }}
                          accessibilityLabel={`${info.titulo}, ${info.desc}`}
                        >
                          <View style={s.rolIcono}>
                            <IconoRol rol={r.name} color="#FFFFFF" />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={[ios.headline, { color: '#FFFFFF' }]} numberOfLines={1}>{info.titulo}</Text>
                            <Text style={[ios.subhead, { color: GRIS }]} numberOfLines={1}>{info.desc}</Text>
                          </View>
                          {/* Elegir es neutro (blanco sobre negro); el marrón queda para el CTA. */}
                          <View style={[s.radio, activo ? { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' } : null]}>
                            {activo ? <Check size={14} color="#000000" strokeWidth={3.2} /> : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {role === 'establecimiento' && rolesVisibles.length > 0 ? (
                  <Animated.View entering={FadeIn.duration(200)} style={s.haras}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[ios.headline, { color: '#FFFFFF' }]}>Soy un haras</Text>
                      <Text style={[ios.subhead, { color: GRIS }]}>Me dedico a la cría</Text>
                    </View>
                    <Toggle value={esHaras} onValueChange={setEsHaras} />
                  </Animated.View>
                ) : null}
                {rolesVisibles.length > 0 ? (
                  <Text style={[ios.footnote, s.otrosRoles]}>
                    ¿Sos jinete o peón? Entrá con la invitación de tu caballeriza.
                  </Text>
                ) : null}
              </Animated.View>
            ) : null}

            <Animated.View entering={entra(4)} style={s.acciones}>
              {error ? (
                <Animated.Text
                  entering={FadeIn.duration(200)}
                  style={[ios.subhead, { color: c.danger }]}
                  accessibilityLiveRegion="polite"
                >
                  {error}
                </Animated.Text>
              ) : null}
              {dosPasos && paso === 1 ? (
                <BotonAcceso title="Continuar" onPress={continuar} />
              ) : (
                <>
                  <BotonAcceso title="Crear cuenta" onPress={() => { void handleRegister(); }} loading={loading} />
                  <PieLegal prefijo="Al crearla aceptás los" />
                </>
              )}
              {paso === 1 ? (
              <Pressable
                onPress={() => {
                  haptic.selection();
                  if (router.canGoBack()) { router.back(); return; }
                  // Sin pantalla atrás: al login, sin perder la invitación si la hay.
                  router.replace((invitationToken
                    ? `/(auth)/login?invitation=${encodeURIComponent(invitationToken)}`
                    : '/(auth)/login') as never);
                }}
                style={s.yaTengo}
                hitSlop={8}
                accessibilityRole="link"
              >
                <Text style={s.yaTengoTexto}>Ya tengo cuenta</Text>
              </Pressable>
              ) : null}
            </Animated.View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Grises fijos del acceso (siempre sobre negro, no siguen el tema). */
const GRIS = '#8E8E93';
const LINEA = '#3A3A3C';

const s = StyleSheet.create({
  scroll: { flexGrow: 1 },
  cuerpo: { flex: 1, paddingHorizontal: 24 },
  titulo: { marginTop: 26, marginBottom: 10 },
  invitacion: { color: GRIS, fontSize: 15, lineHeight: 20, marginBottom: 4 },
  invitacionFuerte: { color: '#FFFFFF', fontWeight: '600' },
  bloqueado: { color: GRIS },
  fuerza: { flexDirection: 'row', gap: 4, marginTop: 12 },
  fuerzaTramo: { flex: 1, height: 3, borderRadius: 2 },
  fuerzaTexto: { marginTop: 8, fontSize: 13, fontWeight: '600', minHeight: 18 },
  fuerzaAyuda: { color: GRIS, fontWeight: '400' },
  // Paso 2: los campos del paso 1 quedan montados pero fuera de la vista.
  oculto: { position: 'absolute', left: 24, right: 24, top: 0, opacity: 0 },
  roles: { marginTop: 6 },
  rol: {
    flexDirection: 'row', alignItems: 'center', gap: 14, height: ALTO_ROL,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: LINEA,
  },
  rolIcono: {
    width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  radio: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#545458',
    alignItems: 'center', justifyContent: 'center',
  },
  otrosRoles: { color: GRIS, marginTop: 14 },
  haras: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: ALTO_ROL },
  // marginTop auto: con poco contenido (invitación) el botón queda abajo.
  acciones: { marginTop: 'auto', paddingTop: 32, gap: 14 },
  yaTengo: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  yaTengoTexto: {
    color: '#FFFFFF', fontSize: 15, fontWeight: '600',
    textDecorationLine: 'underline', textDecorationColor: 'rgba(255,255,255,0.45)',
  },
});
