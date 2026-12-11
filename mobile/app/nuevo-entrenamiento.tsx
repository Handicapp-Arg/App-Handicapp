import { useEffect, useMemo, useState } from 'react';
import { SoloParaRol } from '../components/SoloParaRol';
import { View, Text, StyleSheet, ScrollView, TextInput, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Camera, Check, ChevronDown, Star, X } from 'lucide-react-native';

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
import { PressableScale } from '../components/PressableScale';
import { FotoCaballo } from '../components/campo/piezas';
import { etiquetaNumero, horaCorta } from '../components/campo/campo-util';

const DISCIPLINES = ['Paso', 'Trote', 'Galope', 'Salto', 'Doma'] as const;
/** Cómo quedó el caballo. Va en la descripción de la monta ("Respondió: …"). */
const RESPONSES = ['Bien', 'Cansado', 'Algo raro'] as const;
/** La respuesta que pide atención: se anota aparte y lo que se vio va como "Notó: …". */
const ALGO_RARO = 'Algo raro';
/** Atajos de duración, en minutos. */
const DURACIONES = ['15', '30', '45', '60'] as const;
const FOTO = 64;
const MINIATURA = 64;

/**
 * Hoja "Entrenamiento" del jinete: carga de datos pura, para usar con una mano
 * en la pista. Tres preguntas con botones grandes (qué trabajo, cuánto, cómo
 * quedó), una nota opcional y Guardar. Distancia, esfuerzo y foto quedan
 * plegados en "Más".
 * Se abre tocando un caballo de la lista, desde el escáner o con el "+"
 * (`?horse_id=`). El guardado es el mismo de siempre: evento `entrenamiento`
 * (con fotos) y después sus métricas.
 */
