import { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, Platform, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useNavigation, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Camera, Check, ChevronsUpDown, X } from 'lucide-react-native';

import { SheetHeader, Section, Row, Segmented, HorseGlyph, ios, ui } from '../components/ui';
import { AppImage } from '../components/AppImage';
import { PressableScale } from '../components/PressableScale';
import { ActionSheet, type Accion } from '../components/ActionSheet';
import { useToast } from '../components/Toast';
import { TileTipo, useRotuloTipo } from '../components/hoy/tipos';
import { diaConAnio } from '../components/hoy/formato';
import { useCreateEvent, EXPENSE_CATEGORIES } from '../hooks/use-events';
import { useHorses } from '../hooks/use-horses';
import { usePermisosMedicos } from '../hooks/use-medical';
import { mensajeDelServidor } from '../lib/errores';
import { ROLES_MEDICO_SOLO_LECTURA, rolCargaGastos } from '../../packages/shared/src';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { diaISO, hora } from '../lib/fechas';
import { montoParaApi } from '../lib/currency';
import { type Currency } from '../lib/currency';
import { useTheme } from '../lib/theme';

/**
 * Hoja "Nuevo evento" (hoja modal; la abre el "+" de la barra, Eventos, la ficha
 * del caballo y Finanzas). Es el ÚNICO formulario de alta de evento:
 * `eventos/nuevo` re-exporta esta pantalla.
 *
 * Params opcionales: `horse_id` (caballo ya elegido) y `tipo` (p. ej. `gasto`
 * desde Finanzas). Mismo guardado de siempre: `useCreateEvent` con tipo,
 * descripción, fecha, hora "HH:MM", caballo, y para gastos monto, moneda y
 * categoría; hasta 5 fotos.
 */

const TYPE_OPTIONS = ['salud', 'entrenamiento', 'tarea', 'carrera', 'gasto', 'nota'] as const;
const MAX_FOTOS = 5;

const PLACEHOLDERS: Record<string, string> = {
  salud: 'Ej: vacuna antigripal aplicada, sin reacciones',
  entrenamiento: 'Ej: vareo suave en pista de arena, 40 minutos',
  tarea: 'Ej: limpieza de box y cama nueva',
  carrera: 'Ej: Gran Premio Palermo 1200 m, 3° puesto',
  gasto: 'Ej: herrado completo cuatro manos',
  nota: 'Contá qué pasó',
};

/**
 * Qué tipos se ofrecen (lo que el servidor rechazaría no se muestra):
 * - Jinete solo "entrenamiento", peón solo "tarea".
 * - "gasto": solo quien ve finanzas (propietario, establecimiento y admin).
 * - "salud": la regla médica (`puedeSalud`). Ni encargado, jinete o peón, ni
 *   el propietario cuando el caballo elegido tiene veterinario asignado.
 */
function visibleTypeOptions(role: string | undefined, puedeSalud: boolean): readonly string[] {
  if (role === 'jinete') return ['entrenamiento'];
  if (role === 'peon') return ['tarea'];
  return TYPE_OPTIONS.filter((t) =>
    (t !== 'gasto' || (!!role && rolCargaGastos(role))) && (t !== 'salud' || puedeSalud));
}

/** Sin caballo elegido todavía, lo médico se decide solo por el rol. */
const rolCargaSalud = (role?: string) =>
  !!role && !(ROLES_MEDICO_SOLO_LECTURA as readonly string[]).includes(role);

function defaultTypeForRole(role?: string): string {
  if (role === 'jinete') return 'entrenamiento';
  if (role === 'peon') return 'tarea';
  return 'salud';
}

/** 'YYYY-MM-DD' → Date local al mediodía (para el selector). */
function fechaADate(iso: string): Date {
  const d = new Date(`${iso}T12:00:00`);
  return isNaN(d.getTime()) ? new Date() : d;
}

