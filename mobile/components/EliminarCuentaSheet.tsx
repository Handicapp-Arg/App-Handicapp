import { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet, ActivityIndicator } from 'react-native';
import { FormSheet } from './FormSheet';
import { PressableScale } from './PressableScale';
import { useToast } from './Toast';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';
import { useCommonStyles } from '../styles/common';
import { space, text } from '../styles/tokens';

/**
 * Borrar la cuenta (App Store 5.1.1(v)). Pide la contraseña y llama a
 * `DELETE /auth/me`; si sale bien cierra la sesión con el logout de siempre,
 * que ya limpia tokens y Face ID y vuelve al login.
 */
export function EliminarCuentaSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { logout } = useAuth();
  const toast = useToast();
  const { c } = useTheme();
  const { input, button } = useCommonStyles();
  const s = useMemo(() => makeStyles(c), [c]);

  const [password, setPassword] = useState('');
  const [focused, setFocused] = useState(false);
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
        <PressableScale
          style={[button.danger, { flex: 1 }, (!password || enviando) && s.apagado]}
          onPress={eliminar}
          disabled={!password || enviando}
          accessibilityRole="button"
          accessibilityLabel="Eliminar mi cuenta"
        >
          {enviando
            ? <ActivityIndicator color={c.danger} />
            : <Text style={button.dangerText}>Eliminar mi cuenta</Text>}
        </PressableScale>
      )}
    >
      <Text style={s.explica}>
        Se borran tus datos personales y los caballos a tu nombre. No se puede deshacer.
      </Text>
      <View>
        <TextInput
          style={[input.base, focused && input.focused]}
          value={password}
          onChangeText={(v) => { setPassword(v); if (error) setError(''); }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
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
  explica: { fontSize: text.md, color: c.textMuted, letterSpacing: -0.2, marginBottom: space[2] },
  error: { fontSize: text.sm, color: c.danger, marginTop: space[2] },
  apagado: { opacity: 0.5 },
});
