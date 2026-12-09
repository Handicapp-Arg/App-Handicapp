import { useEffect, useMemo, useState } from 'react';
import { SoloParaRol } from '../components/SoloParaRol';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Camera, Check, Star, X } from 'lucide-react-native';

import { useHorses } from '../hooks/use-horses';
import { useCreateEvent } from '../hooks/use-events';
import { useUpsertTrainingMetrics } from '../hooks/use-training-metrics';
import { useCampoEntrenamientos } from '../hooks/use-campo-entrenamientos';
import { todayISO, useSetRoutineTask } from '../hooks/use-routines';
import { useTheme } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { useToast } from '../components/Toast';
import { AppImage } from '../components/AppImage';
import { Skeleton } from '../components/Skeleton';
import { Row, Section, SheetHeader, ios, ui } from '../components/ui';
import { FotoCaballo, SegmentadoOpcional } from '../components/campo/piezas';
import { horaCorta } from '../components/campo/campo-util';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

const DISCIPLINES = ['Paso', 'Trote', 'Galope', 'Salto', 'Doma'] as const;
const RESPONSES = ['Bien', 'Normal', 'Cansado'] as const;
const FOTO = 64;
const MINIATURA = 64;

/**
 * Hoja "Nuevo entrenamiento" del jinete (render nativo-jinete-entrenamiento).
 * Se abre con el "+" o desde "Entrenamiento pendiente" (`?horse_id=`).
 * El guardado es el mismo de siempre: evento `entrenamiento` (con fotos) y
 * después sus métricas.
 */
