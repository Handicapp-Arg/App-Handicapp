import { useState, useEffect, useMemo, useRef } from 'react';
import { montoParaApi } from '../../../lib/currency';
import {
  View, Text, StyleSheet, ScrollView, Pressable,
  TextInput, ActivityIndicator, Alert, useWindowDimensions, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useNavigation } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker from '@react-native-community/datetimepicker';
import { AppImage } from '../../../components/AppImage';
import {
  X, Camera, Clock, Syringe,
  HeartPulse, Dumbbell, ClipboardList, Trophy, Receipt, StickyNote,
  type LucideIcon,
} from 'lucide-react-native';
import { useCreateEvent, EXPENSE_CATEGORIES } from '../../../hooks/use-events';
import { useHorses } from '../../../hooks/use-horses';
import { useAuth } from '../../../lib/auth';
import { DatePicker } from '../../../components/DatePicker';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { ActionSheet, type Accion } from '../../../components/ActionSheet';
import { FilaSelector } from '../../../components/FilaSelector';
import { PressableScale } from '../../../components/PressableScale';
import { HorseshoeH } from '../../../components/icons/equine';
import { haptic } from '../../../lib/haptics';
import { hora, diaISO } from '../../../lib/fechas';
import { CURRENCY_OPTIONS, type Currency } from '../../../lib/currency';
import { colors, makeEventTypeColors } from '../../../lib/colors';
import { useTheme, type ThemeColors } from '../../../lib/theme';
import { space, text, radius, weight, touch, shadow, brandShadow, anchoCelda } from '../../../styles/tokens';
import { useToast } from '../../../components/Toast';

const TYPE_OPTIONS = ['salud', 'entrenamiento', 'tarea', 'carrera', 'gasto', 'nota'] as const;

/* ─── Medidas propias del formulario (no existen en tokens) ─── */
/** Celda de tipo: ícono + rótulo en dos pisos; más alta que un botón (56) para que respire. */
const ALTO_TIPO = 84;
/** Tarjeta de caballo del carrusel: ancho fijo para que la foto no cambie de forma según el nombre. */
const ANCHO_CABALLO = 108;
const ALTO_FOTO_CABALLO = 58;
/** El relato: alto mínimo de ~4 líneas para invitar a escribir, no un input de una línea. */
const ALTO_MIN_RELATO = 132;
/** Interlineado de `text.md` en párrafos (~1.4x), como lee un cuerpo de texto. */
const INTERLINEADO_MD = 24;
/** Píldora del toggle de moneda: el relleno interno separa la píldora activa del riel. */
const RIEL_MONEDA = 3;
/** Miniatura de foto adjunta y su botón de quitar. */
const MINIATURA = 72;
const QUITAR_FOTO = 20;
/** Fila estilo Más: minHeight 52 es la medida canónica de CONVENCIONES-UI. */
const ALTO_FILA_MENU = 52;
/** Foto de galería y carrete: hasta 5 por evento. */
const MAX_FOTOS = 5;

const TYPE_ICONS: Record<string, LucideIcon> = {
  salud: HeartPulse,
  entrenamiento: Dumbbell,
  tarea: ClipboardList,
  carrera: Trophy,
  gasto: Receipt,
  nota: StickyNote,
};

// Gating por rol en la UI: jinete solo "entrenamiento", peón solo "tarea".
function visibleTypeOptions(role?: string): readonly string[] {
  if (role === 'jinete') return ['entrenamiento'];
  if (role === 'peon') return ['tarea'];
  return TYPE_OPTIONS;
}

function defaultTypeForRole(role?: string): string {
  if (role === 'jinete') return 'entrenamiento';
  if (role === 'peon') return 'tarea';
  return 'salud';
}