function NuevoEntrenamientoPantalla() {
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
  const [otraDuracion, setOtraDuracion] = useState(false);
  const [mas, setMas] = useState(false);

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
    // "Galope · Respondió: Algo raro. Notó: manca de la mano derecha": que se
    // lea solo en el historial, sin confundirse con una nota cualquiera.
    if (n) desc += response === ALGO_RARO ? `. Notó: ${n}` : `. ${n}`;
    return desc;
  };

  const tildarEntrenamiento = useSetRoutineTask(horseId ?? '');

  const save = async () => {
    if (!horseId) { haptic.error(); toast.error('Elegí un caballo'); return; }
    if (!discipline) { haptic.error(); toast.error('Elegí qué trabajo hizo'); return; }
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
      toast.success(response === ALGO_RARO ? 'Monta registrada con «Algo raro»' : 'Monta registrada');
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

  const elegido = (horses ?? []).find((h) => h.id === horseId);
  const numero = elegido ? etiquetaNumero(elegido) : null;
  const listo = !!horseId && !!discipline;

  const elegirDuracion = (v: string) => {
    haptic.selection();
    setOtraDuracion(false);
    setDuration(duration === v && !otraDuracion ? '' : v);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader
        title="Entrenamiento"
        onCancel={() => router.back()}
        onDone={save}
        saving={saving}
        doneDisabled={!listo}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* ─── Caballo: fijo si ya vino elegido; si no, se elige acá ─── */}
        {paramId ? (
          <View style={st.cabeza}>
            <FotoCaballo uri={elegido?.image_url} nombre={elegido?.name ?? 'Caballo'} size={FOTO} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[ios.title1, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>{elegido?.name ?? ' '}</Text>
              {numero ? <Text style={[ios.headline, { color: c.textMuted }]} numberOfLines={1}>{numero}</Text> : null}
            </View>
          </View>
        ) : isLoading ? (
          <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: ui.inset, marginTop: 12 }}>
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
                  <View style={[st.aro, { borderColor: sel ? c.selText : 'transparent' }]}>
                    <FotoCaballo uri={h.image_url} nombre={h.name} size={FOTO} />
                    {sel ? (
                      <View style={[st.selBadge, { backgroundColor: c.sel, borderColor: c.bg }]}>
                        <Check size={12} color={c.onSel} strokeWidth={3.4} />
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

        {/* ─── Qué trabajo ─── */}
        <Text style={[ios.headline, st.etiqueta, { color: c.text }]} accessibilityRole="header">Trabajo</Text>
        <View style={st.grilla} accessibilityRole="radiogroup">
          {DISCIPLINES.map((d) => (
            <Opcion key={d} label={d} sel={discipline === d} onPress={() => { haptic.selection(); setDiscipline(d); }} style={st.tercio} />
          ))}
        </View>

        {/* ─── Cuánto ─── */}
        <Text style={[ios.headline, st.etiqueta, { color: c.text }]} accessibilityRole="header">Minutos</Text>
        <View style={st.fila} accessibilityRole="radiogroup">
          {DURACIONES.map((v) => (
            <Opcion key={v} label={v} sel={!otraDuracion && duration === v} onPress={() => elegirDuracion(v)} accesible={`${v} minutos`} />
          ))}
          <Opcion
            label={otraDuracion && duration ? duration : 'Otro'}
            sel={otraDuracion}
            onPress={() => { haptic.selection(); setOtraDuracion(true); setDuration(''); }}
            accesible="Otra duración"
          />
        </View>
        {otraDuracion ? (
          <View style={[st.otra, { backgroundColor: c.surface }]}>
            <TextInput
              value={duration}
              onChangeText={(t) => setDuration(t.replace(/[^0-9]/g, '').slice(0, 3))}
              placeholder="0"
              placeholderTextColor={c.textFaint}
              keyboardType="number-pad"
              inputMode="numeric"
              autoFocus
              style={[st.otraInput, { color: c.text }]}
              accessibilityLabel="Duración en minutos"
              selectTextOnFocus
            />
            <Text style={[ios.title3, { color: c.textMuted }]}>min</Text>
          </View>
        ) : null}

        {/* ─── Cómo quedó ─── */}
        <Text style={[ios.headline, st.etiqueta, { color: c.text }]} accessibilityRole="header">¿Cómo quedó?</Text>
        <View style={st.fila} accessibilityRole="radiogroup">
          {RESPONSES.map((r) => (
            <Opcion key={r} label={r} sel={response === r} onPress={() => { haptic.selection(); setResponse(response === r ? null : r); }} />
          ))}
        </View>

        {/* ─── Nota ─── */}
        <View style={[st.notaCaja, { backgroundColor: c.surface }]}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder={response === ALGO_RARO ? '¿Qué notaste?' : 'Nota (opcional)'}
            placeholderTextColor={c.textFaint}
            multiline
            style={[st.nota, { color: c.text }]}
            accessibilityLabel={response === ALGO_RARO ? 'Qué notaste' : 'Nota opcional'}
          />
        </View>
        {response === ALGO_RARO ? (
          <Text style={[ios.footnote, { color: c.textMuted, paddingHorizontal: ui.inset + 16, marginTop: 8 }]}>
            Queda anotado en la monta de hoy: lo ven el encargado y el dueño.
          </Text>
        ) : null}

        {/* ─── Más: distancia, esfuerzo y foto (plegado) ─── */}
        {mas ? (
          <Section style={{ marginTop: 16 }} separatorIndent={16}>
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
                        <Star size={28} color={lleno ? c.selText : c.borderStrong} fill={lleno ? c.sel : 'transparent'} strokeWidth={2} />
                      </Pressable>
                    );
                  })}
                </View>
              )}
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
              left={<Camera size={24} color={c.text} strokeWidth={2.2} />}
              value={photoUris.length ? `${photoUris.length} de 5` : undefined}
              onPress={pickPhoto}
              disabled={photoUris.length >= 5}
              minHeight={ui.rowField}
            />
          </Section>
        ) : (
          <Pressable
            onPress={() => { haptic.selection(); setMas(true); }}
            accessibilityRole="button"
            accessibilityLabel="Más: distancia, esfuerzo y foto"
            style={({ pressed }) => [st.mas, pressed && { opacity: 0.6 }]}
          >
            <Text style={[ios.headline, { color: c.textMuted }]}>Más</Text>
            <ChevronDown size={20} color={c.textMuted} strokeWidth={2.6} />
          </Pressable>
        )}

        {/* ─── Guardar: abajo, donde llega el pulgar ─── */}
        <PressableScale
          scaleTo={0.97}
          onPress={() => { if (!saving) save(); }}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Guardar entrenamiento"
          accessibilityState={{ disabled: !listo || saving, busy: saving }}
          style={[st.guardar, { backgroundColor: c.brand, opacity: listo && !saving ? 1 : 0.4 }]}
        >
          <Text style={[st.guardarTexto, { color: c.onBrand }]}>{saving ? 'Guardando…' : 'Guardar'}</Text>
        </PressableScale>
      </ScrollView>
    </View>
  );
}

