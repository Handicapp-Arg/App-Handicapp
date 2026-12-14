import { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { Check, X } from 'lucide-react-native';
import { useCreateContract, useLookupUserByEmail } from '../../hooks/use-contracts';
import { ScreenHeader } from '../../components/ScreenHeader';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { useToast } from '../../components/Toast';
import { Section, Row, Button, IconTile, ios, ui } from '../../components/ui';
import { SoloParaRol } from '../../components/SoloParaRol';
import { etiquetaRol } from '../../../packages/shared/src/rutina';

const DEFAULT_BODY = `CONTRATO DE PENSIÓN EQUINA

Entre el establecimiento y el propietario, se acuerda:

1. El caballo quedará alojado en las instalaciones del establecimiento.
2. El propietario se compromete al pago mensual según lo acordado.
3. El establecimiento proveerá alimentación, veterinaria básica y cuidados diarios.
4. Gastos extraordinarios serán consultados previamente con el propietario.
5. El contrato tiene duración mínima de 3 meses, renovable automáticamente.

Firmado digitalmente en HandicApp.`;

function NuevoContratoScreenPantalla() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const createContract = useCreateContract();
  const toast = useToast();

  const [title, setTitle] = useState('Contrato de Pensión');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [body, setBody] = useState(DEFAULT_BODY);
  const [emailToSearch, setEmailToSearch] = useState('');
  const [error, setError] = useState('');
  const { data: foundUser, isFetching: searchingUser } = useLookupUserByEmail(emailToSearch);

  const bodyRef = useRef<TextInput>(null);

  const isDirty = ownerEmail.trim().length > 0 || title.trim() !== 'Contrato de Pensión' || body !== DEFAULT_BODY;
  // Tras crear con éxito el back es programático: el guardia no debe frenarlo.
  const guardado = useRef(false);

  // Busca al propietario sola, con debounce de 600 ms, cuando el email tiene forma válida.
  useEffect(() => {
    const trimmed = ownerEmail.trim();
    if (!trimmed.includes('@') || trimmed.length < 5) return;
    const timer = setTimeout(() => setEmailToSearch(trimmed), 600);
    return () => clearTimeout(timer);
  }, [ownerEmail]);

  const canSubmit = !!foundUser && !!title.trim() && !createContract.isPending;

  // Confirma al salir solo si hay texto tipeado.
  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja).
  usePreventRemove(isDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const submit = async () => {
    if (!foundUser) return;
    setError('');
    try {
      await createContract.mutateAsync({ owner_id: foundUser.id, title: title.trim(), body });
      haptic.success();
      toast.success('Contrato creado');
      guardado.current = true;
      router.back();
    } catch {
      haptic.error();
      setError('No se pudo crear el contrato. Intentá de nuevo.');
    }
  };

  const buscado = !!emailToSearch && !searchingUser;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader title="Nuevo contrato" />

        <Section
          header="Propietario"
          footer={!foundUser && !emailToSearch ? 'Escribí el mail del propietario: lo buscamos solos.' : undefined}
          separatorIndent={58}
        >
          <View style={st.campoFila}>
            <TextInput
              style={[ios.body, st.campo, { color: c.text }]}
              value={ownerEmail}
              onChangeText={setOwnerEmail}
              placeholder="Mail del propietario"
              placeholderTextColor={c.textFaint}
              keyboardType="email-address"
              autoCapitalize="none"
              textContentType="emailAddress"
              returnKeyType="search"
              onSubmitEditing={() => setEmailToSearch(ownerEmail.trim())}
            />
            {searchingUser ? <ActivityIndicator color={c.textFaint} size="small" style={{ marginRight: 16 }} /> : null}
          </View>
          {buscado ? (
            foundUser ? (
              <Row
                title={foundUser.name}
                subtitle={etiquetaRol(foundUser.role) ?? undefined}
                left={<IconTile color={c.sys.green}><Check size={18} color="#FFFFFF" strokeWidth={2.8} /></IconTile>}
              />
            ) : (
              <Row
                title="No encontramos a nadie con ese mail"
                titleStyle={{ color: c.danger }}
                numberOfLines={2}
                left={<IconTile color={c.sys.red}><X size={18} color="#FFFFFF" strokeWidth={2.8} /></IconTile>}
              />
            )
          ) : null}
        </Section>

        <Section header="Contrato" footer="El propietario lo firma o lo rechaza desde su app.">
          <TextInput
            style={[ios.body, st.campo, { color: c.text }]}
            value={title}
            onChangeText={setTitle}
            placeholder="Título"
            placeholderTextColor={c.textFaint}
            returnKeyType="next"
            onSubmitEditing={() => bodyRef.current?.focus()}
            blurOnSubmit={false}
          />
          <TextInput
            ref={bodyRef}
            style={[ios.subhead, st.cuerpo, { color: c.text }]}
            value={body}
            onChangeText={setBody}
            multiline
            placeholder="Texto del contrato"
            placeholderTextColor={c.textFaint}
          />
        </Section>
        {error ? <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 20, marginTop: 8 }]}>{error}</Text> : null}
      </ScrollView>

      <View style={{ paddingHorizontal: ui.inset, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        <Button
          title="Crear contrato"
          onPress={() => { void submit(); }}
          disabled={!canSubmit}
          loading={createContract.isPending}
        />
      </View>
    </View>
  );
}


const st = StyleSheet.create({
  campoFila: { flexDirection: 'row', alignItems: 'center' },
  campo: { flex: 1, minHeight: ui.rowMin, paddingHorizontal: 16 },
  cuerpo: { minHeight: 240, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 13, textAlignVertical: 'top' },
});

export default function NuevoContratoScreen() {
  return <SoloParaRol seccion="contratos"><NuevoContratoScreenPantalla /></SoloParaRol>;
}
