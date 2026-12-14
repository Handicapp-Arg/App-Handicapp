import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { FormSheet } from './FormSheet';
import { useToast } from './Toast';
import { Button, ios } from './ui';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';

/**
 * Borrar la cuenta (App Store 5.1.1(v)). Pide la contraseña y llama a
 * `DELETE /auth/me`; si sale bien cierra la sesión con el logout de siempre,
 * que ya limpia tokens y Face ID y vuelve al login.
 */
export function EliminarCuentaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { logout } = useAuth();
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
      haptic.success();
      onClose();
      toast.success('Tu cuenta se eliminó');
      await logout();
    } catch (err) {
      haptic.error();
      const res = (err as { response?: { status?: number; data?: { message?: string | string[] } } }).response;
      const msg = Array.isArray(res?.data?.message) ? res?.data?.message[0] : res?.data?.message;
      if (res?.status === 401 || res?.status === 403) setError('La contraseña es incorrecta');
      else if (res?.status === 400 && msg) setError(msg);
      else setError('No pudimos eliminar la cuenta. Probá de nuevo.');
      setEnviando(false);
    }
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Borrar cuenta"
      footer={(
        <Button
          title="Eliminar mi cuenta"
          kind="destructive"
          onPress={() => { void eliminar(); }}
          disabled={!password}
          loading={enviando}
          style={{ flex: 1 }}
        />
      )}
    >
      <Text style={s.explica}>
        Se borran tus datos personales y los caballos a tu nombre. No se puede deshacer.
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