/** Opción como botón grande (64 de alto): marrón claro solo la elegida. */
function Opcion({ label, sel, onPress, accesible, style }: {
  label: string; sel: boolean; onPress: () => void; accesible?: string; style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      scaleTo={0.96}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: sel }}
      accessibilityLabel={accesible ?? label}
      style={[st.opcion, { backgroundColor: sel ? c.sel : c.surface }, style]}
    >
      <Text style={[st.opcionTexto, { color: sel ? c.onSel : c.text }]} numberOfLines={1} adjustsFontSizeToFit>{label}</Text>
    </PressableScale>
  );
}

const st = StyleSheet.create({
  cabeza: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, marginTop: 8 },
  etiqueta: { paddingHorizontal: 20, marginTop: 22, marginBottom: 10 },
  caballos: { paddingHorizontal: ui.inset, gap: 14, paddingTop: 8 },
  caballo: { width: 84, alignItems: 'center' },
  aro: { padding: 3, borderRadius: (FOTO + 10) / 2, borderWidth: 2 },
  selBadge: { position: 'absolute', right: 0, bottom: 0, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: ui.inset },
  tercio: { flexBasis: '30%' },
  fila: { flexDirection: 'row', gap: 10, paddingHorizontal: ui.inset },
  opcion: { flex: 1, flexGrow: 1, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  opcionTexto: { fontSize: 19, lineHeight: 24, fontWeight: '600', letterSpacing: -0.4 },
  otra: {
    flexDirection: 'row', alignItems: 'center', gap: 10, height: 64, borderRadius: 18,
    marginHorizontal: ui.inset, marginTop: 10, paddingHorizontal: 18,
  },
  otraInput: { flex: 1, height: '100%', fontSize: 26, fontWeight: '700', paddingVertical: 0, fontVariant: ['tabular-nums'] },
  notaCaja: { marginHorizontal: ui.inset, marginTop: 22, borderRadius: 18 },
  nota: { minHeight: 76, fontSize: 19, lineHeight: 25, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 14, textAlignVertical: 'top' },
  mas: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 56, marginTop: 8 },
  campo: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  numero: { minWidth: 64, textAlign: 'right', fontWeight: '600', paddingVertical: 4 },
  estrellas: { flexDirection: 'row', gap: 4 },
  estrella: { padding: 3 },
  fotos: { gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  miniatura: { width: MINIATURA, height: MINIATURA, borderRadius: 12, overflow: 'hidden' },
  quitar: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  guardar: { marginHorizontal: ui.inset, marginTop: 16, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  guardarTexto: { fontSize: 20, lineHeight: 25, fontWeight: '700', letterSpacing: -0.4 },
});

/** Solo para el jinete: por un enlace, otro rol vuelve a su pestaña inicial. */
export default function NuevoEntrenamiento() {
  return <SoloParaRol roles={['jinete']}><NuevoEntrenamientoPantalla /></SoloParaRol>;
}
