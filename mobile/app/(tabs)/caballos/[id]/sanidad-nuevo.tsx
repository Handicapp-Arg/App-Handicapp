import { useState, useEffect, useRef } from 'react';
import { Text, View, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { ShieldCheck, Syringe, Pill, FlaskConical, Stethoscope, Check, ScanText, type LucideIcon } from 'lucide-react-native';

import {
  useAddMedicalRecord, useCorregirMedicalRecord, useMedicalRecords, formDesdeRegistro,
  MEDICAL_TYPE_LABELS, RESULTADOS_ANALISIS, ETIQUETA_RESULTADO, usePermisosMedicos, type CreateMedicalRecordDto,
} from '../../../../hooks/use-medical';
import { useAuth } from '../../../../lib/auth';
import { parcheDeCorreccion, soloCamposDelTipo } from '../../../../../packages/shared/src/auditoria-medica';
import { SegmentoOpcional } from '../../../../components/caballo/Campos';
import { conVencimientoAutomatico } from '../../../../../packages/shared/src/sanidad';
import { useHorse } from '../../../../hooks/use-horses';
import { useLibretaFotoDisponible } from '../../../../hooks/use-libreta-foto';
import { Routes, nav } from '../../../../lib/routes';
import { todayISO } from '../../../../hooks/use-routines';
import { DatePicker } from '../../../../components/DatePicker';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { useToast } from '../../../../components/Toast';
import { haptic } from '../../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { IconTile, Row, Section, ios } from '../../../../components/ui';
import { mensajeDelServidor } from '../../../../lib/errores';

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

export default function SanidadNuevoScreen() {
  const params = useLocalSearchParams<{ id: string; type?: string; name?: string; editar?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // Corregir: ?editar=<id del registro> abre esta misma pantalla ya completada.
  const editarId = typeof params.editar === 'string' && params.editar ? params.editar : null;
  // Prefill opcional ("Certificar" desde la libreta pasa type=sanidad&name=...).
  const initialType = (MEDICAL_TYPES as readonly string[]).includes(params.type ?? '')
    ? (params.type as CreateMedicalRecordDto['type'])
    : 'vacuna';
  const initialName = typeof params.name === 'string' ? params.name : '';

  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const toast = useToast();

  const { data: horse } = useHorse(id);
  const fotoDisponible = useLibretaFotoDisponible();
  const addMedical = useAddMedicalRecord(id);
  const corregir = useCorregirMedicalRecord(id);
  const { data: records } = useMedicalRecords(id);
  const original = editarId ? records?.find((r) => r.id === editarId && !r.voided_at) ?? null : null;
  const today = todayISO();

  const [form, setForm] = useState<CreateMedicalRecordDto>(() => (
    original ? formDesdeRegistro(original) : { type: initialType, name: initialName, date: today }
  ));
  // Si los registros llegan después de montar, se completa una sola vez.
  const completado = useRef(!!original);
  useEffect(() => {
    if (!original || completado.current) return;
    completado.current = true;
    setForm(formDesdeRegistro(original));
  }, [original]);
  const guardando = addMedical.isPending || corregir.isPending;
  const [error, setError] = useState('');
  // Al guardar con éxito salimos con back: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  // Quien no puede cargar (o corregir ese registro) y llegó por un enlace vuelve a Sanidad.
  const { user } = useAuth();
  const permisos = usePermisosMedicos(user, horse);
  const registroAEditar = editarId ? records?.find((r) => r.id === editarId) ?? null : null;
  const sinPermiso = permisos.listo && (editarId
    ? !!registroAEditar && !permisos.puedeModificar(registroAEditar)
    : !permisos.puedeCargar);
  useEffect(() => {
    if (!sinPermiso) return;
    guardado.current = true;
    router.replace(Routes.caballoSanidad(id) as never);
  }, [sinPermiso, id, router]);

  const isDirty = original
    ? Object.keys(parcheDeCorreccion(original, soloCamposDelTipo({ ...form }))).length > 0
    : form.name !== initialName || !!form.brand || !!form.batch || !!form.notes || !!form.next_due
      || !!form.laboratory || !!form.protocol_number || !!form.result;
  const canSubmit = !!form.name.trim() && !guardando && (!editarId || (!!original && isDirty));

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!isDirty || guardado.current) return;
      e.preventDefault();
      Alert.alert(original ? '¿Descartar la corrección?' : '¿Descartar el registro?', 'Vas a perder lo que escribiste.', [
        { text: 'Seguir editando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, isDirty]);

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Escribí el nombre o producto.'); haptic.error(); return; }
    setError('');
    try {
      if (original) await corregir.mutateAsync({ original, form });
      else await addMedical.mutateAsync(form);
      haptic.success();
      toast.success(original ? 'Registro corregido' : 'Registro agregado');
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudo guardar el registro. Probá de nuevo.'));
    }
  };

  const campo = (value: string, onChange: (v: string) => void, placeholder: string, multiline = false) => (
    <TextInput
      style={[ios.body, multiline ? st.multilinea : st.campo, { color: c.text }]}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={c.textFaint}
      multiline={multiline}
      returnKeyType={multiline ? 'default' : 'next'}
    />
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader
        title={editarId ? 'Corregir registro' : 'Nuevo registro sanitario'}
        subtitle={horse?.name}
        right={<HeaderButton label={guardando ? 'Guardando…' : 'Guardar'} onPress={handleSubmit} disabled={!canSubmit} />}
      />

      {fotoDisponible && !editarId ? (
        <Section footer="La app lee la foto y vos revisás cada registro antes de guardarlo.">
          <Row
            title="Cargar desde foto"
            tinted
            left={<IconTile color={c.sys.blue}><ScanText size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
            chevron
            onPress={() => { haptic.light(); nav.replace(router, Routes.caballoSanidadFoto(id)); }}
          />
        </Section>
      ) : null}

      <Section header="Qué le hiciste" separatorIndent={58}>
        {MEDICAL_TYPES.map((t) => {
          const tile = tileTipo(t, c);
          const activo = form.type === t;
          return (
            <Row
              key={t}
              title={MEDICAL_TYPE_LABELS[t]}
              left={<IconTile color={tile.color}><tile.Icon size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
              right={activo ? <Check size={20} color={c.brand} strokeWidth={2.8} /> : undefined}
              onPress={() => setForm((p) => conVencimientoAutomatico(p, { type: t }))}
              accessibilityLabel={`${MEDICAL_TYPE_LABELS[t]}${activo ? ', elegido' : ''}`}
            />
          );
        })}
      </Section>

      <Section header="Qué se aplicó">
        {campo(form.name, (v) => setForm((p) => conVencimientoAutomatico(p, { name: v })), 'Ej: Influenza equina')}
        {form.type === 'analisis' ? (
          <>
            {campo(form.laboratory ?? '', (v) => setForm((p) => ({ ...p, laboratory: v || undefined })), 'Laboratorio (opcional)')}
            {campo(form.protocol_number ?? '', (v) => setForm((p) => ({ ...p, protocol_number: v || undefined })), 'N.º de protocolo (opcional)')}
          </>
        ) : (
          <>
            {campo(form.brand ?? '', (v) => setForm((p) => ({ ...p, brand: v || undefined })), 'Marca (opcional)')}
            {campo(form.batch ?? '', (v) => setForm((p) => ({ ...p, batch: v || undefined })), 'Lote (opcional)')}
          </>
        )}
      </Section>

      {form.type === 'analisis' ? (
        <Section header="Resultado">
          <View style={st.segmento}>
            <SegmentoOpcional
              opciones={RESULTADOS_ANALISIS.map((r) => ({ value: r, label: ETIQUETA_RESULTADO[r] }))}
              valor={form.result ?? ''}
              onChange={(v) => setForm((p) => ({ ...p, result: v }))}
            />
          </View>
        </Section>
      ) : null}

      <Section header="Fechas">
        <DatePicker label="Cuándo" value={form.date} onChange={(v) => setForm((p) => conVencimientoAutomatico(p, { date: v }))} maxDate={new Date()} />
        <DatePicker
          label="Vuelve a vencer"
          placeholder="Opcional"
          value={form.next_due ?? ''}
          onChange={(v) => setForm((p) => ({ ...p, next_due: v || undefined }))}
        />
      </Section>

      <Section
        header="Notas"
        footer={error
          ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
          : original ? 'La corrección queda en el historial.' : undefined}
      >
        {campo(form.notes ?? '', (v) => setForm((p) => ({ ...p, notes: v || undefined })), 'Observaciones', true)}
      </Section>

    </ScrollView>
  );
}

const st = StyleSheet.create({
  segmento: { padding: 12 },
  campo: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 14 },
  multilinea: { minHeight: 110, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
});
