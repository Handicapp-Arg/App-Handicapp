import { useState, useEffect, useMemo, useRef } from 'react';
import {
  consultarRenspaEnSenasa, errorMicrochip, errorRenspa, limpiarMicrochip, limpiarRenspa,
  microchipParaGuardar, renspaParaGuardar,
} from '../../../../lib/identificacion';
import { mensajeDelServidor } from '../../../../lib/errores';
import {
  View, Text, StyleSheet, ScrollView,
  ActivityIndicator, Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';

import {
  useHorse, useUpdateHorse, useDeleteHorse, useUploadHorseImage,
  SEXOS, type Sexo,
} from '../../../../hooks/use-horses';
import { useActividades, useCatalogItems } from '../../../../hooks/use-catalog';
import { useEstablecimientos } from '../../../../hooks/use-establecimientos';
import { useAuth } from '../../../../lib/auth';
import { DatePicker } from '../../../../components/DatePicker';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { PressableScale } from '../../../../components/PressableScale';
import { CampoPelaje } from '../../../../components/caballo/Pelaje';
import { CampoFila } from '../../../../components/caballo/CampoFila';
import { esDuenioOAdmin } from '../../../../components/caballo/permisos';
import { Row, Section, ios, ui } from '../../../../components/ui';
import { SegmentoOpcional } from '../../../../components/caballo/Campos';
import { usePieConBarra } from '../../../../lib/barra';
import { ActionSheet, type Accion } from '../../../../components/ActionSheet';
import { AppImage } from '../../../../components/AppImage';
import { useToast } from '../../../../components/Toast';
import { Skeleton } from '../../../../components/Skeleton';
import { FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { Routes } from '../../../../lib/routes';
import { haptic } from '../../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../../lib/theme';

const FOTO = 112;

/** Qué hoja de opciones está abierta (una sola a la vez). */
type Hoja = 'actividad' | 'raza' | 'donde' | 'foto' | null;

export default function EditarCaballoScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const navigation = useNavigation();
  const pie = usePieConBarra();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const toast = useToast();

  const { data: horse, isLoading, refetch } = useHorse(id);
  const updateHorse = useUpdateHorse();
  const deleteHorse = useDeleteHorse();
  const uploadImage = useUploadHorseImage();

  // Catálogos de las filas de selección. Solo se piden acá, donde se editan.
  // Mismos nombres que en Nuevo caballo: Raza y Actividad.
  const { data: actividades } = useActividades();
  const { data: razas } = useCatalogItems('breed');
  const { data: establecimientos } = useEstablecimientos();

  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [microchip, setMicrochip] = useState('');
  const [renspa, setRenspa] = useState('');
  const [activityId, setActivityId] = useState<string | null>(null);
  const [breedId, setBreedId] = useState<string | null>(null);
  const [sex, setSex] = useState<Sexo | null>(null);
  const [color, setColor] = useState('');
  const [establishmentId, setEstablishmentId] = useState<string | null>(null);
  // Datos de campo: número interno (caravana, manga), campo y lote.
  const [numero, setNumero] = useState('');
  const [campo, setCampo] = useState('');
  const [lote, setLote] = useState('');
  const [hoja, setHoja] = useState<Hoja>(null);
  const [error, setError] = useState('');
  const [precargado, setPrecargado] = useState(false);
  // Al guardar con éxito salimos con back: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  // Precargar los datos del caballo una sola vez, cuando llegan.
  useEffect(() => {
    if (!horse || precargado) return;
    setName(horse.name);
    setBirthDate(horse.birth_date ?? '');
    setMicrochip(horse.microchip ?? '');
    setRenspa(horse.renspa ?? '');
    setActivityId(horse.activity_id ?? null);
    setBreedId(horse.breed_id ?? null);
    setSex(horse.sex ?? null);
    setColor(horse.color ?? '');
    setEstablishmentId(horse.establishment_id ?? null);
    setNumero(horse.internal_number ?? '');
    setCampo(horse.field_name ?? '');
    setLote(horse.lot_name ?? '');
    setPrecargado(true);
  }, [horse, precargado]);

  // El nombre de la actividad y la raza puede venir en la relación
  // (`horse.activity`, `horse.breed`) antes de que llegue el catálogo: así la
  // fila nunca aparece vacía.
  const actividadLabel =
    actividades?.find((d) => d.id === activityId)?.name
    ?? (activityId && activityId === horse?.activity_id ? horse?.activity?.name : undefined);
  const razaLabel =
    razas?.find((r) => r.id === breedId)?.name
    ?? (breedId && breedId === horse?.breed_id ? horse?.breed?.name : undefined);
  const dondeLabel =
    establecimientos?.find((e) => e.id === establishmentId)?.name
    ?? (establishmentId && establishmentId === horse?.establishment_id ? horse?.establishment?.name : undefined);

  const cambioNumero = !!horse && numero.trim() !== (horse.internal_number ?? '');
  const cambioCampo = !!horse && campo.trim() !== (horse.field_name ?? '');
  const cambioLote = !!horse && lote.trim() !== (horse.lot_name ?? '');

  const isDirty = !!horse && precargado && (
    cambioNumero || cambioCampo || cambioLote ||
    name !== horse.name ||
    birthDate !== (horse.birth_date ?? '') ||
    microchip !== (horse.microchip ?? '') ||
    renspa !== (horse.renspa ?? '') ||
    activityId !== (horse.activity_id ?? null) ||
    breedId !== (horse.breed_id ?? null) ||
    sex !== (horse.sex ?? null) ||
    color !== (horse.color ?? '') ||
    establishmentId !== (horse.establishment_id ?? null)
  );
  const canSubmit = !!name.trim() && isDirty && !updateHorse.isPending;

  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja).
  usePreventRemove(isDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar cambios?', 'Vas a perder lo que editaste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const handleSave = async () => {
    if (!horse) return;
    // El error se muestra arriba del formulario y en un aviso: al pie quedaba
    // fuera de la vista con el formulario scrolleado.
    const fallar = (msg: string) => { setError(msg); haptic.error(); toast.error(msg); };
    if (!name.trim()) { fallar('El nombre es obligatorio'); return; }
    const errIdent = errorMicrochip(microchip) ?? errorRenspa(renspa);
    if (errIdent) { fallar(errIdent); return; }
    setError('');
    try {
      // El payload va en una variable: el tipo del `mutationFn` de
      // `useUpdateHorse` no declara breed_id, pero `UpdateHorseDto` sí lo acepta.
      const payload = {
        id: horse.id,
        name: name.trim(),
        birth_date: birthDate || null,
        microchip: microchipParaGuardar(microchip),
        renspa: renspaParaGuardar(renspa),
        activity_id: activityId,
        breed_id: breedId,
        sex,
        color: color.trim() || null,
        // Mudar el caballo lo decide el dueño (o el admin): el resto no lo manda.
        ...(esDuenioOAdmin(user, horse) ? { establishment_id: establishmentId } : {}),
        // Número, campo y lote viajan solo si cambiaron (un servidor anterior
        // al campo rechazaría la clave).
        ...(cambioNumero ? { internal_number: numero.trim() || null } : {}),
        ...(cambioCampo ? { field_name: campo.trim() || null } : {}),
        ...(cambioLote ? { lot_name: lote.trim() || null } : {}),
      };
      await updateHorse.mutateAsync(payload);
      haptic.success();
      toast.success('Cambios guardados');
      guardado.current = true;
      router.back();
    } catch (err) {
      // El backend explica qué pasó (p. ej. microchip ya registrado en otro caballo).
      fallar(mensajeDelServidor(err, 'No se pudieron guardar los cambios. Probá de nuevo.'));
    }
  };

  /** Como en Nuevo caballo: sacar la foto con la cámara o elegirla de la galería. */
  const cambiarFoto = async (origen: 'camara' | 'galeria') => {
    if (!horse) return;
    let result: ImagePicker.ImagePickerResult;
    if (origen === 'camara') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { toast.error('Necesitamos acceso a la cámara.'); return; }
      result = await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: true, aspect: [1, 1] });
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { toast.error('Necesitamos acceso a tu galería.'); return; }
      result = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, mediaTypes: ['images'], quality: 0.9, allowsEditing: true, aspect: [1, 1] });
    }
    if (result.canceled || !result.assets[0]) return;
    try {
      await uploadImage.mutateAsync({ id: horse.id, uri: result.assets[0].uri });
      haptic.success();
      toast.success('Foto actualizada');
    } catch {
      haptic.error();
      toast.error('No se pudo subir la foto. Probá de nuevo.');
    }
  };

  const eliminarCaballo = () => {
    if (!horse) return;
    Alert.alert(
      'Eliminar este caballo',
      `Se borra "${horse.name}" con todo su historial. No se puede deshacer.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteHorse.mutateAsync(horse.id);
              haptic.success();
              toast.success('Caballo eliminado');
              guardado.current = true;   // ya no hay nada que descartar
              // A la lista: volver atrás caería en la ficha del caballo borrado.
              router.navigate(Routes.tabsCaballos as never);
            } catch {
              haptic.error();
              toast.error('No se pudo eliminar. Probá de nuevo.');
            }
          },
        },
      ],
    );
  };

  const header = (
    <ScreenHeader
      title="Editar caballo"
      right={<HeaderButton label={updateHorse.isPending ? 'Guardando…' : 'Guardar'} onPress={handleSave} disabled={!canSubmit} />}
    />
  );

  if (isLoading) {
    return (
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        {header}
        <View style={{ alignItems: 'center', paddingTop: 16 }}>
          <Skeleton width={FOTO} height={FOTO} borderRadius={Math.round(FOTO * 0.28)} />
        </View>
        <View style={{ paddingHorizontal: ui.inset, marginTop: 24, gap: 20 }}>
          <Skeleton height={ui.rowMin} borderRadius={ui.groupRadius} />
          <Skeleton height={36} borderRadius={999} />
          <Skeleton height={ui.rowMin * 4} borderRadius={ui.groupRadius} />
        </View>
      </ScrollView>
    );
  }
  // No llegó (lo eliminaron, sin acceso o sin conexión): no esperar para siempre.
  if (!horse) return <FichaNoEncontrada onRetry={refetch} />;

  const abrirFoto = () => { haptic.light(); setHoja('foto'); };

  const puedeEliminar = can('horses', 'delete');
  const puedeMudar = esDuenioOAdmin(user, horse);

  return (
    <View style={s.root}>
      {header}
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {error ? <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 4, marginBottom: 8 }]}>{error}</Text> : null}

        {/* ─── Foto ─── */}
        <View style={s.fotoWrap}>
          <PressableScale
            scaleTo={0.96}
            disabled={uploadImage.isPending}
            onPress={abrirFoto}
            accessibilityRole="button"
            accessibilityLabel="Cambiar la foto del caballo"
            style={s.foto}
          >
            {horse.image_url
              ? <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} />
              : <Camera size={30} color={c.textMuted} strokeWidth={2} />}
            {uploadImage.isPending ? (
              <View style={[StyleSheet.absoluteFill, s.fotoCargando]}><ActivityIndicator color="#fff" /></View>
            ) : null}
          </PressableScale>
          <Text style={[ios.headline, { color: c.brand, marginTop: 10 }]} onPress={abrirFoto} accessibilityRole="button">
            Cambiar foto
          </Text>
        </View>

        <Section header="Nombre">
          <CampoFila
            value={name}
            onChange={setName}
            placeholder="Nombre del caballo"
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="done"
          />
        </Section>

        {/* Sexo: control segmentado; "Quitar" lo vuelve a dejar sin definir. */}
        <View style={{ marginTop: 20, marginHorizontal: ui.inset }}>
          <View style={s.rotuloRow}>
            <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>Sexo</Text>
            {sex ? (
              <Text style={[ios.subhead, { color: c.brand }]} onPress={() => { haptic.selection(); setSex(null); }} accessibilityRole="button">
                Quitar
              </Text>
            ) : null}
          </View>
          <SegmentoOpcional opciones={SEXOS} valor={sex ?? ''} onChange={(v) => setSex(v)} />
        </View>

        <Section header="Datos">
          <DatePicker label="Nacimiento" value={birthDate} onChange={setBirthDate} placeholder="Opcional" maxDate={new Date()} />
          <CampoPelaje value={color} onChange={setColor} />
          <Row title="Raza" value={razaLabel ?? 'Sin raza'} chevron onPress={() => setHoja('raza')} />
          <Row title="Actividad" value={actividadLabel ?? 'Sin definir'} chevron onPress={() => setHoja('actividad')} />
          {puedeMudar ? (
            <Row title="Dónde está" value={dondeLabel ?? 'Sin definir'} chevron onPress={() => setHoja('donde')} />
          ) : dondeLabel ? (
            <Row title="Dónde está" value={dondeLabel} />
          ) : null}
        </Section>

        {/* ─── En el campo: número interno, campo y lote ─── */}
        <Section header="En el campo">
          <CampoFila label="Número" value={numero} onChange={setNumero} placeholder="Opcional" autoCapitalize="characters" autoCorrect={false} maxLength={20} returnKeyType="done" />
          <CampoFila label="Campo" value={campo} onChange={setCampo} placeholder="Opcional" autoCapitalize="words" maxLength={60} returnKeyType="done" />
          <CampoFila label="Lote" value={lote} onChange={setLote} placeholder="Opcional" autoCapitalize="words" maxLength={60} returnKeyType="done" />
        </Section>

        {/* ─── Identificación oficial ─── */}
        <Section
          header="Identificación oficial"
          footer={errorMicrochip(microchip) ?? errorRenspa(renspa)
            ?? 'Microchip de 15 dígitos. Sin RENSPA, vale el de la caballeriza.'}
        >
          <CampoFila
            label="Microchip"
            value={microchip}
            onChange={(v) => setMicrochip(limpiarMicrochip(v))}
            placeholder="15 dígitos"
            keyboardType="numeric"
            returnKeyType="done"
          />
          <CampoFila
            label="RENSPA"
            value={renspa}
            onChange={(v) => setRenspa(limpiarRenspa(v))}
            placeholder="NN.NNN.N.NNNNN/NN"
            keyboardType="numbers-and-punctuation"
            returnKeyType="done"
          />
          <Row
            title="Consultar en SENASA"
            tinted
            onPress={() => { consultarRenspaEnSenasa(renspa || horse.organizacion_renspa).catch(() => toast.error('No se pudo abrir SENASA.')); }}
          />
        </Section>

        {/* ─── Registro ─── Solo lectura: el número que ya tenga cargado. */}
        {horse.registration_number ? (
          <Section header="Registro">
            <Row title="N.º de registro" value={horse.registration_number} />
          </Section>
        ) : null}

        {puedeEliminar ? (
          <Section>
            <Row title="Eliminar caballo" destructive disabled={deleteHorse.isPending} onPress={eliminarCaballo} />
          </Section>
        ) : null}
      </ScrollView>

      {/* ─── Hojas de opciones ─── "Sin definir" primero: el dato se puede vaciar. */}
      <ActionSheet
        visible={hoja === 'actividad'}
        onClose={() => setHoja(null)}
        title="Actividad"
        acciones={[
          { label: 'Sin definir', onPress: () => setActivityId(null) },
          ...(actividades ?? []).map((d): Accion => ({ label: d.name, onPress: () => setActivityId(d.id) })),
        ]}
      />
      <ActionSheet
        visible={hoja === 'raza'}
        onClose={() => setHoja(null)}
        title="Raza"
        acciones={[
          { label: 'Sin raza', onPress: () => setBreedId(null) },
          ...(razas ?? []).map((r): Accion => ({ label: r.name, onPress: () => setBreedId(r.id) })),
        ]}
      />
      <ActionSheet
        visible={hoja === 'foto'}
        onClose={() => setHoja(null)}
        title="Foto del caballo"
        acciones={[
          { label: 'Sacar foto', onPress: () => cambiarFoto('camara') },
          { label: 'Elegir de la galería', onPress: () => cambiarFoto('galeria') },
        ]}
      />
      <ActionSheet
        visible={hoja === 'donde'}
        onClose={() => setHoja(null)}
        title="Dónde está"
        acciones={[
          { label: 'Sin definir', onPress: () => setEstablishmentId(null) },
          ...(establecimientos ?? []).map((e): Accion => ({ label: e.name, onPress: () => setEstablishmentId(e.id) })),
        ]}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  fotoWrap: { alignItems: 'center', paddingTop: 12 },
  foto: {
    width: FOTO, height: FOTO, borderRadius: Math.round(FOTO * 0.28), overflow: 'hidden',
    backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center',
  },
  fotoCargando: { backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  rotuloRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 8 },
});
