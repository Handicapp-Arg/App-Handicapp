/**
 * Formulario de turno, compartido por el alta (`agenda/nuevo`) y la edición
 * (`agenda/[id]/editar`).
 *
 * Sistema "Nativo": es una lista agrupada como el alta de evento de Calendario
 * de iOS. Caballo y tipo arriba (con su foto y su tile de color), después el
 * detalle, el cuándo (píldoras de fecha y hora que despliegan el selector
 * nativo en la misma celda), el aviso y las notas. "Guardar" va en la barra de
 * navegación. Tipo y aviso se eligen con el menú nativo del sistema
 * (ActionSheet); el caballo, con una hoja con buscador.
 *
 * La pantalla solo aporta los valores iniciales, la mutación y a dónde ir
 * después de guardar.
 */
import { useState, useEffect, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, ActivityIndicator, Alert, Platform, Pressable,
} from 'react-native';
import { useNavigation } from 'expo-router';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Stethoscope, Hammer, Trophy, Bug, Syringe, Dumbbell, MoreHorizontal, Check, Search,
  type LucideIcon,
} from 'lucide-react-native';
import { APPOINTMENT_TYPES, AVISOS, AVISO_DEFAULT, type AppointmentInput } from '../hooks/use-agenda';
import { useHorses } from '../hooks/use-horses';
import { DatePicker } from './DatePicker';
import { ScreenHeader, HeaderButton } from './ScreenHeader';
import { AppImage } from './AppImage';
import { BottomSheet } from './BottomSheet';
import { ActionSheet } from './ActionSheet';
import { Section, Row, IconTile, HorseGlyph, ios, ui } from './ui';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';
import { hora } from '../lib/fechas';

/** Un ícono por tipo de turno. */
const ICONO_TIPO: Record<string, LucideIcon> = {
  veterinario: Stethoscope,
  herrador: Hammer,
  competencia: Trophy,
  desparasitacion: Bug,
  vacuna: Syringe,
  entrenamiento: Dumbbell,
  otro: MoreHorizontal,
};

/** Color del tile de cada tipo (colores del sistema, como las categorías de evento). */
export const colorTileTurno = (tipo: string, c: ThemeColors): string => ({
  veterinario: c.sys.pink,
  vacuna: c.sys.pink,
  desparasitacion: c.sys.teal,
  herrador: c.sys.orange,
  entrenamiento: c.sys.green,
  competencia: c.sys.indigo,
} as Record<string, string>)[tipo] ?? c.sys.gray;

const TIPOS = Object.keys(APPOINTMENT_TYPES);

/** Con más caballos que esto, la hoja de elegir muestra el buscador. */
const TOPE_SIN_BUSCADOR = 6;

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
  /** Notas libres (opcional; el backend ya acepta `notes`). */
  notes?: string;
};

const horaPorDefecto = () => { const d = new Date(); d.setHours(9, 0, 0, 0); return d; };

/**
 * Valores del alta. El aviso arranca en el default del backend: el caso común
 * es querer que avise, no tener que acordarse de pedirlo.
 */
export const VALORES_TURNO_VACIO: ValoresTurno = {
  horseId: '', type: 'veterinario', title: '', professional: '',
  aviso: AVISO_DEFAULT, date: '', timeDate: horaPorDefecto(), notes: '',
};

/** Día + hora del formulario como un solo instante, o null si falta el día. */
function armarFecha(date: string, timeDate: Date): Date | null {
  if (!date) return null;
  const dt = new Date(date + 'T12:00:00');
  dt.setHours(timeDate.getHours(), timeDate.getMinutes(), 0, 0);
  return dt;
}

