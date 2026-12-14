import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { FormSheet } from './FormSheet';
import { mostrarCortina, ocultarCortina } from './IngresoCurtain';
import { useToast } from './Toast';
import { Button, ios } from './ui';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';

/**
 * Borrar la cuenta (App Store 5.1.1(v)). Pide la contraseña (es la
 * confirmación) y llama a `DELETE /auth/me`; si sale bien cierra la sesión con
 * el logout de siempre (limpia tokens y Face ID) y termina en la Bienvenida,
 * no en Ingresar: la cuenta ya no existe. Todo el cambio de pantallas pasa
 * debajo de la cortina negra del acceso, sin flashes del Perfil vacío ni del
 * login de paso.
 */
export function EliminarCuentaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { logout } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);

  const [password, setPassword] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  // La hoja queda montada entre aperturas: se limpia al abrir.
  useEffect(() => {
    if (!visible) return;
    setPassword(''); setError(''); setEnviando(false);
  }, [visible]);

  const eliminar = async () => {
    if (!password || enviando) return;
    haptic.medium();
    setEnviando(true);
    setError('');
    try {
      await api.delete('/auth/me', { data: { password } });
    } catch (err) {
      haptic.error();
      const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } }).response;
      const msg = Array.isArray(res?.data?.message) ? res?.data?.message[0] : res?.data?.message;
      if (res?.status === 401 || res?.status === 403) setError('La contraseña es incorrecta');
      else if (res?.status === 400 && msg) setError(msg);
      else setError('No pudimos borrar la cuenta. Revisá tu conexión y probá de nuevo.');
      setEnviando(false);
      return;
    }
    // Borrada. De acá en más nada puede dejar la cortina puesta.
    haptic.success();
    mostrarCortina();
    onClose();
    try {
      // Sin consultas en vuelo: un 401 de la cuenta ya borrada dispararía el
      // cierre forzado, que manda a Ingresar en vez de la Bienvenida.
      await qc.cancelQueries();
      // `logout` deja la app en Ingresar; la cuenta ya no existe, así que se
      // sigue a la Bienvenida en el mismo tic (la cortina tapa el cambio).
      await logout().catch(() => {});
      router.replace('/(auth)/bienvenida');
    } finally {
      setTimeout(() => {
        ocultarCortina();
        toast.success('Tu cuenta se borró');
      }, 450);
    }
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Borrar cuenta"
      footer={(
        <Button
          title="Borrar mi cuenta"
          kind="destructive"
          onPress={() => { void eliminar(); }}
          disabled={!password}
          loading={enviando}
          style={{ flex: 1 }}
        />
      )}
    >
      <Text style={s.explica}>
        Se borran tus datos personales y los caballos a tu nombre, y se cierra la sesión en todos tus dispositivos. No se puede deshacer.{'\n\n'}Para confirmar, escribí tu contraseña.
      </Text>
      <View>
        <TextInput
          style={[ios.body, s.input, { color: c.text, backgroundColor: c.surfaceAlt }, error ? { borderColor: c.danger } : null]}
          value={password}
          onChangeText={(v) => { setPassword(v); if (error) setError(''); }}
          secureTextEntry
          placeholder="Tu contraseña"
          placeholderTextColor={c.textFaint}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={eliminar}
        />
        {error ? <Text style={s.error}>{error}</Text> : null}
      </View>
    </FormSheet>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  explica: { ...ios.subhead, color: c.textMuted, marginBottom: 8 },
  input: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 50, borderWidth: 1, borderColor: 'transparent' },
  error: { ...ios.footnote, color: c.danger, marginTop: 8 },
});
