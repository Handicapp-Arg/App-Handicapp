import { useState, useEffect, useMemo, useRef } from 'react';
import {
  errorMicrochip, errorRenspa, limpiarMicrochip, limpiarRenspa, microchipParaGuardar, renspaParaGuardar,
} from '../../../lib/identificacion';
import { mensajeDelServidor } from '../../../lib/errores';
import { View, Text, StyleSheet, ScrollView, Alert, Platform, ActionSheetIOS, Pressable } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ShieldCheck } from 'lucide-react-native';

import { useCreateHorse, useUploadHorseImage, SEXOS, type Sexo } from '../../../hooks/use-horses';
import { useActividades, useCatalogItems } from '../../../hooks/use-catalog';
import { useMyOrganizations } from '../../../hooks/use-organizations';
import { useAuth } from '../../../lib/auth';
import { AppImage } from '../../../components/AppImage';
import { DatePicker } from '../../../components/DatePicker';
import { ActionSheet, type Accion } from '../../../components/ActionSheet';
import { useToast } from '../../../components/Toast';
import { haptic } from '../../../lib/haptics';
import { Routes, nav } from '../../../lib/routes';
import { featureActiva } from '../../../lib/features';
import { mensajeLimitePlan } from '../../../lib/tienda';
import { useTheme } from '../../../lib/theme';
import { SheetHeader, Section, Row, IconTile, ios } from '../../../components/ui';
import { CampoTexto, CampoElegir, SegmentoOpcional } from '../../../components/caballo/Campos';

const FOTO = 116;

/**
 * Alta de caballo. Vive como hoja nativa (`/agregar-caballo`, formSheet) y
 * también como pantalla empujada (`/(tabs)/caballos/nuevo`, por links viejos):
 * en los dos casos dibuja su propio encabezado de hoja (Cancelar · título · ✓).
 */