function NuevoEntrenamientoPantalla() {
  const scrollHoja = useScrollHoja();
  const router = useRouter();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const params = useLocalSearchParams<{ horse_id?: string }>();
  const paramId = Array.isArray(params.horse_id) ? params.horse_id[0] : params.horse_id;

  const { data: horses, isLoading } = useHorses();
  const ids = useMemo(() => (horses ?? []).map((h) => h.id), [horses]);
  const ent = useCampoEntrenamientos(ids);
  const hoy = todayISO();

  const createEvent = useCreateEvent();
  const upsert = useUpsertTrainingMetrics();

  const [horseId, setHorseId] = useState<string | null>(paramId ?? null);
  const [discipline, setDiscipline] = useState<string | null>(null);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [intensity, setIntensity] = useState(0);
  const [response, setResponse] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);

  // Sin parámetro: el primero que falta entrenar hoy (o el primero).
  useEffect(() => {
    if (horseId || !horses?.length || ent.isLoading) return;
    const pendiente = horses.find((h) => ent.delDia(h.id, hoy).length === 0);
    setHorseId((pendiente ?? horses[0]).id);
  }, [horses, horseId, ent, hoy]);

  const saving = createEvent.isPending || upsert.isPending;

  // Cámara directa, de a una, hasta 5.
  const pickPhoto = async () => {
    if (photoUris.length >= 5) { toast.info('Ya cargaste 5 fotos'); return; }
    haptic.selection();
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { haptic.error(); toast.error('Necesitamos permiso para usar la cámara.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setPhotoUris((prev) => [...prev, result.assets[0].uri].slice(0, 5));
    }
  };

  const buildDescription = (): string => {
    let desc = discipline ?? 'Monta';
    if (response) desc += ` · Respondió: ${response}`;
    const n = note.trim();
    if (n) desc += `. ${n}`;
    return desc;
  };

  const tildarEntrenamiento = useSetRoutineTask(horseId ?? '');

  const save = async () => {
    if (!horseId) { haptic.error(); toast.error('Elegí un caballo'); return; }
    if (!discipline) { haptic.error(); toast.error('Elegí una disciplina'); return; }
    haptic.light();
    const ahora = new Date();
    const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
    try {
      const event = await createEvent.mutateAsync({
        type: 'entrenamiento',
        description: buildDescription(),
        date: todayISO(),
        // Hora de la monta ("Hoy 8:10" en la lista y la agenda).
        event_time: hhmm,
        horse_id: horseId,
        photoUris: photoUris.length > 0 ? photoUris : undefined,
      });
      await upsert.mutateAsync({
        eventId: event.id,
        distance_km: distance ? parseFloat(distance.replace(',', '.')) : undefined,
        duration_min: duration ? parseInt(duration, 10) : undefined,
        intensity: intensity > 0 ? intensity : undefined,
        discipline,
      });
      // La monta también tilda "Entrenamiento" en la rutina del día (con autor
      // y hora), para que la supervisión la cuente. Sin señal va a la cola.
      tildarEntrenamiento.mutate({ date: todayISO(), task: 'trained', done: true });
      haptic.success();
      toast.success('Monta registrada');
      router.back();
    } catch {
      haptic.error();
      toast.error('No se pudo guardar. Probá de nuevo.');
    }
  };

  const campoNumero = (valor: string, set: (v: string) => void, unidad: string, label: string, decimal?: boolean) => (
    <View style={st.campo}>
      <TextInput
        value={valor}
        onChangeText={(t) => set(t.replace(decimal ? /[^0-9.,]/g : /[^0-9]/g, ''))}
        placeholder="0"
        placeholderTextColor={c.textFaint}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        inputMode={decimal ? 'decimal' : 'numeric'}
        style={[ios.body, st.numero, { color: c.text }]}
        accessibilityLabel={label}
        selectTextOnFocus
      />
      <Text style={[ios.body, { color: c.textMuted }]}>{unidad}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        {...scrollHoja}
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* Encabezado fijo dentro de la lista: en iOS 26 la lista de una hoja se
            dibujaba encima de un encabezado hermano (Cancelar / ✓ tapados). */}
        <SheetHeader
          title="Entrenamiento"
          onCancel={() => router.back()}
          onDone={save}
          saving={saving}
          doneDisabled={!horseId}
        />
        {/* ─── Caballo ─── */}
        <Text style={[ios.subhead, st.etiqueta, { color: c.text }]}>Caballo</Text>
        {isLoading ? (
          <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: ui.inset }}>
            {[1, 2, 3].map((i) => <Skeleton key={i} width={FOTO} height={FOTO} borderRadius={FOTO / 2} />)}
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.caballos}>
            {(horses ?? []).map((h) => {
              const sel = h.id === horseId;
              const monta = ent.delDia(h.id, hoy)[0];
              const estado = monta ? `Hecho${monta.event_time ? ` ${horaCorta(monta.event_time)}` : ''}` : 'Pendiente';
              return (
                <Pressable
                  key={h.id}
                  onPress={() => { haptic.selection(); setHorseId(h.id); }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${h.name}, ${estado}`}
                  style={st.caballo}
                >
                  <View style={[st.aro, { borderColor: sel ? c.brand : 'transparent' }]}>
                    <FotoCaballo uri={h.image_url} nombre={h.name} size={FOTO} />
                    {sel ? (
                      <View style={[st.selBadge, { backgroundColor: c.brand, borderColor: c.bg }]}>
                        <Check size={12} color={c.onBrand} strokeWidth={3.4} />
                      </View>
                    ) : null}
                  </View>
                  <Text style={[ios.footnote, { color: sel ? c.text : c.textMuted, fontWeight: sel ? '700' : '500', marginTop: 6 }]} numberOfLines={1}>{h.name}</Text>
                  <Text style={[ios.caption, { color: monta ? c.success : c.textMuted, fontWeight: monta ? '600' : '400' }]} numberOfLines={1}>{estado}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* ─── Disciplina ─── */}
        <Text style={[ios.subhead, st.etiqueta, { color: c.text }]}>Disciplina</Text>
        <View style={st.pildoras}>
          {DISCIPLINES.map((d) => {
            const sel = discipline === d;
            return (
              <Pressable
                key={d}
                onPress={() => { haptic.selection(); setDiscipline(d); }}
                accessibilityRole="radio"
                accessibilityState={{ selected: sel }}
                accessibilityLabel={d}
                style={({ pressed }) => [st.pildora, { backgroundColor: sel ? c.brand : c.surface, opacity: pressed ? 0.8 : 1 }]}
              >
                <Text style={[ios.subhead, { fontWeight: '600', color: sel ? c.onBrand : c.text }]} numberOfLines={1}>{d}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* ─── Números ─── */}
        <Section footer="Esfuerzo de 1 (muy liviano) a 5 (máximo)." style={{ marginTop: 16 }}>
          <Row title="Duración" right={campoNumero(duration, setDuration, 'min', 'Duración en minutos')} />
          <Row title="Distancia" right={campoNumero(distance, setDistance, 'km', 'Distancia en kilómetros', true)} />
          <Row
            title="Esfuerzo"
            right={(
              <View style={st.estrellas}>
                {[1, 2, 3, 4, 5].map((n) => {
                  const lleno = n <= intensity;
                  return (
                    <Pressable
                      key={n}
                      onPress={() => { haptic.selection(); setIntensity(intensity === n ? 0 : n); }}
                      hitSlop={6}
                      accessibilityRole="button"
                      accessibilityLabel={`Esfuerzo ${n} de 5`}
                      accessibilityState={{ selected: lleno }}
                      style={st.estrella}
                    >
                      <Star size={26} color={lleno ? c.brand : c.borderStrong} fill={lleno ? c.brand : 'transparent'} strokeWidth={2} />
                    </Pressable>
                  );
                })}
              </View>
            )}
          />
          <Row title="Fecha" value={`Hoy, ${format(new Date(), 'd MMM', { locale: es }).replace('.', '')}`} />
        </Section>

        {/* ─── Respuesta ─── */}
        <Text style={[ios.subhead, st.etiqueta, { color: c.text }]}>¿Cómo respondió?</Text>
        <SegmentadoOpcional opciones={RESPONSES} valor={response as (typeof RESPONSES)[number] | null} onChange={setResponse} style={{ marginHorizontal: ui.inset }} />

        {/* ─── Nota y fotos ─── */}
        <Section style={{ marginTop: 20 }} separatorIndent={16}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Nota (opcional)"
            placeholderTextColor={c.textFaint}
            multiline
            style={[ios.body, st.nota, { color: c.text }]}
            accessibilityLabel="Nota opcional"
          />
          {photoUris.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.fotos}>
              {photoUris.map((uri, i) => (
                <View key={uri} style={st.miniatura}>
                  <AppImage source={{ uri }} style={StyleSheet.absoluteFill} />
                  <Pressable
                    onPress={() => { haptic.light(); setPhotoUris((p) => p.filter((_, idx) => idx !== i)); }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar foto"
                    style={[st.quitar, { backgroundColor: c.overlay }]}
                  >
                    <X size={12} color="#fff" strokeWidth={2.6} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
          <Row
            title={photoUris.length ? (photoUris.length < 5 ? 'Sacar otra foto' : 'Ya sacaste 5 fotos') : 'Sacar foto'}
            tinted
            left={<Camera size={22} color={c.brand} strokeWidth={2.2} />}
            value={photoUris.length ? `${photoUris.length} de 5` : 'Opcional'}
            onPress={pickPhoto}
            disabled={photoUris.length >= 5}
          />
        </Section>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  etiqueta: { fontWeight: '600', paddingHorizontal: 20, marginTop: 20, marginBottom: 10 },
  caballos: { paddingHorizontal: ui.inset, gap: 14 },
  caballo: { width: 84, alignItems: 'center' },
  aro: { padding: 3, borderRadius: (FOTO + 10) / 2, borderWidth: 2 },
  selBadge: { position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pildoras: { flexDirection: 'row', gap: 8, paddingHorizontal: ui.inset },
  pildora: { flex: 1, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  campo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numero: { minWidth: 64, textAlign: 'right', fontWeight: '600', paddingVertical: 4 },
  estrellas: { flexDirection: 'row', gap: 4 },
  estrella: { padding: 3 },
  nota: { minHeight: 60, paddingHorizontal: 16, paddingTop: 15, paddingBottom: 12, textAlignVertical: 'top' },
  fotos: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  miniatura: { width: MINIATURA, height: MINIATURA, borderRadius: 12, overflow: 'hidden' },
  quitar: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

/** Solo para el jinete: por un enlace, otro rol vuelve a su pestaña inicial. */
export default function NuevoEntrenamiento() {
  return <SoloParaRol roles={['jinete']}><NuevoEntrenamientoPantalla /></SoloParaRol>;
}
