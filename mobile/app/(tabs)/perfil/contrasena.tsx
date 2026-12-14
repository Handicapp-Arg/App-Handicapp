import { useState, useEffect, useMemo, useRef, type RefObject } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { Check, Circle, ScanFace } from 'lucide-react-native';

import { useAuth } from '../../../lib/auth';
import { ScreenHeader, HeaderButton } from '../../../components/ScreenHeader';
import { useToast } from '../../../components/Toast';
import { Section, Row, TileNeutro, Toggle, ios, ui } from '../../../components/ui';
import { haptic } from '../../../lib/haptics';
import { biometriaDisponible, hayCredencialesGuardadas, borrarCredencialesBiometricas } from '../../../lib/biometria';
import { useTheme, type ThemeColors } from '../../../lib/theme';

/**
 * Fuerza de la contraseña. Los dos primeros son la regla del servidor
 * (backend/src/auth/dto/password.decorator: 8+ caracteres, letras y números);
 * los otros dos son pistas para que quede más segura.
 */
const REQUISITOS = [
  { key: 'largo', label: 'Ocho caracteres o más', test: (v: string) => v.length >= 8 },
  { key: 'numero', label: 'Con letras y números', test: (v: string) => /\d/.test(v) && /[A-Za-z]/.test(v) },
  { key: 'mayus', label: 'Con una mayúscula', test: (v: string) => /[A-ZÁÉÍÓÚÑ]/.test(v) },
  { key: 'extra', label: 'Doce o más, mejor todavía', test: (v: string) => v.length >= 12 },
];

const FUERZA_LABEL = ['Muy débil', 'Débil', 'Aceptable', 'Buena', 'Fuerte'];