export default function NuevoCaballoScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const createHorse = useCreateHorse();
  const uploadImage = useUploadHorseImage();
  const toast = useToast();
  const { user } = useAuth();
  const { data: actividades } = useActividades();
  const { data: razas } = useCatalogItems('breed');
  const { data: organizaciones } = useMyOrganizations();

  const [name, setName] = useState('');
  const [activityId, setActivityId] = useState('');
  const [breedId, setBreedId] = useState('');
  const [sex, setSex] = useState<Sexo | ''>('');
  const [color, setColor] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [establishmentId, setEstablishmentId] = useState('');
  const [microchip, setMicrochip] = useState('');
  const [renspa, setRenspa] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [masDatos, setMasDatos] = useState(false);
  const [sheet, setSheet] = useState<'actividad' | 'raza' | 'establecimiento' | null>(null);

  /**
   * "Dónde está" son los establecimientos a los que el usuario pertenece. El
   * backend guarda el establecimiento como el USUARIO dueño de la organización
   * (`owner_id`). Se saca la propia: nadie se elige a sí mismo.
   */
  const establecimientos = useMemo(
    () => (organizaciones ?? []).filter((o) => o.owner_id !== user?.id),
    [organizaciones, user?.id],
  );
  // Al guardar con éxito salimos navegando: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  const pickPhoto = async (source: 'camera' | 'gallery') => {
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { toast.error('Necesitamos acceso a la cámara.'); return; }
      const result = await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: true });
      if (!result.canceled) setPhotoUri(result.assets[0].uri);
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { toast.error('Necesitamos acceso a la galería.'); return; }
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsEditing: true });
      if (!result.canceled) setPhotoUri(result.assets[0].uri);
    }
  };

  const handlePickPhoto = () => {
    haptic.selection();
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Cancelar', 'Tomar foto', 'Elegir de la galería'], cancelButtonIndex: 0, tintColor: c.brand },
        (i) => { if (i === 1) pickPhoto('camera'); else if (i === 2) pickPhoto('gallery'); },
      );
    } else {
      Alert.alert('Foto del caballo', '¿De dónde sacás la foto?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Tomar foto', onPress: () => pickPhoto('camera') },
        { text: 'Elegir de la galería', onPress: () => pickPhoto('gallery') },
      ]);
    }
  };

  const isDirty = !!name.trim() || !!birthDate || !!microchip || !!renspa || !!photoUri
    || !!activityId || !!sex || !!establishmentId || !!color.trim() || !!breedId;
  const isBusy = createHorse.isPending || uploadImage.isPending;

  // Confirmar descarte solo si el formulario está sucio (y no acabamos de guardar).
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardado.current) return;
      e.preventDefault();
      Alert.alert('¿Descartar el caballo?', 'Vas a perder lo que cargaste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const actividadSel = (actividades ?? []).find((a) => a.id === activityId);
  const razaSel = (razas ?? []).find((a) => a.id === breedId);
  const establecimientoSel = establecimientos.find((o) => o.owner_id === establishmentId);

  const accionesActividad: Accion[] = (actividades ?? []).map((a) => ({ label: a.name, onPress: () => setActivityId(a.id) }));
  const accionesRaza: Accion[] = [
    ...(breedId ? [{ label: 'Sin raza', onPress: () => setBreedId('') }] : []),
    ...(razas ?? []).map((a) => ({ label: a.name, onPress: () => setBreedId(a.id) })),
  ];
  const accionesEstablecimiento: Accion[] = establecimientos.map((o) => ({ label: o.name, onPress: () => setEstablishmentId(o.owner_id) }));

  const cerrar = () => {
    if (router.canGoBack()) router.back();
    else router.navigate(Routes.tabsCaballos as never);
  };

  const handleSubmit = async () => {
    if (!name.trim()) { setError('Poné el nombre del caballo.'); haptic.error(); return; }
    // Misma regla que el backend (packages/shared/src/identificacion.ts).
    const errIdent = errorMicrochip(microchip) ?? errorRenspa(renspa);
    if (errIdent) {
      setError(errIdent);
      setMasDatos(true);
      haptic.error();
      return;
    }
    setError('');
    try {
      // El payload va en una variable: el tipo del `mutationFn` de
      // `useCreateHorse` no declara activity_id/sex/color/breed_id, pero
      // `CreateHorseDto` del backend sí los acepta.
      const payload = {
        name: name.trim(),
        birth_date: birthDate || undefined,
        microchip: microchipParaGuardar(microchip) ?? undefined,
        renspa: renspaParaGuardar(renspa) ?? undefined,
        activity_id: activityId || undefined,
        breed_id: breedId || undefined,
        sex: sex || undefined,
        color: color.trim() || undefined,
        establishment_id: establishmentId || undefined,
      };
      const result = await createHorse.mutateAsync(payload);
      let fotoFallo = false;
      if (photoUri) {
        try {
          await uploadImage.mutateAsync({ id: result.horse.id, uri: photoUri });
        } catch {
          // El caballo ya se creó: no bloqueamos el alta, pero se avisa.
          fotoFallo = true;
        }
      }
      if (fotoFallo) toast.error('Caballo guardado, pero no pudimos subir la foto. Probá desde su ficha.');
      else toast.success('Caballo guardado');
      haptic.success();
      guardado.current = true;
      const destino = result.record_matches.length === 0
        ? Routes.caballo(result.horse.id)
        : `${Routes.vincularPadron(result.horse.id)}?matches=${encodeURIComponent(JSON.stringify(result.record_matches))}&microchip=${encodeURIComponent(microchip)}&birthDate=${encodeURIComponent(birthDate)}`;
      // Cerrar la hoja y abrir la ficha recién creada.
      if (router.canGoBack()) router.back();
      setTimeout(() => nav.push(router, destino), 60);
    } catch (err) {
      haptic.error();
      const res = (err as { response?: { status?: number; data?: { message?: string } } })?.response;
      // En iOS el tope del plan se avisa neutro (App Store 3.1.1, ver lib/tienda).
      const msg = mensajeLimitePlan(res?.status, res?.data?.message);
      setError(msg ?? mensajeDelServidor(err, 'No se pudo crear el caballo. Probá de nuevo.'));
    }
  };

  const resumenMas = [actividadSel?.name, establecimientoSel?.name, microchip ? 'chip' : null, renspa ? 'RENSPA' : null].filter(Boolean).join(', ');

  return (
    <View style={{ flex: 1, backgroundColor: c.isDark ? c.elevated : c.bg }}>
      <SheetHeader
        title="Nuevo caballo"
        onCancel={cerrar}
        onDone={handleSubmit}
        doneDisabled={!name.trim()}
        saving={isBusy}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Foto */}
        <View style={st.fotoWrap}>
          <Pressable
            onPress={handlePickPhoto}
            accessibilityRole="button"
            accessibilityLabel={photoUri ? 'Cambiar la foto' : 'Agregar foto'}
            style={[st.foto, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            {photoUri
              ? <AppImage source={{ uri: photoUri }} style={StyleSheet.absoluteFill} />
              : <Camera size={34} color={c.textMuted} strokeWidth={2} />}
          </Pressable>
          <Pressable onPress={handlePickPhoto} hitSlop={8} accessibilityRole="button">
            <Text style={[ios.headline, { color: c.brand, marginTop: 12 }]}>{photoUri ? 'Cambiar foto' : 'Agregar foto'}</Text>
          </Pressable>
        </View>

        <Section header="Nombre" style={{ marginTop: 8 }}>
          <CampoTexto
            value={name}
            onChangeText={(v) => { setName(v); if (error) setError(''); }}
            placeholder="Nombre del caballo"
            autoCapitalize="words"
            returnKeyType="done"
          />
        </Section>

        <View style={{ marginHorizontal: 16, marginTop: 20 }}>
          <Text style={[ios.subhead, st.rotulo, { color: c.text }]}>Sexo</Text>
          <SegmentoOpcional opciones={SEXOS} valor={sex} onChange={(v) => setSex(v)} />
        </View>

        <Section header="Datos">
          <DatePicker label="Nacimiento" value={birthDate} onChange={setBirthDate} maxDate={new Date()} placeholder="Opcional" />
          <CampoTexto label="Pelaje" value={color} onChangeText={setColor} placeholder="Ej: zaino, alazán" autoCapitalize="none" />
          <CampoElegir label="Raza" valor={razaSel?.name} placeholder="Sin raza" onPress={() => setSheet('raza')} />
        </Section>

        <Section
          footer={error
            ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
            : 'Solo el nombre es obligatorio.'}
        >
          {masDatos ? [
            <CampoElegir key="act" label="Actividad" valor={actividadSel?.name} placeholder="Elegir" onPress={() => setSheet('actividad')} />,
            ...(establecimientos.length > 0 ? [
              <CampoElegir key="est" label="Dónde está" valor={establecimientoSel?.name} placeholder="Elegir" onPress={() => setSheet('establecimiento')} />,
            ] : []),
            <CampoTexto
              key="chip"
              label="Microchip"
              value={microchip}
              onChangeText={(v) => setMicrochip(limpiarMicrochip(v))}
              placeholder="15 dígitos"
              keyboardType="number-pad"
            />,
            <CampoTexto
              key="renspa"
              label="RENSPA"
              value={renspa}
              onChangeText={(v) => setRenspa(limpiarRenspa(v))}
              placeholder="NN.NNN.N.NNNNN/NN"
              keyboardType="numbers-and-punctuation"
            />,
          ] : (
            <CampoElegir
              label="Más datos"
              valor={resumenMas || undefined}
              placeholder="Actividad, lugar, chip, RENSPA"
              navega
              onPress={() => setMasDatos(true)}
            />
          )}
        </Section>

        {/* El padrón trae el pedigrí en vez de tipearlo. */}
        {featureActiva('padron') ? (
          <Section>
            <Row
              title="¿Está en el padrón?"
              subtitle="Buscalo y traé su pedigrí"
              left={<IconTile color={c.brand}><ShieldCheck size={17} color={c.onBrand} strokeWidth={2.2} /></IconTile>}
              chevron
              onPress={() => nav.push(router, Routes.padron)}
            />
          </Section>
        ) : null}
      </ScrollView>

      <ActionSheet visible={sheet === 'actividad'} onClose={() => setSheet(null)} title="Actividad" acciones={accionesActividad} />
      <ActionSheet visible={sheet === 'raza'} onClose={() => setSheet(null)} title="Raza" acciones={accionesRaza} />
      <ActionSheet visible={sheet === 'establecimiento'} onClose={() => setSheet(null)} title="Dónde está" acciones={accionesEstablecimiento} />
    </View>
  );
}

const st = StyleSheet.create({
  fotoWrap: { alignItems: 'center', paddingTop: 8 },
  foto: {
    width: FOTO, height: FOTO, borderRadius: FOTO / 2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth,
  },
  rotulo: { fontWeight: '600', paddingLeft: 20, marginBottom: 8 },
});
