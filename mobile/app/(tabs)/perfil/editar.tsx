import { useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';

import { useAuth } from '../../../lib/auth';
import { ScreenHeader, HeaderButton } from '../../../components/ScreenHeader';
import { Avatar } from '../../../components/Avatar';
import { Section, ios, ui } from '../../../components/ui';
import { haptic } from '../../../lib/haptics';
import { mensajeDelServidor } from '../../../lib/errores';
import { useTheme, type ThemeColors } from '../../../lib/theme';

/** Editar nombre y correo — pantalla empujada, como Ajustes de iOS. */
export default function EditarPerfilScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { user, updateProfile } = useAuth();

  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  // Al guardar con éxito salimos con back: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  // Cambiar el correo es cambiar con qué se entra: el backend pide la contraseña actual.
  const cambiaEmail = !!user && email.trim().toLowerCase() !== user.email.toLowerCase();
  const isDirty = !!user && (name !== user.name || cambiaEmail);
  const canSubmit = isDirty && !saving && (!cambiaEmail || password.length > 0);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardado.current) return;
      e.preventDefault();
      Alert.alert('¿Descartar cambios?', 'Vas a perder lo que editaste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleSave = async () => {
    if (!canSubmit) return;
    if (!name.trim()) { setError('El nombre no puede estar vacío'); haptic.error(); return; }
    if (!/\S+@\S+\.\S+/.test(email)) { setError('Email inválido'); haptic.error(); return; }
    setError('');
    setSaving(true);
    try {
      await updateProfile(cambiaEmail
        ? { name: name.trim(), email: email.trim().toLowerCase(), currentPassword: password }
        : { name: name.trim() });
      haptic.success();
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudo actualizar el perfil. Intentá de nuevo.'));
    } finally {
      setSaving(false);
    }
  };

  const guardar = useMemo(
    () => (saving
      ? <ActivityIndicator color={c.brand} />
      : <HeaderButton label="Guardar" onPress={handleSave} disabled={!canSubmit} />),
    // handleSave lee el estado actual: se rearma cuando cambian los campos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [saving, canSubmit, name, email, password, c.brand],
  );

  if (!user) return null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader title="Nombre y correo" right={guardar} />

      {/* Las iniciales cambian con el nombre: así te ve el resto. */}
      <View style={s.avatarWrap}>
        <Avatar name={name || user.name} avatarColor={user.avatar_color} size={76} />
      </View>

      <Section footer={error ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text> : 'Tus iniciales y tu color son cómo te ve el resto.'}>
        <View style={s.campoFila}>
          <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Nombre</Text>
          <TextInput
            style={[ios.body, s.input, { color: c.text }]}
            value={name}
            onChangeText={setName}
            placeholder="Tu nombre"
            placeholderTextColor={c.textFaint}
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            submitBehavior="submit"
            accessibilityLabel="Nombre"
          />
        </View>
        <View style={s.campoFila}>
          <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Correo</Text>
          <TextInput
            ref={emailRef}
            style={[ios.body, s.input, { color: c.text }]}
            value={email}
            onChangeText={setEmail}
            placeholder="nombre@correo.com"
            placeholderTextColor={c.textFaint}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            returnKeyType={cambiaEmail ? 'next' : 'done'}
            onSubmitEditing={() => (cambiaEmail ? passwordRef.current?.focus() : handleSave())}
            submitBehavior={cambiaEmail ? 'submit' : 'blurAndSubmit'}
            accessibilityLabel="Correo"
          />
        </View>
      </Section>

      {cambiaEmail && (
        <Section footer="Para cambiar el correo, confirmá con tu contraseña actual.">
          <View style={s.campoFila}>
            <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Contraseña</Text>
            <TextInput
              ref={passwordRef}
              style={[ios.body, s.input, { color: c.text }]}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Contraseña actual"
              placeholderTextColor={c.textFaint}
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={handleSave}
              accessibilityLabel="Contraseña actual"
            />
          </View>
        </Section>
      )}
    </ScrollView>
  );
}

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  avatarWrap: { alignItems: 'center', marginTop: 12 },
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingHorizontal: 16 },
  etiqueta: { width: 92 },
  input: { flex: 1, paddingVertical: 14 },
});