/** Cambiar contraseña — pantalla empujada, como Ajustes de iOS. */
export default function CambiarContrasenaScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { changePassword } = useAuth();
  const toast = useToast();

  const [current, setCurrent] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const nuevaRef = useRef<TextInput>(null);
  const confirmarRef = useRef<TextInput>(null);
  // Al guardar con éxito salimos con back: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  // Face ID: la app guarda las credenciales al entrar con contraseña. Acá se
  // puede APAGAR (borrar el llavero); encenderlo requiere una contraseña ya
  // verificada, así que eso pasa solo en el próximo ingreso manual.
  const [bioDisponible, setBioDisponible] = useState(false);
  const [bioActiva, setBioActiva] = useState(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [disp, guardadas] = await Promise.all([biometriaDisponible(), hayCredencialesGuardadas()]);
      if (!vivo) return;
      setBioDisponible(disp);
      setBioActiva(guardadas);
    })();
    return () => { vivo = false; };
  }, []);

  const isDirty = !!current || !!newPass || !!confirm;
  const canSubmit = !!current && !!newPass && !!confirm && !saving;

  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja).
  usePreventRemove(isDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const handleSave = async () => {
    if (saving) return;
    if (!current || !newPass || !confirm) { setError('Completá todos los campos'); haptic.error(); return; }
    if (newPass.length < 8) { setError('La nueva necesita al menos 8 caracteres'); haptic.error(); return; }
    if (!/\d/.test(newPass) || !/[A-Za-z]/.test(newPass)) { setError('La nueva necesita letras y números'); haptic.error(); return; }
    if (newPass !== confirm) { setError('Las contraseñas no coinciden'); haptic.error(); return; }
    setError('');
    setSaving(true);
    try {
      await changePassword(current, newPass);
      haptic.success();
      toast.success('Contraseña actualizada');
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } }).response;
      const msg = Array.isArray(res?.data?.message) ? res?.data?.message[0] : res?.data?.message;
      setError(
        !res ? 'No pudimos conectarnos. Revisá tu conexión y probá de nuevo.'
          : res.status === 403 ? 'La contraseña actual no es correcta.'
          : res.status === 400 && msg ? msg
          : 'No se pudo cambiar. Probá de nuevo.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBio = async (next: boolean) => {
    if (next) {
      // No guardamos credenciales sin verificar: se activa sola al entrar.
      toast.info('Se activa sola la próxima vez que entres con tu contraseña');
      return;
    }
    setBioActiva(false);
    await borrarCredencialesBiometricas();
    toast.success('Face ID desactivado');
  };

  const guardar = useMemo(
    () => (saving
      ? <ActivityIndicator color={c.brand} />
      : <HeaderButton label="Guardar" onPress={handleSave} disabled={!canSubmit} />),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saving, canSubmit, current, newPass, confirm, c.brand],
  );

  const cumplidos = REQUISITOS.filter((r) => r.test(newPass));
  const fuerza = newPass ? cumplidos.length : 0;
  const colorFuerza = fuerza >= 3 ? c.success : fuerza === 2 ? c.warning : c.danger;

  const campo = (
    ref: RefObject<TextInput | null> | null,
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    tipo: 'password' | 'newPassword',
    onSubmit: () => void,
    ultimo = false,
  ) => (
    <View style={s.campoFila}>
      <TextInput
        ref={ref ?? undefined}
        style={[ios.body, s.input, { color: c.text }]}
        value={value}
        onChangeText={onChange}
        secureTextEntry
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        autoComplete="off"
        textContentType={tipo}
        returnKeyType={ultimo ? 'go' : 'next'}
        onSubmitEditing={onSubmit}
        submitBehavior={ultimo ? 'blurAndSubmit' : 'submit'}
        accessibilityLabel={placeholder}
      />
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader title="Contraseña" right={guardar} />

      <Section header="La de ahora">
        {campo(null, current, setCurrent, 'Contraseña actual', 'password', () => nuevaRef.current?.focus())}
      </Section>

      <Section
        header="La nueva"
        footer={error ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text> : 'Mínimo 8 caracteres, con letras y números.'}
      >
        {campo(nuevaRef, newPass, setNewPass, 'Nueva contraseña', 'newPassword', () => confirmarRef.current?.focus())}
        {campo(confirmarRef, confirm, setConfirm, 'Repetir la nueva', 'newPassword', handleSave, true)}
      </Section>

      {/* Medidor: cuatro barras, una por pista cumplida, y las pistas. */}
      <Section header="Qué tan segura es" headerRight={newPass ? <Text style={[ios.subhead, { color: colorFuerza, fontWeight: '600' }]}>{FUERZA_LABEL[fuerza]}</Text> : undefined}>
        <View style={s.medidor}>
          {REQUISITOS.map((r, i) => (
            <View key={r.key} style={[s.medidorBarra, { backgroundColor: i < fuerza ? colorFuerza : c.surfaceAlt }]} />
          ))}
        </View>
        {REQUISITOS.map((r) => {
          const ok = r.test(newPass);
          return (
            <Row
              key={r.key}
              title={r.label}
              titleStyle={{ color: ok ? c.text : c.textMuted }}
              left={ok
                ? <Check size={20} color={c.success} strokeWidth={2.6} />
                : <Circle size={20} color={c.borderStrong} strokeWidth={2.2} />}
              minHeight={44}
            />
          );
        })}
      </Section>

      {bioDisponible ? (
        <Section footer={bioActiva ? 'Así no la escribís cada vez.' : 'Se activa cuando entrés con tu contraseña.'} separatorIndent={58}>
          <Row
            title="Entrar con Face ID"
            left={<TileNeutro Icon={ScanFace} />}
            right={<Toggle value={bioActiva} onValueChange={handleBio} />}
          />
        </Section>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  campoFila: { minHeight: ui.rowMin, paddingHorizontal: 16, justifyContent: 'center' },
  input: { paddingVertical: 14 },
  medidor: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 14 },
  medidorBarra: { flex: 1, height: 5, borderRadius: 3 },
});
