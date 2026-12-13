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
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';

import {
  useHorse, useUpdateHorse, useDeleteHorse, useUploadHorseImage,
  SEXOS, type Sexo,
} from '../../../../hooks/use-horses';
import { useActividades } from '../../../../hooks/use-catalog';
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
import { haptic } from '../../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../../lib/theme';

const FOTO = 112;

/** Qué hoja de opciones está abierta (una sola a la vez). */
type Hoja = 'disciplina' | 'donde' | null;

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

  const { data: horse, isLoading } = useHorse(id);
  const updateHorse = useUpdateHorse();
  const deleteHorse = useDeleteHorse();
  const uploadImage = useUploadHorseImage();

  // Catálogos de las filas de selección. Solo se piden acá, donde se editan.
  const { data: disciplinas } = useActividades();
  const { data: establecimientos } = useEstablecimientos();

  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [microchip, setMicrochip] = useState('');
  const [renspa, setRenspa] = useState('');
  const [activityId, setActivityId] = useState<string | null>(null);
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
    setSex(horse.sex ?? null);
    setColor(horse.color ?? '');
    setEstablishmentId(horse.establishment_id ?? null);
    setNumero(horse.internal_number ?? '');
    setCampo(horse.field_name ?? '');
    setLote(horse.lot_name ?? '');
    setPrecargado(true);
  }, [horse, precargado]);

  // El nombre de la disciplina puede venir en la relación (`horse.activity`)
  // antes de que llegue el catálogo: así la fila nunca aparece vacía.
  const disciplinaLabel =
    disciplinas?.find((d) => d.id === activityId)?.name
    ?? (activityId && activityId === horse?.activity_id ? horse?.activity?.name : undefined);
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
    sex !== (horse.sex ?? null) ||
    color !== (horse.color ?? '') ||
    establishmentId !== (horse.establishment_id ?? null)
  );
  const canSubmit = !!name.trim() && isDirty && !updateHorse.isPending;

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
    if (!horse) return;
    if (!name.trim()) { setError('El nombre es obligatorio'); haptic.error(); return; }
    const errIdent = errorMicrochip(microchip) ?? errorRenspa(renspa);
    if (errIdent) { setError(errIdent); haptic.error(); return; }
    setError('');
    try {
      await updateHorse.mutateAsync({
        id: horse.id,
        name: name.trim(),
        birth_date: birthDate || null,
        microchip: microchipParaGuardar(microchip),
        renspa: renspaParaGuardar(renspa),
        activity_id: activityId,
        sex,
        color: color.trim() || null,
        // Mudar el caballo lo decide el dueño (o el admin): el resto no lo manda.
        ...(esDuenioOAdmin(user, horse) ? { establishment_id: establishmentId } : {}),
        // Número, campo y lote viajan solo si cambiaron (un servidor anterior
        // al campo rechazaría la clave).
        ...(cambioNumero ? { internal_number: numero.trim() || null } : {}),
        ...(cambioCampo ? { field_name: campo.trim() || null } : {}),
        ...(cambioLote ? { lot_name: lote.trim() || null } : {}),
      });
      haptic.success();
      toast.success('Cambios guardados');
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      // El backend explica qué pasó (p. ej. microchip ya registrado en otro caballo).
      setError(mensajeDelServidor(err, 'No se pudieron guardar los cambios. Intentá de nuevo.'));
    }
  };

  const cambiarFoto = async () => {
    if (!horse) return;
    haptic.light();
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { toast.error('Necesitamos acceso a tu galería.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, mediaTypes: ['images'], quality: 0.9, allowsEditing: true, aspect: [1, 1] });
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
              router.back();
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

  if (isLoading || !horse) {
    return (
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        {header}
        <View style={{ alignItems: 'center', paddingTop: 16 }}>
          <Skeleton width={FOTO} height={FOTO} borderRadius={FOTO / 2} />
        </View>
        <View style={{ paddingHorizontal: ui.inset, marginTop: 24, gap: 20 }}>
          <Skeleton height={ui.rowMin} borderRadius={ui.groupRadius} />
          <Skeleton height={36} borderRadius={999} />
          <Skeleton height={ui.rowMin * 4} borderRadius={ui.groupRadius} />
        </View>
      </ScrollView>
    );
  }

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
        {/* ─── Foto ─── */}
        <View style={s.fotoWrap}>
          <PressableScale
            scaleTo={0.96}
            disabled={uploadImage.isPending}
            onPress={cambiarFoto}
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
          <Text style={[ios.headline, { color: c.brand, marginTop: 10 }]} onPress={cambiarFoto} accessibilityRole="button">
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
          <Row title="Disciplina" value={disciplinaLabel ?? 'Sin definir'} chevron onPress={() => setHoja('disciplina')} />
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

        {error ? <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 12 }]}>{error}</Text> : null}

        {puedeEliminar ? (
          <Section>
            <Row title="Eliminar caballo" destructive disabled={deleteHorse.isPending} onPress={eliminarCaballo} />
          </Section>
        ) : null}
      </ScrollView>

      {/* ─── Hojas de opciones ─── "Sin definir" primero: el dato se puede vaciar. */}
      <ActionSheet
        visible={hoja === 'disciplina'}
        onClose={() => setHoja(null)}
        title="Disciplina"
        acciones={[
          { label: 'Sin definir', onPress: () => setActivityId(null) },
          ...(disciplinas ?? []).map((d): Accion => ({ label: d.name, onPress: () => setActivityId(d.id) })),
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
