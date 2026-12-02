/**
 * Formulario de turno, compartido por el alta (`agenda/nuevo`) y la edición
 * (`agenda/[id]/editar`).
 *
 * POR QUÉ existe: las dos pantallas eran un clon de 500 líneas la una de la
 * otra (grilla de tipos, carrusel de caballos, hora, avisos y los mismos
 * estilos). Cualquier ajuste había que hacerlo dos veces y se desincronizaban.
 * Acá vive TODO lo visual y la lógica del formulario; la pantalla solo aporta
 * los valores iniciales, la mutación y a dónde ir después de guardar.
 *
 * El componente dibuja la pantalla completa (header, scroll, CTA, hoja de
 * selección) porque el formulario ES la pantalla: no tiene sentido que cada
 * una vuelva a armar el esqueleto de root + footer.
 */
import { useState, useEffect, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert, Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Clock, Stethoscope, Hammer, Trophy, Bug, Syringe, Dumbbell, MoreHorizontal,
  Check, ChevronRight, Search,
  type LucideIcon,
} from 'lucide-react-native';
import { APPOINTMENT_TYPES, AVISOS, AVISO_DEFAULT, type AppointmentInput } from '../hooks/use-agenda';
import { useHorses } from '../hooks/use-horses';
import { DatePicker } from './DatePicker';
import { ScreenHeader } from './ScreenHeader';
import { AppImage } from './AppImage';
import { PressableScale } from './PressableScale';
import { BottomSheet } from './BottomSheet';
import { HorseshoeH } from './icons/equine';
import { haptic } from '../lib/haptics';
import { colors } from '../lib/colors';
import { useTheme, type ThemeColors } from '../lib/theme';
import { space, text, radius, weight, touch, shadow, brandShadow } from '../styles/tokens';
import { hora } from '../lib/fechas';

/** Un ícono por tipo de turno: la grilla se elige de un vistazo, sin leer. */
const ICONO_TIPO: Record<string, LucideIcon> = {
  veterinario: Stethoscope,
  herrador: Hammer,
  competencia: Trophy,
  desparasitacion: Bug,
  vacuna: Syringe,
  entrenamiento: Dumbbell,
  otro: MoreHorizontal,
};

const TIPOS = Object.keys(APPOINTMENT_TYPES);

/**
 * Hasta acá el carrusel de fotos es lo más rápido para elegir. Pasado este
 * número, arrastrar buscando una foto se vuelve peor que buscar por nombre.
 */
const TOPE_CARRUSEL = 6;

/**
 * Medidas propias de este formulario que no existen en la escala de tokens.
 * Van juntas y con nombre para que no queden números sueltos en los estilos.
 * Se exportan para que el esqueleto de carga de la edición tenga la misma silueta.
 */
export const MEDIDA_TURNO = {
  /** Celda de la grilla de tipos: ícono + rótulo de una línea. */
  celdaTipo: 78,
  /** Tarjeta del carrusel de caballos: entra un nombre corto sin cortarse. */
  tarjetaCaballo: 108,
  /** Foto dentro de la tarjeta, apaisada. */
  fotoCaballo: 58,
  /** Tope de la lista de la hoja de búsqueda: deja lugar al teclado. */
  listaPicker: 340,
} as const;

/** Grosor del anillo de selección de la tarjeta de caballo. */
const ANILLO = 2;

/** Lo que el formulario recibe para arrancar y contra lo que compara para saber si está sucio. */
export type ValoresTurno = {
  horseId: string;
  type: string;
  title: string;
  professional: string;
  aviso: number | null;
  /** 'YYYY-MM-DD' o '' si todavía no se eligió el día. */
  date: string;
  /** Solo importan la hora y los minutos. */
  timeDate: Date;
};

const horaPorDefecto = () => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; };

/**
 * Valores del alta. El aviso arranca en el default del backend: el caso común
 * es querer que avise, no tener que acordarse de pedirlo.
 */
export const VALORES_TURNO_VACIO: ValoresTurno = {
  horseId: '', type: 'veterinario', title: '', professional: '',
  aviso: AVISO_DEFAULT, date: '', timeDate: horaPorDefecto(),
};

/** Día + hora del formulario como un solo instante, o null si falta el día. */
function armarFecha(date: string, timeDate: Date): Date | null {
  if (!date) return null;
  const dt = new Date(date + 'T12:00:00');
  dt.setHours(timeDate.getHours(), timeDate.getMinutes(), 0, 0);
  return dt;
}

