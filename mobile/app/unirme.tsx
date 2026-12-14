import { useRef, useState } from 'react';
import { View, Text, StyleSheet, TextInput, Pressable, KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check } from 'lucide-react-native';
import { ScreenHeader } from '../components/ScreenHeader';
import { Routes } from '../lib/routes';
import { useToast } from '../components/Toast';
import { useRequestJoin } from '../hooks/use-organizations';
import { Section, Row, Button, ios, ui } from '../components/ui';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { mensajeDelServidor } from '../lib/errores';

/** El backend genera códigos de 8 caracteres (organizations/join-code.util.ts). */
const LARGO_CODIGO = 8;

/** Qué cambia al unirse, según quién pide entrar (propietario y veterinario son los que más lo usan). */
const LO_QUE_PASA: Record<'propietario' | 'veterinario' | 'otro', { lineas: string[]; pie: string }> = {
  propietario: {
    lineas: [
      'Tus caballos quedan en esa caballeriza',
      'Ves las facturas que te emitan',
      'Su gente puede cargar la rutina diaria',
    ],
    pie: 'Podés salir cuando quieras. Tus caballos y su historial siguen siendo tuyos.',
  },
  veterinario: {
    lineas: [
      'Ves los caballos que la caballeriza te asigne',
      'Lo que cargues queda en el historial de cada caballo',
    ],
    pie: 'Podés salir cuando quieras.',
  },
  otro: {
    lineas: [
      'Ves los caballos que te asignen',
      'Cargás el trabajo del día en su historial',
    ],
    pie: 'Podés salir cuando quieras.',
  },
};

export default function UnirmeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const toast = useToast();
  const requestJoin = useRequestJoin();
  const { user } = useAuth();
  const loQuePasa = LO_QUE_PASA[user?.role === 'propietario' || user?.role === 'veterinario' ? user.role : 'otro'];
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [foco, setFoco] = useState(false);
  // Un solo input real, invisible, detrás de las celdas: es lo que hace que el
  // teclado y el pegado funcionen sin pelear con ocho campos encadenados.
  const inputRef = useRef<TextInput>(null);

  const mensajeRef = useRef<TextInput>(null);
  // El botón se habilita recién con el código completo: con menos, el
  // servidor siempre lo rechaza.
  const canSubmit = code.trim().length === LARGO_CODIGO && !requestJoin.isPending;

  const handleSubmit = () => {
    if (!canSubmit) return;
    requestJoin.mutate(
      { join_code: code.trim(), message: message.trim() || undefined },
      {
        onSuccess: () => {
          haptic.success();
          toast.success('Pedido enviado');
          router.back();
        },
        onError: (err) => {
          haptic.error();
          toast.error(mensajeDelServidor(err, 'No se pudo enviar. Revisá el código.'));
        },
      },
    );
  };

  const celdas = Array.from({ length: LARGO_CODIGO }, (_, i) => code[i] ?? '');
  const activa = Math.min(code.length, LARGO_CODIGO - 1);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader title="Unirme a una caballeriza" backTo={Routes.mas} />

        <Text style={[ios.subhead, s.lead, { color: c.textMuted }]}>
          Poné el código que te pasó la caballeriza. Son ocho caracteres.
        </Text>

        {/* Celdas del código */}
        <Pressable
          style={s.celdas}
          onPress={() => { haptic.selection(); inputRef.current?.focus(); }}
          accessibilityRole="button"
          accessibilityLabel={`Código de invitación${code ? `: ${code.split('').join(' ')}` : ''}`}
        >
          {celdas.map((ch, i) => (
            <View
              key={i}
              style={[
                s.celda,
                { backgroundColor: c.surface, borderColor: foco && i === activa ? c.text : 'transparent' },
              ]}
            >
              <Text style={[ios.title2, { color: c.text, fontVariant: ['tabular-nums'] }]}>{ch}</Text>
            </View>
          ))}
          <TextInput
            ref={inputRef}
            style={s.inputOculto}
            value={code}
            onChangeText={(v) => setCode(v.toUpperCase().replace(/\s/g, '').slice(0, LARGO_CODIGO))}
            onFocus={() => setFoco(true)}
            onBlur={() => setFoco(false)}
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus
            maxLength={LARGO_CODIGO}
            keyboardType="default"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => mensajeRef.current?.focus()}
          />
        </Pressable>

        <Section header="Mensaje (opcional)">
          <TextInput
            ref={mensajeRef}
            style={[ios.body, s.mensaje, { color: c.text }]}
            value={message}
            onChangeText={setMessage}
            placeholder="Contales quién sos"
            placeholderTextColor={c.textFaint}
            selectionColor={c.brand}
            multiline
            accessibilityLabel="Mensaje para la caballeriza"
          />
        </Section>

        <Section header="Al unirte" footer={loQuePasa.pie}>
          {loQuePasa.lineas.map((linea) => (
            <Row key={linea} title={linea} numberOfLines={2} left={<Check size={20} color={c.brand} strokeWidth={2.6} />} />
          ))}
        </Section>
      </ScrollView>

      <View style={[s.footer, { paddingBottom: insets.bottom + 12, backgroundColor: c.bg }]}>
        <Button title="Pedir ingreso" onPress={handleSubmit} disabled={!canSubmit} loading={requestJoin.isPending} accessibilityLabel="Enviar el pedido para unirme" />
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  lead: { paddingHorizontal: 20, marginTop: 4 },
  celdas: { flexDirection: 'row', gap: 6, marginTop: 20, marginHorizontal: ui.inset },
  celda: { flex: 1, height: 56, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  // Invisible pero presente: si lo sacamos del layout, iOS no abre el teclado.
  inputOculto: { position: 'absolute', opacity: 0, width: '100%', height: '100%' },
  mensaje: { minHeight: 88, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
  footer: { paddingHorizontal: ui.inset, paddingTop: 8 },
});
