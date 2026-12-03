import { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput,
  ActivityIndicator, KeyboardAvoidingView, Platform, TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, Star, X, Camera } from 'lucide-react-native';
import { useHorse } from '../../hooks/use-horses';
import { useCreateEvent } from '../../hooks/use-events';
import { useUpsertTrainingMetrics, useTrainingHistory, type TrainingHistoryItem } from '../../hooks/use-training-metrics';
import { todayISO, useSetRoutineTask } from '../../hooks/use-routines';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { colors } from '../../lib/colors';
import { PressableScale } from '../../components/PressableScale';
import { Avatar } from '../../components/Avatar';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { useToast } from '../../components/Toast';
import { Skeleton } from '../../components/Skeleton';
import { space, text, weight, radius, shadow, touch } from '../../styles/tokens';
import { AppImage } from '../../components/AppImage';
import { fechaHumana } from '../../lib/fechas';

const DISCIPLINES = ['Paso', 'Trote', 'Galope', 'Salto', 'Doma'] as const;
const RESPONSES = ['Bien', 'Normal', 'Cansado'] as const;

/**
 * Medidas propias del modo de campo (ADR 0001): se cargan a caballo, con
 * guantes y sol de frente, así que no se achican al tamaño de los tokens.
 */
/** Miniatura de cada foto sacada y del botón "Otra". */
const MINIATURA_FOTO = 72;
/** Botón de quitar foto sobre la miniatura: chico pero con hitSlop generoso. */
const QUITAR_FOTO = 18;
/** Columna de fecha en el historial: fija para que las filas queden alineadas. */
const ANCHO_FECHA_HISTORIAL = 60;
/** Alto del botón Guardar, un poco más que touch.button para el dedo con guante. */
const RELLENO_BOTON_CAMPO = space[4] + 2;

function StarsRow({ value, color, faint }: { value: number; color: string; faint: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: space[1] / 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={15}
          color={n <= value ? color : faint}
          fill={n <= value ? color : 'transparent'}
          strokeWidth={2}
        />
      ))}
    </View>
  );
}

function HistoryRow({ item, c, s }: { item: TrainingHistoryItem; c: ThemeColors; s: Styles }) {
  const parts: string[] = [];
  if (item.distance_km != null) parts.push(`${item.distance_km} km`);
  if (item.duration_min != null) parts.push(`${item.duration_min} min`);
  const meta = parts.join(' · ');
  return (
    <View style={s.histRow}>
      <View style={s.histDateBox}>
        <Text style={s.histDate} numberOfLines={1} adjustsFontSizeToFit>{fechaHumana(item.date)}</Text>
      </View>
      <View style={s.histBody}>
        <Text style={s.histDiscipline} numberOfLines={1}>
          {item.discipline ?? 'Monta'}
        </Text>
        {!!meta && <Text style={s.histMeta} numberOfLines={1}>{meta}</Text>}
      </View>
      {item.intensity != null && item.intensity > 0 && (
        <StarsRow value={item.intensity} color={c.brand} faint={c.borderStrong} />
      )}
    </View>
  );
}

/** Misma silueta que HistoryRow, para que al cargar no salte nada de lugar. */
function HistoryRowSkeleton({ s }: { s: Styles }) {
  return (
    <View style={s.histRow}>
      <View style={s.histDateBox}>
        <Skeleton height={text.sm} width="80%" />
      </View>
      <View style={[s.histBody, { gap: space[1] }]}>
        <Skeleton height={text.base} width="55%" />
        <Skeleton height={text.sm} width="35%" />
      </View>
    </View>
  );
}

