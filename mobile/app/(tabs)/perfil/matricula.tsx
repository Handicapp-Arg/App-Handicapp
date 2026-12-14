import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { SoloParaRol } from '../../../components/SoloParaRol';
import { useState, useMemo, useRef } from 'react';
import { BadgeCheck, Camera } from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../../lib/auth';
import api from '../../../lib/api';
import { haptic } from '../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { useToast } from '../../../components/Toast';
import { AppImage } from '../../../components/AppImage';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Section, Row, Button, Pill, ios } from '../../../components/ui';

type LicenseMeta = { label: string; color: string; bg: string; detalle: string };
const makeLicenseStatus = (c: ThemeColors): Record<string, LicenseMeta> => ({
  none:     { label: 'Sin cargar', color: c.textMuted, bg: c.surfaceAlt, detalle: 'Cargá tu matrícula para emitir certificados.' },
  pending:  { label: 'En revisión', color: c.warning, bg: c.warningSoft, detalle: 'La revisa a mano el equipo de HandicApp.' },
  approved: { label: 'Aprobada', color: c.success, bg: c.successSoft, detalle: 'Validada a mano por HandicApp.' },
  rejected: { label: 'Rechazada', color: c.danger, bg: c.dangerSoft, detalle: 'Revisá los datos y volvé a enviarla.' },
});

function MatriculaScreenPantalla() {
  const { user, refreshUser } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const toast = useToast();
  const navigation = useNavigation();

  const [number, setNumber] = useState(user?.vet_license_number ?? '');
  const [province, setProvince] = useState(user?.vet_province ?? '');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const provinceRef = useRef<TextInput>(null);

  const dirty = !!user && (
    number.trim() !== (user.vet_license_number ?? '') ||
    province.trim() !== (user.vet_province ?? '') ||
    !!photoUri
  );
  // Salir con cambios sin guardar (atrás o gesto) pide confirmación.
  usePreventRemove(dirty && !saving, ({ data }) => {
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  if (!user) return null;

  const status = user.vet_license_status ?? 'none';
  const licenseStatus = makeLicenseStatus(c);
  const badge = licenseStatus[status] ?? licenseStatus.none;
  const fotoActual = photoUri ?? user.vet_license_url ?? null;

  const pickPhoto = async () => {
    const { status: perm } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm !== 'granted') {
      toast.error('Necesitamos acceso a tu galería para adjuntar la foto de la matrícula.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, mediaTypes: ['images'], quality: 0.8 });
    if (!result.canceled) { haptic.selection(); setPhotoUri(result.assets[0].uri); }
  };

  const handleSubmit = async () => {
    if (saving) return;
    if (!number.trim() || !province.trim()) {
      haptic.error();
      toast.error('Ingresá el número de matrícula y la provincia.');
      return;
    }
    haptic.medium();
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('number', number.trim());
      formData.append('province', province.trim());
      if (photoUri) {
        formData.append('file', { uri: photoUri, name: 'matricula.jpg', type: 'image/jpeg' } as unknown as Blob);
      }
      await api.post('/auth/vet-license', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      await refreshUser();
      setPhotoUri(null);
      haptic.success();
      toast.success('Matrícula enviada. Un administrador va a validarla.');
    } catch {
      haptic.error();
      toast.error('No se pudo enviar la matrícula. Intentá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader title="Matrícula" />

      <Section>
        <Row
          title="Estado"
          subtitle={badge.detalle}
          left={(
            <View style={[s.tile, { backgroundColor: badge.bg }]}>
              <BadgeCheck size={24} color={badge.color} strokeWidth={2.2} />
            </View>
          )}
          right={<Pill label={badge.label} color={badge.color} bg={badge.bg} />}
        />
      </Section>

      <Section header="Datos" footer="Si cambiás algún dato, la matrícula vuelve a revisión.">
        <View style={s.campo}>
          <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Número</Text>
          <TextInput
            style={[ios.body, s.input, { color: c.text }]}
            value={number}
            onChangeText={setNumber}
            placeholder="MP 4.812"
            placeholderTextColor={c.textFaint}
            autoCapitalize="characters"
            returnKeyType="next"
            onSubmitEditing={() => provinceRef.current?.focus()}
            blurOnSubmit={false}
            accessibilityLabel="Número de matrícula"
          />
        </View>
        <View style={s.campo}>
          <Text style={[ios.body, s.etiqueta, { color: c.text }]}>Provincia</Text>
          <TextInput
            ref={provinceRef}
            style={[ios.body, s.input, { color: c.text }]}
            value={province}
            onChangeText={setProvince}
            placeholder="Buenos Aires"
            placeholderTextColor={c.textFaint}
            autoCapitalize="words"
            returnKeyType="go"
            onSubmitEditing={handleSubmit}
            accessibilityLabel="Provincia"
          />
        </View>
      </Section>

      <Section header="Foto del carnet" footer={photoUri ? 'La foto nueva se envía junto con los datos.' : undefined}>
        {fotoActual ? (
          <Row
            title={photoUri ? 'Foto nueva' : 'Foto cargada'}
            subtitle={photoUri ? 'Sin enviar todavía' : 'Ya guardada en tu perfil'}
            left={<AppImage source={{ uri: fotoActual }} style={s.preview} />}
          />
        ) : null}
        <Row
          title={fotoActual ? 'Cambiar foto' : 'Subir foto del carnet'}
          tinted
          left={<Camera size={22} color={c.brand} strokeWidth={2.2} />}
          onPress={pickPhoto}
        />
      </Section>

      <View style={s.pie}>
        <Button title="Enviar para validación" onPress={handleSubmit} loading={saving} />
      </View>
    </ScrollView>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  tile: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  campo: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 16 },
  etiqueta: { width: 100 },
  input: { flex: 1, paddingVertical: 12, textAlign: 'right' },
  preview: { width: 44, height: 44, borderRadius: 8, backgroundColor: c.surfaceAlt },
  pie: { paddingHorizontal: 16, marginTop: 24 },
});

/** Solo para el veterinario: por un enlace, otro rol vuelve a su pestaña inicial. */
export default function MatriculaScreen() {
  return <SoloParaRol roles={['veterinario']}><MatriculaScreenPantalla /></SoloParaRol>;
}