type Props = {
  /** Título del header ("Nuevo turno" / "Editar turno"). */
  titulo: string;
  /** Texto del CTA verde. */
  textoBoton: string;
  /** Valores con los que arranca. En el alta, `VALORES_TURNO_VACIO`. */
  inicial: ValoresTurno;
  /**
   * Alta: se puede guardar apenas hay caballo y día. Edición: además tiene
   * que haber cambiado algo, guardar lo mismo no tiene sentido.
   */
  requiereCambios?: boolean;
  /** Nombre a mostrar mientras la lista de caballos todavía no llegó (edición). */
  nombreCaballoInicial?: string;
  /** Textos del diálogo de descarte al salir con el formulario sucio. */
  descarte: { titulo: string; mensaje: string };
  /** Mensaje si `onSubmit` falla. */
  errorGuardar: string;
  pendiente: boolean;
  /** Recibe el cuerpo listo para el backend. Si tira, se muestra `errorGuardar`. */
  onSubmit: (dto: AppointmentInput) => Promise<unknown>;
  /** Después de guardar bien: la pantalla avisa y navega. */
  onGuardado: () => void;
};

export function FormularioTurno({
  titulo, textoBoton, inicial, requiereCambios = false, nombreCaballoInicial,
  descarte, errorGuardar, pendiente, onSubmit, onGuardado,
}: Props) {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { data: horses } = useHorses();

  const [horseId, setHorseId] = useState(inicial.horseId);
  const [pickerCaballo, setPickerCaballo] = useState(false);
  const [buscaCaballo, setBuscaCaballo] = useState('');
  const caballoElegido = (horses ?? []).find((h) => h.id === horseId);
  const [type, setType] = useState(inicial.type);
  const [title, setTitle] = useState(inicial.title);
  const [professional, setProfessional] = useState(inicial.professional);
  const [aviso, setAviso] = useState<number | null>(inicial.aviso);
  const [date, setDate] = useState(inicial.date);
  const [timeDate, setTimeDate] = useState(inicial.timeDate);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [error, setError] = useState('');

  const timeStr = hora(timeDate.toISOString());

  // En el alta no hay caballo elegido: se toma el primero apenas llega la lista.
  useEffect(() => {
    if (!horseId && horses?.[0]?.id) setHorseId(horses[0].id);
  }, [horses]);

  const fechaArmada = useMemo(() => armarFecha(date, timeDate), [date, timeDate]);
  const fechaInicial = useMemo(
    () => armarFecha(inicial.date, inicial.timeDate)?.getTime() ?? null,
    [inicial],
  );

  // Sucio = algo distinto de lo inicial. El caballo autoelegido del alta no
  // cuenta: el usuario todavía no tocó nada.
  const isDirty =
    (inicial.horseId !== '' && horseId !== inicial.horseId) ||
    type !== inicial.type ||
    title !== inicial.title ||
    professional !== inicial.professional ||
    aviso !== inicial.aviso ||
    (fechaArmada?.getTime() ?? null) !== fechaInicial;

  const canSubmit = !!horseId && !!date && !pendiente && (!requiereCambios || isDirty);

  // Tras guardar con éxito el back es programático: el guardia no debe frenarlo.
  const guardadoRef = useRef(false);

  // Confirmar descarte solo si el formulario está sucio.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardadoRef.current) return;
      e.preventDefault();
      Alert.alert(descarte.titulo, descarte.mensaje, [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty, descarte]);

  const handleSubmit = async () => {
    if (!horseId || !fechaArmada) { setError('Elegí el caballo y el día'); haptic.error(); return; }
    setError('');
    // El título no es obligatorio en la UI: si no se escribe nada, vale el
    // nombre del tipo elegido ("Veterinario"). El backend igual recibe un title.
    const tituloTurno = title.trim() || APPOINTMENT_TYPES[type]?.label || 'Turno';
    try {
      await onSubmit({
        horse_id: horseId,
        type,
        title: tituloTurno,
        scheduled_at: fechaArmada.toISOString(),
        professional: professional.trim() || null,
        remind_hours_before: aviso,
      });
      haptic.success();
      guardadoRef.current = true;
      onGuardado();
    } catch {
      haptic.error();
      setError(errorGuardar);
    }
  };

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <ScreenHeader scrollable showBack title={titulo} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* ─── Para qué: grilla de tipos, la decisión que ordena todo lo demás ── */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>Para qué</Text>
          <View style={s.grillaTipos}>
            {TIPOS.map((t) => {
              const Icono = ICONO_TIPO[t] ?? MoreHorizontal;
              const activo = type === t;
              return (
                <PressableScale
                  key={t}
                  style={[s.tipo, activo && s.tipoActivo]}
                  onPress={() => { haptic.selection(); setType(t); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={APPOINTMENT_TYPES[t].label}
                >
                  <Icono size={21} color={activo ? c.bg : c.textMuted} strokeWidth={1.9} />
                  <Text style={[s.tipoTexto, activo && s.tipoTextoActivo]} numberOfLines={1}>
                    {APPOINTMENT_TYPES[t].label}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {/* ─── Para qué caballo ───────────────────────────────────────────────
            Con pocos caballos se eligen por la foto, que es lo más rápido.
            Pasado ese número el carrusel obliga a arrastrar a ciegas buscando
            una foto, así que se cambia por una fila que abre una hoja con
            buscador: elegir entre veinte es un problema distinto al de elegir
            entre tres. */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>Para qué caballo</Text>

          {(horses ?? []).length > TOPE_CARRUSEL ? (
            <PressableScale
              style={s.elegirCaballo}
              onPress={() => { haptic.selection(); setPickerCaballo(true); }}
              accessibilityRole="button"
              accessibilityLabel="Elegir el caballo"
            >
              {caballoElegido?.image_url ? (
                <AppImage source={{ uri: caballoElegido.image_url }} style={s.elegirFoto} />
              ) : (
                <View style={[s.elegirFoto, s.caballoFotoVacia]}>
                  <HorseshoeH size={20} color={c.textFaint} />
                </View>
              )}
              <Text style={[s.elegirTexto, !caballoElegido && s.elegirPlaceholder]} numberOfLines={1}>
                {caballoElegido?.name ?? nombreCaballoInicial ?? 'Elegí un caballo'}
              </Text>
              <ChevronRight size={18} color={c.textFaint} strokeWidth={2.2} />
            </PressableScale>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.filaCaballos}
            >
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
                    {/* El contenedor tiene que estirarse: la foto pide el 100%
                        del ancho del padre, y si el padre se encoge al contenido
                        la imagen se queda sin ancho y no se ve nada. */}
                    <View style={s.caballoFotoWrap}>
                      {h.image_url ? (
                        <AppImage source={{ uri: h.image_url }} style={s.caballoFoto} />
                      ) : (
                        <View style={[s.caballoFoto, s.caballoFotoVacia]}>
                          <HorseshoeH size={26} color={c.textFaint} />
                        </View>
                      )}
                      {/* El check dice "es este" sin discutirle el color a la
                          foto; el borde duro competía con la imagen. */}
                      {activo && (
                        <View style={s.caballoCheck}>
                          <Check size={12} color={colors.white} strokeWidth={3} />
                        </View>
                      )}
                    </View>
                    <Text style={[s.caballoNombre, activo && s.caballoNombreActivo]} numberOfLines={1}>
                      {h.name}
                    </Text>
                  </PressableScale>
                );
              })}
            </ScrollView>
          )}
        </View>

        {/* ─── Cuándo ─────────────────────────────────────────────────────────── */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>Cuándo</Text>
          <DatePicker label="Día" value={date} onChange={setDate} />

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

        {/* ─── Aviso previo ───────────────────────────────────────────────────
            Cuatro opciones fijas en vez de un número libre: nadie piensa el
            recordatorio en horas, lo piensa en "un rato antes" o "el día
            anterior". "No avisar" es una opción explícita, no la ausencia de
            elección. */}
        <View style={s.seccion}>
          <Text style={s.rotulo}>Avisarme</Text>
          <View style={s.filaAvisos}>
            {AVISOS.map((a) => {
              const activo = aviso === a.horas;
              return (
                <PressableScale
                  key={a.label}
                  style={[s.aviso, activo && s.avisoActivo]}
                  onPress={() => { haptic.selection(); setAviso(a.horas); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={a.label}
                >
                  <Text style={[s.avisoTexto, activo && s.avisoTextoActivo]} numberOfLines={1}>
                    {a.label}
                  </Text>
                </PressableScale>
              );
            })}
          </View>
        </View>

        {/* Campos libres, sin rótulo: el placeholder describe. Son opcionales. */}
        <TextInput
          style={s.input}
          value={professional}
          onChangeText={setProfessional}
          placeholder="Quién atiende (opcional)"
          placeholderTextColor={c.textFaint}
          returnKeyType="done"
          maxLength={120}
        />

        <TextInput
          style={s.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Qué detalle (opcional)"
          placeholderTextColor={c.textFaint}
          returnKeyType="done"
        />

        {error ? <Text style={s.errorText}>{error}</Text> : null}
      </ScrollView>

      {/* Un solo CTA verde: el acento de la pantalla vive acá y en ningún otro lado. */}
      <View style={[s.footer, { paddingBottom: insets.bottom + space[4] }]}>
        <PressableScale
          style={[s.submitBtn, !canSubmit && s.submitBtnOff]}
          disabled={!canSubmit}
          onPress={handleSubmit}
          accessibilityRole="button"
          accessibilityLabel={textoBoton}
        >
          {pendiente
            ? <ActivityIndicator color={colors.white} size="small" />
            : <Text style={s.submitBtnText}>{textoBoton}</Text>
          }
        </PressableScale>
      </View>

      {/* Hoja de selección, solo para cuando hay muchos caballos. */}
      <BottomSheet
        visible={pickerCaballo}
        onClose={() => { setPickerCaballo(false); setBuscaCaballo(''); }}
        title="Elegí el caballo"
      >
        <View style={s.buscador}>
          <Search size={18} color={c.textFaint} strokeWidth={1.9} />
          <TextInput
            style={s.buscadorInput}
            value={buscaCaballo}
            onChangeText={setBuscaCaballo}
            placeholder="Buscar por nombre"
            placeholderTextColor={c.textFaint}
            autoCorrect={false}
            returnKeyType="search"
          />
        </View>

        <ScrollView style={s.pickerLista} keyboardShouldPersistTaps="handled">
          {(horses ?? [])
            .filter((h) => h.name.toLowerCase().includes(buscaCaballo.trim().toLowerCase()))
            .map((h) => {
              const activo = horseId === h.id;
              return (
                <PressableScale
                  key={h.id}
                  style={s.pickerFila}
                  onPress={() => {
                    haptic.selection();
                    setHorseId(h.id);
                    setPickerCaballo(false);
                    setBuscaCaballo('');
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={h.name}
                >
                  {h.image_url ? (
                    <AppImage source={{ uri: h.image_url }} style={s.pickerFoto} />
                  ) : (
                    <View style={[s.pickerFoto, s.caballoFotoVacia]}>
                      <HorseshoeH size={20} color={c.textFaint} />
                    </View>
                  )}
                  <Text style={s.pickerNombre} numberOfLines={1}>{h.name}</Text>
                  {activo && <Check size={19} color={c.brand} strokeWidth={2.6} />}
                </PressableScale>
              );
            })}
        </ScrollView>
      </BottomSheet>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  // `space[4] + 2` es el gutter horizontal de toda la app (índices, fichas, formularios).
  body: { paddingHorizontal: space[4] + 2, paddingTop: space[2], paddingBottom: space[10], gap: space[6] },
  seccion: { gap: space[3] },
  rotulo: { fontSize: text.sm, fontWeight: weight.semibold, color: c.textFaint },

  /* ─── Grilla de tipos ──────────────────────────────────────────────────── */
  grillaTipos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  tipo: {
    // Cuatro por fila: 23% deja lugar a los tres gaps sin que la cuarta caiga.
    width: '23%',
    height: MEDIDA_TURNO.celdaTipo, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center', gap: space[2],
    paddingHorizontal: space[1],
    backgroundColor: c.surface,
    ...(c.isDark ? {} : shadow.sm),
  },
  // Selección invertida (negro), no verde: el verde es guardar.
  tipoActivo: { backgroundColor: c.text },
  tipoTexto: { fontSize: text.xs, fontWeight: weight.medium, color: c.textMuted },
  tipoTextoActivo: { color: c.bg, fontWeight: weight.semibold },

  /* ─── Caballos ─────────────────────────────────────────────────────────── */
  filaCaballos: { gap: space[3], paddingVertical: space[1] },
  caballo: {
    width: MEDIDA_TURNO.tarjetaCaballo, borderRadius: radius.button, padding: space[2], gap: space[2],
    alignItems: 'center', backgroundColor: c.surface,
    // El anillo se reserva transparente desde el principio (como el foco de
    // los inputs): al seleccionar solo cambia el color y la tarjeta no salta.
    borderWidth: ANILLO, borderColor: 'transparent',
    ...(c.isDark ? {} : shadow.sm),
  },
  // Anillo verde y fino, no negro y grueso: el negro duro pegado a una foto se
  // lee como un error de recorte.
  caballoActivo: { borderColor: c.brand },
  caballoCheck: {
    position: 'absolute', top: -space[1], right: -space[1],
    width: space[5], height: space[5], borderRadius: radius.full,
    backgroundColor: c.brand,
    alignItems: 'center', justifyContent: 'center',
  },

  /* Fila selectora, para cuando hay demasiados caballos para un carrusel. */
  elegirCaballo: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    minHeight: touch.field, paddingHorizontal: space[4],
    borderRadius: radius.field, backgroundColor: c.surfaceAlt,
  },
  elegirFoto: { width: space[10], height: space[10], borderRadius: radius.md, backgroundColor: c.surface },
  elegirTexto: { flex: 1, fontSize: text.md, fontWeight: weight.semibold, color: c.text },
  elegirPlaceholder: { fontWeight: weight.regular, color: c.textFaint },

  /* Hoja de selección */
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    height: touch.min, borderRadius: radius.field,
    backgroundColor: c.surfaceAlt, paddingHorizontal: space[4],
    marginBottom: space[2],
  },
  buscadorInput: { flex: 1, fontSize: text.base, color: c.text, padding: 0 },
  pickerLista: { maxHeight: MEDIDA_TURNO.listaPicker },
  pickerFila: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    paddingVertical: space[3],
  },
  pickerFoto: { width: touch.min, height: touch.min, borderRadius: radius.md, backgroundColor: c.surfaceAlt },
  pickerNombre: { flex: 1, fontSize: text.md, fontWeight: weight.semibold, color: c.text },
  caballoFotoWrap: { alignSelf: 'stretch' },
  caballoFoto: { width: '100%', height: MEDIDA_TURNO.fotoCaballo, borderRadius: radius.thumb },
  caballoFotoVacia: { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  caballoNombre: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  caballoNombreActivo: { color: c.text, fontWeight: weight.semibold },

  /* ─── Hora ─────────────────────────────────────────────────────────────── */
  horaBtn: {
    flexDirection: 'row', alignItems: 'center', gap: space[3],
    minHeight: touch.field, borderRadius: radius.field,
    paddingHorizontal: space[4], backgroundColor: c.surfaceAlt,
  },
  horaLabel: { flex: 1, fontSize: text.base, color: c.textMuted },
  horaValor: { fontSize: text.base, fontWeight: weight.semibold, color: c.text, fontVariant: ['tabular-nums'] },

  /* ─── Aviso previo ─────────────────────────────────────────────────────── */
  filaAvisos: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  aviso: {
    paddingHorizontal: space[4], height: touch.min,
    borderRadius: radius.field, justifyContent: 'center',
    backgroundColor: c.surfaceAlt,
  },
  // Misma inversión que la grilla de tipos: el seleccionado es negro, no verde.
  avisoActivo: { backgroundColor: c.text },
  avisoTexto: { fontSize: text.sm, fontWeight: weight.medium, color: c.textMuted },
  avisoTextoActivo: { color: c.bg, fontWeight: weight.semibold },

  input: {
    height: touch.field, borderRadius: radius.field,
    paddingHorizontal: space[4], backgroundColor: c.surfaceAlt,
    fontSize: text.md, color: c.text,
  },
  errorText: { fontSize: text.sm, color: c.danger },

  footer: { paddingHorizontal: space[4] + 2, paddingTop: space[3] },
  submitBtn: {
    height: touch.button, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: c.brand,
    ...(c.isDark ? {} : brandShadow(c.brand)),
  },
  submitBtnOff: { opacity: 0.45 },
  submitBtnText: { fontSize: text.md, fontWeight: weight.semibold, color: colors.white, letterSpacing: -0.2 },
});