export default function JineteHorse() {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const horseId = String(id);

  const { data: horse } = useHorse(horseId);
  const createEvent = useCreateEvent();
  const upsert = useUpsertTrainingMetrics(); // el id del evento (recién creado) se pasa en mutate
  const setTask = useSetRoutineTask(horseId);
  const { data: history, isLoading: histLoading, isError: histError, refetch: refetchHistory } = useTrainingHistory(horseId);

  const [discipline, setDiscipline] = useState<string | null>(null);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [intensity, setIntensity] = useState(0);
  const [response, setResponse] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [photoUris, setPhotoUris] = useState<string[]>([]);

  // Cámara directa: saca la foto en el momento (como el peón), de a una, hasta 5.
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

  const saving = createEvent.isPending || upsert.isPending;

  // Mini-resumen del mes en curso
  const summary = useMemo(() => {
    if (!history || history.length === 0) return null;
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    let count = 0;
    let km = 0;
    for (const it of history) {
      const d = new Date(`${it.date?.slice(0, 10)}T00:00:00`);
      if (d.getFullYear() === y && d.getMonth() === m) {
        count += 1;
        if (it.distance_km != null) km += it.distance_km;
      }
    }
    if (count === 0) return null;
    const kmTxt = km > 0 ? ` · ${Math.round(km * 10) / 10} km` : '';
    return `${count} ${count === 1 ? 'monta' : 'montas'}${kmTxt} este mes`;
  }, [history]);

  const resetForm = () => {
    setDiscipline(null);
    setDistance('');
    setDuration('');
    setIntensity(0);
    setResponse(null);
    setNote('');
    setPhotoUris([]);
  };

  const buildDescription = (): string => {
    let desc = discipline ?? 'Monta';
    if (response) desc += ` · Respondió: ${response}`;
    const n = note.trim();
    if (n) desc += `. ${n}`;
    return desc;
  };

  const save = async () => {
    if (!discipline) { haptic.error(); toast.error('Elegí una disciplina'); return; }
    haptic.light();
    try {
      const event = await createEvent.mutateAsync({
        type: 'entrenamiento',
        description: buildDescription(),
        date: todayISO(),
        horse_id: horseId,
        photoUris: photoUris.length > 0 ? photoUris : undefined,
      });
      // La monta también tilda "Entrenamiento" en la rutina del día (con su
      // autor y hora), para que la supervisión la cuente. Si falla, no frena.
      setTask.mutate({ date: todayISO(), task: 'trained', done: true });
      await upsert.mutateAsync({
        eventId: event.id,
        distance_km: distance ? parseFloat(distance) : undefined,
        duration_min: duration ? parseInt(duration, 10) : undefined,
        intensity: intensity > 0 ? intensity : undefined,
        discipline,
      });
      haptic.success();
      toast.success('Monta registrada');
      resetForm();
    } catch {
      haptic.error();
      toast.error('No se pudo guardar. Probá de nuevo.');
    }
  };

  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Header */}
      <View style={[s.header, { paddingTop: insets.top + space[3] }]}>
        <PressableScale
          style={s.backBtn}
          scaleTo={0.92}
          onPress={() => { haptic.light(); router.back(); }}
          accessibilityRole="button"
          accessibilityLabel="Volver"
          hitSlop={8}
        >
          <ChevronLeft size={32} color={c.text} strokeWidth={2.6} />
        </PressableScale>
        {horse?.image_url ? (
          <AppImage source={{ uri: horse.image_url }} style={s.photo} />
        ) : (
          <Avatar name={horse?.name ?? '?'} size={44} />
        )}
        <Text style={s.horseName} numberOfLines={1}>{horse?.name ?? '...'}</Text>
      </View>

      <ScrollView
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + space[8] }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ─── A) Registrar la monta ─── */}
        <Text style={s.sectionTitle}>Registrar monta</Text>

        <Text style={s.label}>Disciplina</Text>
        <View style={s.chipsWrap}>
          {DISCIPLINES.map((d) => {
            const active = discipline === d;
            return (
              <PressableScale
                key={d}
                style={[s.chip, active && s.chipActive]}
                scaleTo={0.95}
                onPress={() => { haptic.selection(); setDiscipline(d); }}
                accessibilityRole="button"
                accessibilityLabel={d}
                accessibilityState={{ selected: active }}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{d}</Text>
              </PressableScale>
            );
          })}
        </View>

        <View style={s.row}>
          <View style={s.rowItem}>
            <Text style={s.label}>Distancia (km)</Text>
            <TextInput
              style={s.input}
              value={distance}
              onChangeText={setDistance}
              placeholder="—"
              placeholderTextColor={c.textFaint}
              keyboardType="decimal-pad"
              inputMode="decimal"
            />
          </View>
          <View style={s.rowItem}>
            <Text style={s.label}>Duración (min)</Text>
            <TextInput
              style={s.input}
              value={duration}
              onChangeText={setDuration}
              placeholder="—"
              placeholderTextColor={c.textFaint}
              keyboardType="number-pad"
              inputMode="numeric"
            />
          </View>
        </View>

        <Text style={s.label}>Esfuerzo</Text>
        <View style={s.starsInput}>
          {[1, 2, 3, 4, 5].map((n) => {
            const filled = n <= intensity;
            return (
              <PressableScale
                key={n}
                style={s.starTouch}
                scaleTo={0.88}
                onPress={() => { haptic.selection(); setIntensity(intensity === n ? 0 : n); }}
                accessibilityRole="button"
                accessibilityLabel={`${n} de 5 en esfuerzo`}
                hitSlop={4}
              >
                <Star
                  size={34}
                  color={filled ? c.brand : c.borderStrong}
                  fill={filled ? c.brand : 'transparent'}
                  strokeWidth={2}
                />
              </PressableScale>
            );
          })}
        </View>

        <Text style={s.label}>¿Cómo respondió?</Text>
        <View style={s.chipsWrap}>
          {RESPONSES.map((r) => {
            const active = response === r;
            return (
              <PressableScale
                key={r}
                style={[s.chip, active && s.chipActive]}
                scaleTo={0.95}
                onPress={() => { haptic.selection(); setResponse(active ? null : r); }}
                accessibilityRole="button"
                accessibilityLabel={r}
                accessibilityState={{ selected: active }}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{r}</Text>
              </PressableScale>
            );
          })}
        </View>
        <TextInput
          style={s.noteInput}
          value={note}
          onChangeText={setNote}
          placeholder="Nota (opcional)…"
          placeholderTextColor={c.textFaint}
          multiline
          textAlignVertical="top"
        />

        <Text style={s.label}>Fotos de la monta <Text style={s.labelOpt}>(opcional)</Text></Text>
        {photoUris.length === 0 ? (
          <TouchableOpacity
            style={s.photoBtnFull}
            onPress={pickPhoto}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Sacar foto de la monta"
          >
            <Camera size={22} color={c.brand} strokeWidth={2} />
            <Text style={s.photoBtnFullText}>Sacar foto</Text>
          </TouchableOpacity>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2] }}>
            {photoUris.map((uri, i) => (
              <View key={uri} style={s.photoThumb}>
                <AppImage source={{ uri }} style={s.photoImg} />
                <TouchableOpacity
                  style={s.photoRemove}
                  onPress={() => { haptic.light(); setPhotoUris((p) => p.filter((_, idx) => idx !== i)); }}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Quitar foto"
                >
                  <X size={12} color={colors.white} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            ))}
            {photoUris.length < 5 && (
              <TouchableOpacity
                style={s.photoAdd}
                onPress={pickPhoto}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Agregar otra foto"
              >
                <Camera size={20} color={c.textMuted} strokeWidth={2} />
                <Text style={s.photoAddText}>Otra</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        )}

        <PressableScale
          style={s.saveBtn}
          scaleTo={0.97}
          onPress={save}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel="Guardar monta"
        >
          {saving
            ? <ActivityIndicator color={colors.white} />
            : <Text style={s.saveText}>Guardar monta</Text>}
        </PressableScale>

        {/* ─── B) Progreso / historial ─── */}
        <View style={s.progressHead}>
          <Text style={s.sectionTitle}>Progreso</Text>
          {!!summary && <Text style={s.summary}>{summary}</Text>}
        </View>

        {histLoading ? (
          <View style={s.histList}>
            {[1, 2, 3].map((i) => <HistoryRowSkeleton key={i} s={s} />)}
          </View>
        ) : histError && (!history || history.length === 0) ? (
          <ErrorState onRetry={refetchHistory} />
        ) : !history || history.length === 0 ? (
          <EmptyState
            icon="calendar-outline"
            title="Sin montas registradas"
            message="Todavía no registraste montas para este caballo."
          />
        ) : (
          <View style={s.histList}>
            {history.map((item, index) => (
              <Animated.View key={item.id} entering={FadeInDown.delay(index * 40).duration(280)}>
                <HistoryRow item={item} c={c} s={s} />
              </Animated.View>
            ))}
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[4],
    paddingBottom: space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.border,
  },
  backBtn: {
    width: touch.field,
    height: touch.field,
    borderRadius: radius.full,
    backgroundColor: c.surfaceAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photo: { width: touch.min, height: touch.min, borderRadius: radius.full, backgroundColor: c.surfaceAlt },
  horseName: {
    flex: 1,
    fontSize: text.xl,
    fontWeight: weight.extrabold,
    color: c.text,
  },
  content: {
    paddingHorizontal: space[5],
    paddingTop: space[4],
  },
  sectionTitle: {
    fontSize: text.lg,
    fontWeight: weight.extrabold,
    color: c.text,
  },
  label: {
    fontSize: text.sm,
    marginTop: space[4],
    marginBottom: space[2],
    fontWeight: weight.semibold,
    color: c.textMuted,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space[2],
  },
  chip: {
    minHeight: touch.field,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space[5],
    paddingVertical: space[3],
    borderRadius: radius.full,
    backgroundColor: c.surfaceAlt,
  },
  starsInput: {
    flexDirection: 'row',
    gap: space[1],
  },
  starTouch: {
    padding: space[3],
  },
  chipActive: {
    backgroundColor: c.brand,
  },
  chipText: {
    fontSize: text.md,
    fontWeight: weight.semibold,
    color: c.text,
  },
  // Blanco fijo sobre el verde de marca: ver nota en `saveText`.
  chipTextActive: { color: colors.white },
  row: {
    flexDirection: 'row',
    gap: space[3],
  },
  rowItem: { flex: 1 },
  input: {
    minHeight: touch.field,
    backgroundColor: c.surfaceAlt,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    fontSize: text.lg,
    fontWeight: weight.semibold,
    color: c.text,
  },
  noteInput: {
    marginTop: space[3],
    backgroundColor: c.surfaceAlt,
    borderRadius: radius.lg,
    padding: space[4],
    minHeight: space[20],
    fontSize: text.base,
    fontWeight: weight.medium,
    color: c.text,
  },
  photoThumb: { width: MINIATURA_FOTO, height: MINIATURA_FOTO, borderRadius: radius.md, overflow: 'hidden', position: 'relative' },
  photoImg: { width: '100%', height: '100%' },
  photoRemove: {
    position: 'absolute', top: space[1], right: space[1], width: QUITAR_FOTO, height: QUITAR_FOTO, borderRadius: radius.full,
    // Velo del theme sobre la foto (antes un rgba suelto): en claro es tinta al 35%, en oscuro negro al 60%.
    backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center',
  },
  photoAdd: {
    width: MINIATURA_FOTO, height: MINIATURA_FOTO, borderRadius: radius.md, borderWidth: 1.5,
    borderColor: c.borderStrong, borderStyle: 'dashed', justifyContent: 'center',
    alignItems: 'center', gap: space[1] / 2, backgroundColor: c.surfaceAlt,
  },
  photoAddText: { fontSize: text.xs, color: c.textFaint, fontWeight: weight.semibold },
  labelOpt: { color: c.textFaint, fontWeight: weight.regular },
  photoBtnFull: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    height: touch.field,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: c.borderStrong,
    borderStyle: 'dashed',
    backgroundColor: c.surfaceAlt,
  },
  photoBtnFullText: { fontSize: text.base, color: c.brand, fontWeight: weight.semibold },
  saveBtn: {
    marginTop: space[5],
    minHeight: touch.button,
    backgroundColor: c.brand,
    borderRadius: radius.lg,
    paddingVertical: RELLENO_BOTON_CAMPO,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.md,
  },
  // Blanco fijo: es texto SOBRE el verde de marca, que es igual de claro de día y de noche
  // (mismo criterio que `button.primaryText` en styles/common). El theme no tiene un "onBrand".
  saveText: {
    fontSize: text.lg,
    fontWeight: weight.bold,
    color: colors.white,
  },
  progressHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: space[8],
    marginBottom: space[2],
  },
  summary: {
    fontSize: text.sm,
    fontWeight: weight.semibold,
    color: c.brand,
  },
  histList: {
    marginTop: space[2],
    gap: space[2],
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: space[3],
    ...(c.isDark ? {} : shadow.sm),
  },
  histDateBox: {
    width: ANCHO_FECHA_HISTORIAL,
    alignItems: 'center',
  },
  histDate: {
    fontSize: text.sm,
    fontWeight: weight.bold,
    color: c.textMuted,
    textTransform: 'capitalize',
  },
  histBody: { flex: 1 },
  histDiscipline: {
    fontSize: text.base,
    fontWeight: weight.bold,
    color: c.text,
  },
  histMeta: {
    fontSize: text.sm,
    marginTop: space[1] / 4,
    fontWeight: weight.medium,
    color: c.textMuted,
  },
});