export default function NuevoEventoScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  // Tres por fila, medidas en píxeles y no en porcentaje (ver `anchoCelda`).
  const { width: anchoPantalla } = useWindowDimensions();
  const anchoTipo = anchoCelda(anchoPantalla, 3, space[2] + 2, space[4] + 2);
  const eventTypeColors = makeEventTypeColors(c);
  const typeOpts = visibleTypeOptions(user?.role);
  const { data: horses } = useHorses();
  const createEvent = useCreateEvent();
  const toast = useToast();

  const [horseId, setHorseId] = useState(horses?.[0]?.id ?? '');
  const [type, setType] = useState<string>(() => defaultTypeForRole(user?.role));
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => diaISO(new Date()));
  // La hora arranca en "ahora": casi siempre se carga lo que acaba de pasar.
  // Hasta ahora el formulario nunca la mandaba y TODOS los eventos quedaban sin
  // hora, aunque la columna y el DTO ya existían.
  const [timeDate, setTimeDate] = useState(() => new Date());
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [amount, setAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [currency, setCurrency] = useState<Currency>('ARS');
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [sheet, setSheet] = useState<'categoria' | null>(null);

  // Si los caballos llegan después del primer render, preseleccionar el primero.
  useEffect(() => {
    if (!horseId && horses?.[0]?.id) setHorseId(horses[0].id);
  }, [horses]);

  const pickPhoto = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { toast.error('Necesitamos acceso a tu galería.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8, selectionLimit: MAX_FOTOS,
    });
    if (!result.canceled) {
      setPhotoUris((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, MAX_FOTOS));
    }
  };

  // "HH:MM", que es lo único que acepta el backend (`@Matches(/^\d{2}:\d{2}$/)`).
  const timeStr = hora(timeDate.toISOString());

  const canSubmit = !!horseId && !!description.trim() && !createEvent.isPending;
  const isDirty = !!description.trim() || !!amount.trim() || photoUris.length > 0;

  // Tras guardar con exito el back es programatico: el guardia no debe frenarlo.
  const guardadoRef = useRef(false);

  // Intercepta salir (back del header, gesto o botón físico) y confirma solo
  // si hay formulario sucio.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardadoRef.current) return;
      e.preventDefault();
      Alert.alert('¿Descartar cambios?', 'Vas a perder lo que escribiste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleSubmit = async () => {
    if (!horseId) { setError('Elegí un caballo'); haptic.error(); return; }
    if (!description.trim()) { setError('Contá qué pasó'); haptic.error(); return; }
    if (type === 'gasto' && amount.trim() && !montoParaApi(amount)) { setError('Revisá el monto'); haptic.error(); return; }
    setError('');
    try {
      await createEvent.mutateAsync({
        type, description, date, horse_id: horseId,
        event_time: timeStr,
        amount: type === 'gasto' && amount ? montoParaApi(amount) : undefined,
        expense_category: type === 'gasto' && expenseCategory ? expenseCategory : undefined,
        currency: type === 'gasto' ? currency : undefined,
        photoUris: photoUris.length > 0 ? photoUris : undefined,
      });
      haptic.success();
      guardadoRef.current = true;
      toast.success('Evento creado');
      router.back();
    } catch {
      haptic.error();
      setError('No se pudo crear el evento. Intentá de nuevo.');
    }
  };

  const horseSel = horses?.find((h) => h.id === horseId);
  const catSel = EXPENSE_CATEGORIES.find((cat) => cat.value === expenseCategory);

  const accionesCategoria: Accion[] = EXPENSE_CATEGORIES.map((cat) => ({
    label: cat.label,
    Icon: cat.Icon,
    onPress: () => setExpenseCategory(cat.value),
  }));

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      {/* El caballo elegido es el contexto de la pantalla: va de subtítulo. */}
      <ScreenHeader scrollable showBack title="Cargar algo" subtitle={horseSel?.name} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* ─── Qué pasó: la grilla es la primera decisión ─────────────────────── */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>Qué pasó</Text>
          <View style={s.grillaTipos}>
            {typeOpts.map((t) => {
              const Icono = TYPE_ICONS[t] ?? StickyNote;
              const activo = type === t;
              return (
                <PressableScale
                  key={t}
                  style={[s.tipo, { width: anchoTipo }, activo && s.tipoActivo]}
                  onPress={() => { haptic.selection(); setType(t); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={eventTypeColors[t]?.label ?? t}
                >
                  <Icono size={21} color={activo ? c.bg : c.textMuted} strokeWidth={1.9} />
                  <Text style={[s.tipoTexto, activo && s.tipoTextoActivo]} numberOfLines={1}>
                    {eventTypeColors[t]?.label ?? t}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {/* ─── Caballo: se elige por la foto, igual que en el turno nuevo ─────── */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>De qué caballo</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filaCaballos}>
            {(horses ?? []).map((h) => {
              const activo = horseId === h.id;
              return (
                <PressableScale
                  key={h.id}
                  style={[s.caballo, activo && s.caballoActivo]}
                  onPress={() => { haptic.selection(); setHorseId(h.id); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={h.name}
                >
                  {h.image_url ? (
                    <AppImage source={{ uri: h.image_url }} style={s.caballoFoto} />
                  ) : (
                    <View style={[s.caballoFoto, s.caballoFotoVacia]}>
                      <HorseshoeH size={26} color={c.textFaint} />
                    </View>
                  )}
                  <Text style={[s.caballoNombre, activo && s.caballoNombreActivo]} numberOfLines={1}>
                    {h.name}
                  </Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>

        {/* El relato es el corazón del evento: campo grande, sin rótulo. */}
        <TextInput
          style={s.textarea}
          value={description}
          onChangeText={setDescription}
          placeholder="Contá qué pasó. Por ejemplo: comió todo, buen ánimo, salió al potrero temprano."
          placeholderTextColor={c.textFaint}
          multiline
          textAlignVertical="top"
        />

        <View style={s.seccion}>
          <Text style={s.rotulo}>Cuándo</Text>
          <DatePicker label="Día" value={date} onChange={setDate} />

          {/* Misma fila de hora que el turno nuevo: un solo patrón para todo
              lo que se agenda o se registra. */}
          <PressableScale
            onPress={() => { haptic.selection(); setShowTimePicker(true); }}
            style={s.horaBtn}
            accessibilityRole="button"
            accessibilityLabel={`Hora: ${timeStr}`}
          >
            <Text style={s.horaLabel}>Hora</Text>
            <Text style={s.horaValor}>{timeStr}</Text>
            <Clock size={18} color={c.textFaint} strokeWidth={1.8} />
          </PressableScale>

          {showTimePicker && (
            <DateTimePicker
              value={timeDate}
              mode="time"
              is24Hour
              display={Platform.OS === 'ios' ? 'spinner' : 'default'}
              onChange={(_, selected) => {
                // En Android la hoja nativa se cierra sola; en iOS el spinner
                // queda montado hasta que el usuario sale de la sección.
                setShowTimePicker(Platform.OS === 'ios');
                if (selected) setTimeDate(selected);
              }}
            />
          )}
        </View>

        {/* Monto y categoría: solo para gastos */}
        {type === 'gasto' && (
          <View style={s.seccion}>
            <Text style={s.rotulo}>Cuánto</Text>
            <View style={s.montoRow}>
              <View style={s.monedaToggle}>
                {CURRENCY_OPTIONS.map((opt) => (
                  <PressableScale
                    key={opt.value}
                    style={[s.monedaBtn, currency === opt.value && s.monedaBtnActiva]}
                    onPress={() => { haptic.selection(); setCurrency(opt.value); }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: currency === opt.value }}
                    accessibilityLabel={`Moneda ${opt.label}`}
                  >
                    <Text style={[s.monedaText, currency === opt.value && s.monedaTextActiva]}>
                      {opt.label}
                    </Text>
                  </PressableScale>
                ))}
              </View>
              <TextInput
                style={s.input}
                value={amount}
                onChangeText={setAmount}
                placeholder="Monto"
                placeholderTextColor={c.textFaint}
                keyboardType="decimal-pad"
              />
            </View>
            <FilaSelector
              primera
              label="Categoría"
              valor={catSel?.label}
              placeholder="Elegir"
              onPress={() => setSheet('categoria')}
            />
          </View>
        )}

        {/* Adjuntos: fila nativa; las miniaturas aparecen solo si hay fotos */}
        <View>
          <Pressable
            style={({ pressed }) => [s.fotosRow, pressed && { backgroundColor: c.surfaceAlt }]}
            onPress={() => { haptic.selection(); pickPhoto(); }}
            accessibilityRole="button"
            accessibilityLabel="Agregar fotos"
            disabled={photoUris.length >= MAX_FOTOS}
          >
            <Camera size={20} color={c.textMuted} strokeWidth={1.8} />
            <Text style={s.fotosRowText}>Agregar fotos</Text>
            {photoUris.length > 0 && (
              <Text style={s.fotosRowCount}>{photoUris.length}/{MAX_FOTOS}</Text>
            )}
          </Pressable>
          {photoUris.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space[2], paddingTop: space[2] }}>
              {photoUris.map((uri, i) => (
                <View key={uri} style={s.photoThumb}>
                  <AppImage source={{ uri }} style={s.photoImg} />
                  <Pressable
                    style={s.photoRemove}
                    onPress={() => { haptic.light(); setPhotoUris((p) => p.filter((_, idx) => idx !== i)); }}
                    hitSlop={space[2]}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar foto"
                  >
                    {/* Blanco fijo: la cruz va sobre el velo oscuro de una FOTO, no sobre una superficie del tema. */}
                    <X size={12} color={colors.white} strokeWidth={2.5} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {error ? <Text style={s.errorText}>{error}</Text> : null}
      </ScrollView>

      {/* Un solo CTA: el verde vive acá y en ningún otro lado */}
      <View style={[s.footer, { paddingBottom: insets.bottom + space[4] }]}>
        <PressableScale
          style={[s.submitBtn, !canSubmit && s.submitBtnOff]}
          disabled={!canSubmit}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityLabel="Cargar el evento"
        >
          {/* Blanco fijo sobre el verde de marca, igual que el texto del botón. */}
          {createEvent.isPending
            ? <ActivityIndicator color={colors.white} size="small" />
            : <Text style={s.submitBtnText}>Cargar</Text>
          }
        </PressableScale>
      </View>

      <ActionSheet
        visible={sheet === 'categoria'}
        onClose={() => setSheet(null)}
        title="Categoría del gasto"
        acciones={accionesCategoria}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  // `space[4] + 2` y `space[2] + 2` son el padding lateral y el gap que recibe
  // `anchoCelda` arriba: si cambian acá sin cambiar allá, la tercera celda cae.
  body: { paddingHorizontal: space[4] + 2, paddingTop: space[2], paddingBottom: space[10], gap: space[6] },
  seccion: { gap: space[3] },
  rotulo: { fontSize: text.sm, fontWeight: weight.semibold, color: c.textFaint },

  /* ─── Grilla de tipos ──────────────────────────────────────────────────── */
  grillaTipos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] + 2 },
  tipo: {
    // El ancho lo calcula la pantalla con `anchoCelda`: en porcentaje, tres
    // celdas más sus dos espacios se pasaban por un pixel y la tercera caía.
    height: ALTO_TIPO, borderRadius: radius.card,
    alignItems: 'center', justifyContent: 'center', gap: space[2],
    paddingHorizontal: space[1],
    backgroundColor: c.surface,
    ...(c.isDark ? {} : shadow.sm),
  },
  // Selección invertida (negro), no verde: el verde es guardar.
  tipoActivo: { backgroundColor: c.text },
  tipoTexto: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  tipoTextoActivo: { color: c.bg, fontWeight: weight.semibold },

  /* ─── Caballos ─────────────────────────────────────────────────────────── */
  // Mismo gap que la grilla de tipos, para que las dos tiras se lean como una.
  filaCaballos: { gap: space[2] + 2, paddingVertical: space[1] },
  caballo: {
    // El padding de la tarjeta activa baja 2 porque suma un borde de 2: así la
    // foto no salta de tamaño al seleccionar (padding + borde = constante).
    width: ANCHO_CABALLO, borderRadius: radius.button, padding: space[2] + 2, gap: space[2],
    alignItems: 'center', backgroundColor: c.surface,
    ...(c.isDark ? {} : shadow.sm),
  },
  caballoActivo: { borderWidth: 2, borderColor: c.text, padding: space[2] },
  caballoFoto: { width: '100%', height: ALTO_FOTO_CABALLO, borderRadius: radius.thumb },
  caballoFotoVacia: { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  caballoNombre: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  caballoNombreActivo: { color: c.text, fontWeight: weight.semibold },

  /* ─── Campos ───────────────────────────────────────────────────────────── */
  textarea: {
    minHeight: ALTO_MIN_RELATO, borderRadius: radius.card,
    paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[4],
    backgroundColor: c.surfaceAlt,
    fontSize: text.md, lineHeight: INTERLINEADO_MD, color: c.text,
  },
  input: {
    flex: 1, height: touch.field, borderRadius: radius.field,
    paddingHorizontal: space[4], backgroundColor: c.surfaceAlt,
    fontSize: text.md, color: c.text,
  },
  horaBtn: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    minHeight: touch.field, borderRadius: radius.field,
    paddingHorizontal: space[4], backgroundColor: c.surfaceAlt,
  },
  horaLabel: { flex: 1, fontSize: text.base, color: c.textMuted },
  horaValor: { fontSize: text.base, fontWeight: weight.semibold, color: c.text, fontVariant: ['tabular-nums'] },
  montoRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  monedaToggle: { flexDirection: 'row', backgroundColor: c.surfaceAlt, borderRadius: radius.field, padding: RIEL_MONEDA },
  // El radio interno es el externo menos el riel: así las esquinas quedan concéntricas.
  monedaBtn: { paddingHorizontal: space[3], paddingVertical: space[2], borderRadius: radius.field - RIEL_MONEDA },
  monedaBtnActiva: { backgroundColor: c.surface },
  monedaText: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  monedaTextActiva: { color: c.text },
  errorText: { fontSize: text.sm, color: c.danger },

  /* ─── Fotos ────────────────────────────────────────────────────────────── */
  photoThumb: { width: MINIATURA, height: MINIATURA, borderRadius: radius.thumb, overflow: 'hidden', position: 'relative' },
  photoImg: { width: '100%', height: '100%' },
  photoRemove: {
    position: 'absolute', top: space[1], right: space[1], width: QUITAR_FOTO, height: QUITAR_FOTO, borderRadius: radius.full,
    backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center',
  },
  fotosRow: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    minHeight: ALTO_FILA_MENU,
  },
  fotosRowText: { flex: 1, fontSize: text.md, color: c.text },
  fotosRowCount: { fontSize: text.sm, color: c.textFaint },

  // Mismo lateral que `body` para que el CTA quede alineado con la grilla.
  footer: { paddingHorizontal: space[4] + 2, paddingTop: space[3] },
  submitBtn: {
    height: touch.button, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.brand,
    ...(c.isDark ? {} : brandShadow(c.brand)),
  },
  submitBtnOff: { opacity: 0.45 },
  // Blanco fijo: texto sobre el verde de marca, no sobre una superficie del tema.
  submitBtnText: { fontSize: text.md, fontWeight: weight.semibold, color: colors.white, letterSpacing: -0.2 },
});
