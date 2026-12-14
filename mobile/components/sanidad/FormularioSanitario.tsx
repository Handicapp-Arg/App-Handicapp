import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { View, TextInput, StyleSheet } from 'react-native';
import { Check } from 'lucide-react-native';

import {
  MEDICAL_TYPE_LABELS, RESULTADOS_ANALISIS, ETIQUETA_RESULTADO, type CreateMedicalRecordDto,
} from '../../hooks/use-medical';
import { conVencimientoAutomatico } from '../../../packages/shared/src/sanidad';
import { SegmentoOpcional } from '../caballo/Campos';
import { DatePicker } from '../DatePicker';
import { IconTile, Row, Section, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { MEDICAL_TYPES, tipoMedico } from './tipos';

/**
 * El formulario de un registro sanitario. Uno solo para toda la app: lo usan
 * el alta y la corrección desde la ficha (`caballos/[id]/sanidad-nuevo`) y la
 * hoja "Certificar" del veterinario (`/certificar`, que solo le agrega elegir
 * el caballo y la firma). Tipo, producto (marca y lote, o laboratorio y
 * protocolo en un análisis), resultado del análisis, fechas con vencimiento
 * automático según la enfermedad, y notas.
 */
export function FormularioSanitario({ form, setForm, pieNotas }: {
  form: CreateMedicalRecordDto;
  setForm: Dispatch<SetStateAction<CreateMedicalRecordDto>>;
  /** Pie de la sección Notas (el error al guardar o una aclaración). */
  pieNotas?: ReactNode;
}) {
  const { c } = useTheme();

  const campo = (value: string, onChange: (v: string) => void, placeholder: string, multiline = false) => (
    <TextInput
      style={[ios.body, multiline ? st.multilinea : st.campo, { color: c.text }]}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={c.textFaint}
      multiline={multiline}
      returnKeyType={multiline ? 'default' : 'next'}
      accessibilityLabel={placeholder}
    />
  );

  return (
    <>
      <Section header="Qué le hiciste" separatorIndent={58}>
        {MEDICAL_TYPES.map((t) => {
          const tile = tipoMedico(t, c);
          const activo = form.type === t;
          return (
            <Row
              key={t}
              title={MEDICAL_TYPE_LABELS[t]}
              left={<IconTile color={tile.color}><tile.Icon size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
              right={activo ? <Check size={20} color={c.text} strokeWidth={2.8} /> : undefined}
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

      <Section header="Notas" footer={pieNotas}>
        {campo(form.notes ?? '', (v) => setForm((p) => ({ ...p, notes: v || undefined })), 'Observaciones', true)}
      </Section>
    </>
  );
}

/** ¿El alta tiene algo escrito? (para preguntar antes de descartarla). */
export function registroNuevoSucio(form: CreateMedicalRecordDto, nombreInicial: string): boolean {
  return form.name !== nombreInicial || !!form.brand || !!form.batch || !!form.notes || !!form.next_due
    || !!form.laboratory || !!form.protocol_number || !!form.result;
}

const st = StyleSheet.create({
  segmento: { padding: 12 },
  campo: { minHeight: 52, paddingHorizontal: 16, paddingVertical: 14 },
  multilinea: { minHeight: 110, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 14, textAlignVertical: 'top' },
});