export default function NuevoEventoSheet() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ horse_id?: string; tipo?: string }>();
  const { user } = useAuth();
  const { c } = useTheme();
  const rotulo = useRotuloTipo();
  const { width } = useWindowDimensions();
  const anchoTipo = Math.floor((width - ui.inset * 2 - 20) / 3);
  const { data: horses } = useHorses();
  const createEvent = useCreateEvent();
  const toast = useToast();

  const paramHorse = typeof params.horse_id === 'string' ? params.horse_id : '';
  const [horseId, setHorseId] = useState(paramHorse || horses?.[0]?.id || '');

  // "salud" depende del caballo elegido: manda `puede_cargar_medico` del
  // servidor y, si no viene, la regla central (`puedeCargarMedico`).
  const caballo = horses?.find((h) => h.id === horseId);
  const medico = usePermisosMedicos(user, caballo);
  const puedeSalud = caballo && medico.listo ? medico.puedeCargar : rolCargaSalud(user?.role);
  const typeOpts = visibleTypeOptions(user?.role, puedeSalud);
  const paramTipo = typeof params.tipo === 'string' && typeOpts.includes(params.tipo) ? params.tipo : '';

  const [type, setType] = useState<string>(() => {
    const inicial = paramTipo || defaultTypeForRole(user?.role);
    return typeOpts.includes(inicial) ? inicial : (typeOpts[0] ?? 'nota');
  });
  // Si el tipo elegido deja de ofrecerse (se cambió a un caballo con
  // veterinario asignado), pasa al primero disponible.
  const tiposClave = typeOpts.join(',');
  useEffect(() => {
    if (typeOpts.length > 0 && !typeOpts.includes(type)) setType(typeOpts[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiposClave, type]);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => diaISO(new Date()));
  // La hora arranca en "ahora": casi siempre se carga lo que acaba de pasar.
  const [timeDate, setTimeDate] = useState(() => new Date());
  const [picker, setPicker] = useState<'date' | 'time' | null>(null);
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
    const result = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      mediaTypes: ['images'], allowsMultipleSelection: true, quality: 0.8,
      selectionLimit: MAX_FOTOS - photoUris.length,
    });
    if (!result.canceled) {
      setPhotoUris((prev) => [...prev, ...result.assets.map((a) => a.uri)].slice(0, MAX_FOTOS));
    }
  };

  // "HH:MM", que es lo único que acepta el backend (`@Matches(/^\d{2}:\d{2}$/)`).
  const timeStr = hora(timeDate.toISOString());

  const canSubmit = !!horseId && !!description.trim() && !createEvent.isPending;
  const isDirty = !!description.trim() || !!amount.trim() || photoUris.length > 0;

  // Tras guardar con éxito el back es programático: el guardia no debe frenarlo.
  const guardadoRef = useRef(false);

  // Intercepta salir (Cancelar, gesto o botón físico) y confirma solo si hay
  // formulario sucio.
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
    } catch (err) {
      haptic.error();
      // El servidor dice por qué (p. ej. un tipo que este rol no carga).
      setError(mensajeDelServidor(err, 'No se pudo crear el evento. Intentá de nuevo.'));
    }
  };

  const catSel = EXPENSE_CATEGORIES.find((cat) => cat.value === expenseCategory);
  const accionesCategoria: Accion[] = EXPENSE_CATEGORIES.map((cat) => ({
    label: cat.label,
    Icon: cat.Icon,
    onPress: () => { haptic.selection(); setExpenseCategory(cat.value); },
  }));

  const onFecha = (ev: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS !== 'ios') setPicker(null);
    if (ev.type === 'set' && d) setDate(diaISO(d));
  };
  const onHora = (ev: DateTimePickerEvent, d?: Date) => {
    if (Platform.OS !== 'ios') setPicker(null);
    if (ev.type === 'set' && d) setTimeDate(d);
  };

  const pillStyle = [st.pill, { backgroundColor: c.surfaceAlt }];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader
        title="Nuevo evento"
        onCancel={() => router.back()}
        onDone={handleSubmit}
        doneDisabled={!canSubmit}
        saving={createEvent.isPending}
      />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* ─── Tipo ─── */}
        {typeOpts.length > 1 ? (
          <>
            <Text style={[ios.subhead, st.rotulo, { color: c.text }]} accessibilityRole="header">Tipo</Text>
            <View style={st.grilla} accessibilityRole="radiogroup">
              {typeOpts.map((t) => {
                const activo = type === t;
                return (
                  <PressableScale
                    key={t}
                    scaleTo={0.96}
                    onPress={() => { if (!activo) { haptic.selection(); setType(t); } }}
                    style={[st.tipo, { width: anchoTipo, backgroundColor: c.surface, borderColor: activo ? c.selText : 'transparent' }]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: activo }}
                    accessibilityLabel={rotulo(t)}
                  >
                    <TileTipo tipo={t} size={32} />
                    <Text style={[st.tipoTexto, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>{rotulo(t)}</Text>
                  </PressableScale>
                );
              })}
            </View>
          </>
        ) : null}

        {/* ─── Caballo ─── */}
        <Text style={[ios.subhead, st.rotulo, { color: c.text }]} accessibilityRole="header">Caballo</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.caballos}>
          {(horses ?? []).map((h) => {
            const activo = horseId === h.id;
            return (
              <Pressable
                key={h.id}
                onPress={() => { if (!activo) { haptic.selection(); setHorseId(h.id); } }}
                style={st.caballo}
                accessibilityRole="radio"
                accessibilityState={{ selected: activo }}
                accessibilityLabel={h.name}
              >
                <View style={[st.aro, { borderColor: activo ? c.selText : 'transparent' }]}>
                  {h.image_url ? (
                    <AppImage source={{ uri: h.image_url }} style={st.foto} contentFit="cover" />
                  ) : (
                    <View style={[st.foto, { backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }]}>
                      <HorseGlyph size={28} color={c.textFaint} />
                    </View>
                  )}
                  {activo ? (
                    <View style={[st.tilde, { backgroundColor: c.brand, borderColor: c.bg }]}>
                      <Check size={12} color={c.onBrand} strokeWidth={3.2} />
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[ios.footnote, { color: activo ? c.text : c.textMuted, fontWeight: activo ? '600' : '500', maxWidth: 76 }]}
                  numberOfLines={1}
                >
                  {h.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* ─── Detalle ─── */}
        <Section header="Detalle">
          <TextInput
            key="descripcion"
            style={[ios.body, st.descripcion, { color: c.text }]}
            value={description}
            onChangeText={(t) => { setDescription(t); if (error) setError(''); }}
            placeholder={PLACEHOLDERS[type] ?? PLACEHOLDERS.nota}
            placeholderTextColor={c.textFaint}
            multiline
            textAlignVertical="top"
            accessibilityLabel="Descripción"
          />
          <View key="fecha" style={st.fila}>
            <Text style={[ios.body, { color: c.text, flex: 1 }]}>Fecha</Text>
            {Platform.OS === 'ios' ? (
              <>
                <DateTimePicker value={fechaADate(date)} mode="date" display="compact" locale="es-AR" onChange={onFecha} accentColor={c.brand} />
                <DateTimePicker value={timeDate} mode="time" display="compact" locale="es-AR" onChange={onHora} accentColor={c.brand} />
              </>
            ) : (
              <>
                <Pressable onPress={() => { haptic.selection(); setPicker('date'); }} style={pillStyle} accessibilityRole="button" accessibilityLabel={`Fecha: ${diaConAnio(date)}`}>
                  <Text style={[ios.body, { color: c.text }]}>{diaConAnio(date)}</Text>
                </Pressable>
                <Pressable onPress={() => { haptic.selection(); setPicker('time'); }} style={pillStyle} accessibilityRole="button" accessibilityLabel={`Hora: ${timeStr}`}>
                  <Text style={[ios.body, { color: c.text, fontVariant: ['tabular-nums'] }]}>{timeStr}</Text>
                </Pressable>
              </>
            )}
          </View>
          {type === 'gasto' ? (
            <View key="monto" style={st.fila}>
              <Text style={[ios.body, { color: c.text }]}>Monto</Text>
              <Segmented
                options={[{ value: 'ARS', label: 'ARS' }, { value: 'USD', label: 'USD' }] as const}
                value={currency}
                onChange={(v) => setCurrency(v as Currency)}
                height={30}
                style={{ width: 104 }}
              />
              <TextInput
                style={[ios.body, st.monto, { color: c.text }]}
                value={amount}
                onChangeText={setAmount}
                placeholder={currency === 'USD' ? 'US$ 0' : '$ 0'}
                placeholderTextColor={c.textFaint}
                keyboardType="decimal-pad"
                accessibilityLabel="Monto"
              />
            </View>
          ) : null}
          {type === 'gasto' ? (
            <Row
              key="categoria"
              title="Categoría"
              value={catSel?.label ?? 'Elegir'}
              right={<ChevronsUpDown size={16} color={c.textMuted} strokeWidth={2.2} style={{ marginLeft: 6 }} />}
              onPress={() => setSheet('categoria')}
            />
          ) : null}
        </Section>

        {/* ─── Fotos ─── */}
        <Section style={{ marginTop: 16 }}>
          <Row
            key="agregar"
            title="Agregar fotos"
            tinted
            left={<Camera size={22} color={c.brand} strokeWidth={2.2} fill={c.brand} stroke={c.surface} />}
            value={photoUris.length > 0 ? `${photoUris.length} de ${MAX_FOTOS}` : `Hasta ${MAX_FOTOS}`}
            disabled={photoUris.length >= MAX_FOTOS}
            onPress={pickPhoto}
          />
          {photoUris.length > 0 ? (
            <ScrollView key="miniaturas" horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.miniaturas}>
              {photoUris.map((uri, i) => (
                <View key={uri} style={st.miniatura}>
                  <AppImage source={{ uri }} style={StyleSheet.absoluteFill} />
                  <Pressable
                    style={st.quitar}
                    onPress={() => { haptic.light(); setPhotoUris((p) => p.filter((_, idx) => idx !== i)); }}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Quitar foto"
                  >
                    <X size={12} color="#FFFFFF" strokeWidth={2.8} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : null}
        </Section>

        {error ? <Text style={[ios.footnote, st.error, { color: c.danger }]}>{error}</Text> : null}
      </ScrollView>

      {/* Android: diálogos nativos de fecha y hora. */}
      {Platform.OS !== 'ios' && picker === 'date' ? (
        <DateTimePicker value={fechaADate(date)} mode="date" onChange={onFecha} />
      ) : null}
      {Platform.OS !== 'ios' && picker === 'time' ? (
        <DateTimePicker value={timeDate} mode="time" is24Hour onChange={onHora} />
      ) : null}

      <ActionSheet
        visible={sheet === 'categoria'}
        onClose={() => setSheet(null)}
        title="Categoría del gasto"
        acciones={accionesCategoria}
      />
    </View>
  );
}

const st = StyleSheet.create({
  rotulo: { fontWeight: '600', paddingLeft: 36, paddingRight: 20, paddingTop: 16, paddingBottom: 7 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: ui.inset },
  tipo: {
    height: 70, borderRadius: 18, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4,
  },
  tipoTexto: { fontSize: 13, lineHeight: 16, fontWeight: '600' },
  caballos: { gap: 18, paddingHorizontal: 20, paddingTop: 4 },
  caballo: { alignItems: 'center', gap: 7 },
  aro: { width: 70, height: 70, borderRadius: 35, borderWidth: 2.5, padding: 2.5, alignItems: 'center', justifyContent: 'center' },
  foto: { width: 60, height: 60, borderRadius: 30 },
  tilde: {
    position: 'absolute', right: -3, bottom: -3, width: 24, height: 24, borderRadius: 12, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
  descripcion: { minHeight: 74, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 11 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: ui.rowMin, paddingHorizontal: 16, paddingVertical: 8 },
  pill: { height: 34, paddingHorizontal: 11, borderRadius: 8, justifyContent: 'center' },
  monto: { flex: 1, minWidth: 0, textAlign: 'right', fontWeight: '600', fontVariant: ['tabular-nums'], paddingVertical: 0 },
  miniaturas: { gap: 8, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 2 },
  miniatura: { width: 64, height: 64, borderRadius: 12, overflow: 'hidden' },
  quitar: {
    position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  error: { paddingHorizontal: 36, paddingTop: 10 },
});
