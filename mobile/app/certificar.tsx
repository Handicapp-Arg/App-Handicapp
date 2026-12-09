import { useEffect, useMemo, useRef, useState } from 'react';
import { SoloParaRol } from '../components/SoloParaRol';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { ChevronsUpDown, ShieldCheck, Syringe, Pill, FlaskConical, Stethoscope, ScanText, type LucideIcon } from 'lucide-react-native';

import { SheetHeader, Section, Row, IconTile, HorseGlyph, ios, ui } from '../components/ui';
import { CampoFila } from '../components/gestion/Campos';
import { AppImage } from '../components/AppImage';
import { ActionSheet } from '../components/ActionSheet';
import { DatePicker } from '../components/DatePicker';
import { Avatar } from '../components/Avatar';
import { useToast } from '../components/Toast';
import { useAddMedicalRecord, MEDICAL_TYPE_LABELS, type CreateMedicalRecordDto } from '../hooks/use-medical';
import { useHorses } from '../hooks/use-horses';
import { useLibretaFotoDisponible } from '../hooks/use-libreta-foto';
import { Routes, nav } from '../lib/routes';
import { todayISO } from '../hooks/use-routines';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme, type ThemeColors } from '../lib/theme';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

/**
 * Hoja "Certificar / cargar evento sanitario" del veterinario (el "+" de su
 * barra). Misma lógica y endpoint que `caballos/[id]/sanidad-nuevo`
 * (`POST /horses/:id/medical` vía `useAddMedicalRecord`), con un paso previo:
 * elegir el caballo de una fila de fotos. Acepta `horse_id` para venir con
 * el caballo ya elegido.
 */
const MEDICAL_TYPES = ['vacuna', 'desparasitacion', 'analisis', 'tratamiento', 'sanidad'] as const;

/** Tile por tipo, con los mismos colores que el historial médico. */
const tileTipo = (t: string, c: ThemeColors): { color: string; Icon: LucideIcon } => {
  switch (t) {
    case 'vacuna': return { color: c.sys.pink, Icon: Syringe };
    case 'desparasitacion': return { color: c.sys.orange, Icon: Pill };
    case 'analisis': return { color: c.sys.indigo, Icon: FlaskConical };
    case 'tratamiento': return { color: c.sys.red, Icon: Stethoscope };
    default: return { color: c.sys.green, Icon: ShieldCheck };
  }
};