type Props = {
  /** Título de la barra ("Nuevo turno" / "Editar turno"). */
  titulo: string;
  /** Texto accesible del botón Guardar de la barra. */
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
  const { c } = useTheme();
  const { data: horses } = useHorses();

  const [horseId, setHorseId] = useState(inicial.horseId);
  const [pickerCaballo, setPickerCaballo] = useState(false);
  const [buscaCaballo, setBuscaCaballo] = useState('');
  const caballoElegido = (horses ?? []).find((h) => h.id === horseId);
  const [type, setType] = useState(inicial.type);
  const [title, setTitle] = useState(inicial.title);
  const [professional, setProfessional] = useState(inicial.professional);
  const [notes, setNotes] = useState(inicial.notes ?? '');
  const [aviso, setAviso] = useState<number | null>(inicial.aviso);
  const [date, setDate] = useState(inicial.date);
  const [timeDate, setTimeDate] = useState(inicial.timeDate);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [menu, setMenu] = useState<'tipo' | 'aviso' | null>(null);
  const [error, setError] = useState('');

  const timeStr = hora(timeDate.toISOString());
  const etiquetaTipo = APPOINTMENT_TYPES[type]?.label ?? 'Turno';
  const etiquetaAviso = AVISOS.find((a) => a.horas === aviso)?.label
    ?? (aviso ? `${aviso} h antes` : 'No avisar');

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
    notes !== (inicial.notes ?? '') ||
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
    const tituloTurno = title.trim() || etiquetaTipo;
    try {
      await onSubmit({
        horse_id: horseId,
        type,
        title: tituloTurno,
        scheduled_at: fechaArmada.toISOString(),
        professional: professional.trim() || null,
        notes: notes.trim() || null,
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

  // Ref para que el botón de la barra no se rearme con cada tecla.
  const submitRef = useRef(handleSubmit);
  submitRef.current = handleSubmit;
  const botonBarra = useMemo(() => (
    pendiente
      ? <ActivityIndicator color={c.brand} />
      : (
        <View accessibilityLabel={textoBoton}>
          <HeaderButton label="Guardar" disabled={!canSubmit} onPress={() => submitRef.current()} />
        </View>
      )
  ), [pendiente, canSubmit, c.brand, textoBoton]);

  const IconoTipo = ICONO_TIPO[type] ?? MoreHorizontal;
  const filtro = buscaCaballo.trim().toLowerCase();
  const caballosFiltrados = (horses ?? []).filter((h) => h.name.toLowerCase().includes(filtro));

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 48 }}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader title={titulo} right={botonBarra} />

        {/* ─── Caballo y tipo ─────────────────────────────────────────────── */}
        <Section separatorIndent={58} style={{ marginTop: 12 }}>
          <Row
            title="Caballo"
            value={caballoElegido?.name ?? nombreCaballoInicial ?? 'Elegir'}
            valueStyle={!caballoElegido && !nombreCaballoInicial ? { color: c.textFaint } : undefined}
            left={caballoElegido?.image_url ? (
              <AppImage source={{ uri: caballoElegido.image_url }} style={[st.foto, { backgroundColor: c.surfaceAlt }]} />
            ) : (
              <IconTile color={c.sys.gray}><HorseGlyph size={18} color="#fff" /></IconTile>
            )}
            chevron
            onPress={() => setPickerCaballo(true)}
            accessibilityLabel={`Caballo: ${caballoElegido?.name ?? 'sin elegir'}`}
          />
          <Row
            title="Tipo"
            value={etiquetaTipo}
            left={<IconTile color={colorTileTurno(type, c)}><IconoTipo size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
            chevron
            onPress={() => setMenu('tipo')}
            accessibilityLabel={`Tipo: ${etiquetaTipo}`}
          />
        </Section>

        {/* ─── Detalle ────────────────────────────────────────────────────── */}
        <Section>
          <CampoTexto
            value={title}
            onChangeText={setTitle}
            placeholder={`Título (${etiquetaTipo})`}
            accessibilityLabel="Título"
            c={c}
          />
          <CampoTexto
            value={professional}
            onChangeText={setProfessional}
            placeholder="Quién atiende"
            accessibilityLabel="Profesional"
            maxLength={120}
            c={c}
          />
        </Section>

        {/* ─── Cuándo ─────────────────────────────────────────────────────── */}
        <Section>
          <DatePicker label="Día" value={date} onChange={setDate} />
          <View>
            <View style={st.campoFila}>
              <Text style={[ios.body, { color: c.text, flex: 1 }]}>Hora</Text>
              <Pressable
                onPress={() => { haptic.selection(); setShowTimePicker((v) => !v); }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Hora: ${timeStr}`}
                accessibilityState={{ expanded: showTimePicker }}
                style={[st.pill, { backgroundColor: c.surfaceAlt }]}
              >
                <Text style={[ios.body, { color: showTimePicker ? c.brand : c.text, fontVariant: ['tabular-nums'] }]}>{timeStr}</Text>
              </Pressable>
            </View>
            {showTimePicker && (
              <DateTimePicker
                value={timeDate}
                mode="time"
                is24Hour
                locale="es-AR"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                textColor={c.text}
                themeVariant={c.isDark ? 'dark' : 'light'}
                onChange={(e, selected) => {
                  // En Android el diálogo se cierra solo; en iOS el spinner
                  // queda desplegado hasta que se toca de nuevo la píldora.
                  if (Platform.OS !== 'ios') setShowTimePicker(false);
                  if (selected && (Platform.OS === 'ios' || e.type === 'set')) setTimeDate(selected);
                }}
              />
            )}
          </View>
        </Section>

        {/* ─── Aviso ──────────────────────────────────────────────────────── */}
        <Section footer="Te mandamos un aviso antes del turno.">
          <Row title="Aviso" value={etiquetaAviso} chevron onPress={() => setMenu('aviso')} />
        </Section>

        {/* ─── Notas ──────────────────────────────────────────────────────── */}
        <Section>
          <TextInput
            style={[ios.body, st.notas, { color: c.text }]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Notas"
            placeholderTextColor={c.textFaint}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Notas"
          />
        </Section>

        {error ? (
          <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 12 }]} accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </ScrollView>

      {/* Menú nativo para tipo y aviso. */}
      <ActionSheet
        visible={menu !== null}
        onClose={() => setMenu(null)}
        title={menu === 'tipo' ? 'Tipo de turno' : 'Avisarme'}
        acciones={menu === 'tipo'
          ? TIPOS.map((t) => ({
            label: APPOINTMENT_TYPES[t].label,
            Icon: ICONO_TIPO[t],
            onPress: () => setType(t),
          }))
          : menu === 'aviso'
            ? AVISOS.map((a) => ({ label: a.label, onPress: () => setAviso(a.horas) }))
            : []}
      />

      {/* Hoja para elegir el caballo (con buscador si son muchos). */}
      <BottomSheet
        visible={pickerCaballo}
        onClose={() => { setPickerCaballo(false); setBuscaCaballo(''); }}
        title="Elegí el caballo"
        avoidKeyboard
      >
        {(horses ?? []).length > TOPE_SIN_BUSCADOR ? (
          <View style={[st.buscador, { backgroundColor: c.surfaceAlt }]}>
            <Search size={17} color={c.textFaint} strokeWidth={2.2} />
            <TextInput
              style={[ios.body, { flex: 1, color: c.text, padding: 0 }]}
              value={buscaCaballo}
              onChangeText={setBuscaCaballo}
              placeholder="Buscar"
              placeholderTextColor={c.textFaint}
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
        ) : null}
        <ScrollView style={st.pickerLista} keyboardShouldPersistTaps="handled">
          <View style={{ backgroundColor: c.surface, borderRadius: ui.groupRadius, overflow: 'hidden' }}>
            {caballosFiltrados.map((h, i) => {
              const activo = horseId === h.id;
              return (
                <View key={h.id}>
                  {i > 0 ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 64 }} /> : null}
                  <Row
                    title={h.name}
                    left={h.image_url ? (
                      <AppImage source={{ uri: h.image_url }} style={[st.fotoLista, { backgroundColor: c.surfaceAlt }]} />
                    ) : (
                      <View style={[st.fotoLista, st.centro, { backgroundColor: c.surfaceAlt }]}>
                        <HorseGlyph size={20} color={c.textFaint} />
                      </View>
                    )}
                    right={activo ? <Check size={20} color={c.brand} strokeWidth={2.6} /> : undefined}
                    onPress={() => {
                      setHorseId(h.id);
                      setPickerCaballo(false);
                      setBuscaCaballo('');
                    }}
                    accessibilityLabel={activo ? `${h.name}, elegido` : h.name}
                  />
                </View>
              );
            })}
          </View>
          {!caballosFiltrados.length ? (
            <Text style={[ios.subhead, { color: c.textMuted, textAlign: 'center', paddingVertical: 20 }]}>
              No hay caballos con ese nombre.
            </Text>
          ) : null}
        </ScrollView>
      </BottomSheet>
    </>
  );
}

/** Campo de texto de una línea dentro de una lista agrupada (como Ajustes). */
function CampoTexto({
  value, onChangeText, placeholder, accessibilityLabel, maxLength, c,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  maxLength?: number;
  c: ThemeColors;
}) {
  return (
    <View style={st.campoFila}>
      <TextInput
        style={[ios.body, { flex: 1, color: c.text, padding: 0 }]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        returnKeyType="done"
        maxLength={maxLength}
        accessibilityLabel={accessibilityLabel}
      />
    </View>
  );
}

const st = StyleSheet.create({
  foto: { width: ui.tile, height: ui.tile, borderRadius: 8 },
  fotoLista: { width: 36, height: 36, borderRadius: 10 },
  centro: { alignItems: 'center', justifyContent: 'center' },
  campoFila: { flexDirection: 'row', alignItems: 'center', minHeight: ui.rowMin, paddingVertical: 8, paddingHorizontal: 16, gap: 12 },
  pill: { borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6 },
  notas: { minHeight: 110, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14 },
  buscador: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    height: 40, borderRadius: 12, paddingHorizontal: 12, marginBottom: 12,
  },
  pickerLista: { maxHeight: 380 },
});