function CertificarPantalla() {
  const scrollHoja = useScrollHoja();
  const params = useLocalSearchParams<{ horse_id?: string; type?: string; name?: string }>();
  const horseParam = Array.isArray(params.horse_id) ? params.horse_id[0] : params.horse_id;
  const initialType = (MEDICAL_TYPES as readonly string[]).includes(params.type ?? '')
    ? (params.type as CreateMedicalRecordDto['type'])
    : 'vacuna';
  const initialName = typeof params.name === 'string' ? params.name : '';

  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const { data: horses, isLoading: cargandoCaballos } = useHorses();
  const fotoDisponible = useLibretaFotoDisponible();

  const [horseId, setHorseId] = useState<string>(horseParam ?? '');
  const addMedical = useAddMedicalRecord(horseId);
  const [form, setForm] = useState<CreateMedicalRecordDto>({ type: initialType, name: initialName, date: todayISO() });
  const [error, setError] = useState('');
  const [menuTipo, setMenuTipo] = useState(false);
  const guardado = useRef(false);

  // Si no vino caballo y hay uno solo, queda elegido.
  useEffect(() => {
    if (!horseId && horses?.length === 1) setHorseId(horses[0].id);
  }, [horses, horseId]);

  const horse = useMemo(() => horses?.find((h) => h.id === horseId), [horses, horseId]);
  const isDirty = form.name !== initialName || !!form.brand || !!form.notes || !!form.next_due;
  const canSubmit = !!horseId && !!form.name.trim() && !addMedical.isPending;

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardado.current) return;
      e.preventDefault();
      Alert.alert('¿Descartar el registro?', 'Vas a perder lo que escribiste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleSubmit = async () => {
    if (!horseId) { setError('Elegí el caballo.'); haptic.error(); return; }
    if (!form.name.trim()) { setError('Escribí el nombre o producto.'); haptic.error(); return; }
    setError('');
    try {
      await addMedical.mutateAsync({ ...form, name: form.name.trim() });
      haptic.success();
      toast.success(horse ? `Cargado en la libreta de ${horse.name}` : 'Registro agregado');
      guardado.current = true;
      router.back();
    } catch {
      haptic.error();
      setError('No se pudo guardar el registro. Probá de nuevo.');
    }
  };

  const tile = tileTipo(form.type, c);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        {...scrollHoja}
        stickyHeaderIndices={[0]}
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Encabezado fijo dentro de la lista: en iOS 26 la lista de una hoja se
            dibujaba encima de un encabezado hermano (Cancelar / ✓ tapados). */}
        <SheetHeader
          title="Certificar"
          onCancel={() => router.back()}
          onDone={handleSubmit}
          doneDisabled={!canSubmit}
          saving={addMedical.isPending}
        />
        {/* Caballo elegido */}
        <View style={s.caballo}>
          {horse?.image_url
            ? <AppImage source={{ uri: horse.image_url }} style={[s.foto, { backgroundColor: c.surfaceAlt }]} />
            : <View style={[s.foto, s.fotoVacia, { backgroundColor: c.surfaceAlt }]}><HorseGlyph size={26} color={c.textMuted} /></View>}
          <View style={{ flex: 1 }}>
            <Text style={[ios.title2, { color: c.text }]} numberOfLines={1}>
              {horse ? `${MEDICAL_TYPE_LABELS[form.type]} de ${horse.name}` : 'Elegí el caballo'}
            </Text>
            <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>
              {horse ? 'Evento sanitario' : 'Tocá su foto abajo'}
            </Text>
          </View>
        </View>

        {/* Fila de fotos para elegir el caballo */}
        {(horses?.length ?? 0) > 1 || !horse ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.fotos}>
            {cargandoCaballos ? (
              <Text style={[ios.subhead, { color: c.textMuted }]}>Cargando caballos…</Text>
            ) : (horses ?? []).length === 0 ? (
              <Text style={[ios.subhead, { color: c.textMuted }]}>No tenés caballos asignados.</Text>
            ) : (horses ?? []).map((h) => {
              const activo = h.id === horseId;
              return (
                <Pressable
                  key={h.id}
                  onPress={() => { haptic.selection(); setHorseId(h.id); setError(''); }}
                  style={s.fotoItem}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: activo }}
                  accessibilityLabel={h.name}
                >
                  <View style={[s.aro, { borderColor: activo ? c.brand : 'transparent' }]}>
                    {h.image_url
                      ? <AppImage source={{ uri: h.image_url }} style={[s.fotoChica, { backgroundColor: c.surfaceAlt }]} />
                      : <View style={[s.fotoChica, s.fotoVacia, { backgroundColor: c.surface }]}><HorseGlyph size={22} color={c.textMuted} /></View>}
                  </View>
                  <Text style={[ios.caption, { color: activo ? c.brand : c.textMuted, fontWeight: activo ? '600' : '400', marginTop: 4 }]} numberOfLines={1}>
                    {h.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {fotoDisponible && horse ? (
          <Section>
            <Row
              title="Cargar desde foto"
              subtitle="Libreta, certificado o análisis de AIE"
              tinted
              left={<IconTile color={c.sys.blue}><ScanText size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
              chevron
              onPress={() => {
                haptic.light();
                guardado.current = true;
                // La hoja se cierra y la revisión se abre en la ficha del caballo.
                router.back();
                setTimeout(() => nav.push(router, Routes.caballoSanidadFoto(horse.id)), 350);
              }}
            />
          </Section>
        ) : null}

        <Section header="Registro">
          <Row
            title="Tipo"
            left={<IconTile color={tile.color}><tile.Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
            right={
              <View style={s.tipoValor}>
                <Text style={[ios.body, { color: c.textMuted }]}>{MEDICAL_TYPE_LABELS[form.type]}</Text>
                <ChevronsUpDown size={16} color={c.textMuted} strokeWidth={2.2} />
              </View>
            }
            onPress={() => setMenuTipo(true)}
            accessibilityLabel={`Tipo: ${MEDICAL_TYPE_LABELS[form.type]}`}
          />
          <CampoFila
            label="Nombre"
            value={form.name}
            onChangeText={(v) => setForm((p) => ({ ...p, name: v }))}
            placeholder="Ej: Influenza equina"
            alignRight
            returnKeyType="next"
          />
          <DatePicker label="Fecha" value={form.date} onChange={(v) => setForm((p) => ({ ...p, date: v }))} maxDate={new Date()} />
          <DatePicker
            label="Vence"
            placeholder="Opcional"
            value={form.next_due ?? ''}
            onChange={(v) => setForm((p) => ({ ...p, next_due: v || undefined }))}
          />
        </Section>

        <Section>
          <CampoFila
            label="Laboratorio"
            labelWidth={116}
            value={form.brand ?? ''}
            onChangeText={(v) => setForm((p) => ({ ...p, brand: v || undefined }))}
            placeholder="Marca o laboratorio"
            alignRight
          />
          <CampoFila
            label="Notas"
            value={form.notes ?? ''}
            onChangeText={(v) => setForm((p) => ({ ...p, notes: v || undefined }))}
            placeholder="Ej: resultado negativo"
            alignRight
            multiline
          />
        </Section>

        {user ? (
          <Section
            header="Firma"
            footer={error
              ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
              : horse ? `Queda en la libreta sanitaria de ${horse.name}.` : undefined}
          >
            <Row
              title={user.name}
              subtitle="Lo cargás como veterinario"
              left={<Avatar name={user.name} avatarColor={(user as { avatar_color?: string | null }).avatar_color} size={36} />}
            />
          </Section>
        ) : error ? (
          <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 12 }]}>{error}</Text>
        ) : null}
      </ScrollView>

      <ActionSheet
        visible={menuTipo}
        onClose={() => setMenuTipo(false)}
        title="Tipo de registro"
        acciones={MEDICAL_TYPES.map((t) => ({
          label: MEDICAL_TYPE_LABELS[t],
          Icon: tileTipo(t, c).Icon,
          onPress: () => setForm((p) => ({ ...p, type: t })),
        }))}
      />
    </View>
  );
}

const s = StyleSheet.create({
  caballo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 4 },
  foto: { width: 52, height: 52, borderRadius: 26 },
  fotoVacia: { alignItems: 'center', justifyContent: 'center' },
  fotos: { paddingHorizontal: ui.inset, paddingTop: 16, gap: 12 },
  fotoItem: { alignItems: 'center', width: 64 },
  aro: { borderWidth: 2.5, borderRadius: 32, padding: 2 },
  fotoChica: { width: 52, height: 52, borderRadius: 26 },
  tipoValor: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});

/** Solo para el veterinario: por un enlace, otro rol vuelve a su pestaña inicial. */
export default function Certificar() {
  return <SoloParaRol roles={['veterinario']}><CertificarPantalla /></SoloParaRol>;
}
