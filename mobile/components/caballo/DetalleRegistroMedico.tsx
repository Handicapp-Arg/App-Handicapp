import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Linking } from 'react-native';

import {
  useAuditoriaMedica, lineasDeAuditoria, horaCorta, TITULO_ACCION_MEDICA,
  MEDICAL_TYPE_LABELS, ETIQUETA_RESULTADO, type MedicalRecord,
} from '../../hooks/use-medical';
import { useTheme } from '../../lib/theme';
import { FormSheet } from '../FormSheet';
import { Row, Section, ios } from '../ui';
import { fechaCorta } from './fechasFicha';

/**
 * Hoja de detalle de un registro sanitario: sus datos, el historial de cambios
 * (alta, correcciones con valor anterior → nuevo, anulación con motivo) y,
 * para quien puede, Corregir y Anular.
 */
export function DetalleRegistroMedico({
  rec: abierto, horseId, puedeModificar, onClose, onCorregir, onAnular,
}: {
  rec: MedicalRecord | null;
  horseId: string;
  puedeModificar: boolean;
  onClose: () => void;
  onCorregir: (rec: MedicalRecord) => void;
  onAnular: (rec: MedicalRecord) => void;
}) {
  const { c } = useTheme();
  // Se conserva el último registro mientras la hoja se cierra (animación de salida).
  const [ultimo, setUltimo] = useState(abierto);
  useEffect(() => { if (abierto) setUltimo(abierto); }, [abierto]);
  const rec = abierto ?? ultimo;
  const { data: historial, isLoading } = useAuditoriaMedica(horseId, rec?.id);
  const anulado = !!rec?.voided_at;

  const datos: [string, string | null | undefined][] = rec ? [
    ['Tipo', MEDICAL_TYPE_LABELS[rec.type] ?? rec.type],
    ['Fecha', fechaCorta(rec.date)],
    [rec.type === 'analisis' ? 'Vence' : 'Próxima dosis', rec.next_due && !anulado ? fechaCorta(rec.next_due) : null],
    ['Laboratorio', rec.laboratory],
    ['N.º de protocolo', rec.protocol_number],
    ['Marca', rec.brand],
    ['Lote', rec.batch],
    ['Cargó', rec.recorder?.name],
    ['Origen', rec.source === 'foto' ? 'Leído de una foto' : null],
  ] : [];
  const tachado = anulado ? { textDecorationLine: 'line-through' as const } : null;
  const resultado = rec?.type === 'analisis' ? rec.result ?? null : null;
  // Positivo en rojo, negativo en verde, pendiente en naranja (colores del sistema).
  const colorResultado = resultado === 'positivo' ? c.danger : resultado === 'negativo' ? c.success : c.warning;

  return (
    <FormSheet visible={!!abierto} onClose={onClose} title={rec?.name ?? ''}>
      {rec ? (
        <>
          {anulado ? (
            <Section style={st.grupo}>
              <View style={st.bloque}>
                <Text style={[ios.body, { color: c.danger }]}>
                  Anulado{rec.voider?.name ? ` por ${rec.voider.name}` : ''} el {fechaCorta(rec.voided_at)}
                </Text>
                {rec.void_reason ? (
                  <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{rec.void_reason}</Text>
                ) : null}
              </View>
            </Section>
          ) : null}

          <Section style={st.grupo}>
            {resultado ? (
              <Row title="Resultado" value={ETIQUETA_RESULTADO[resultado]} valueStyle={[{ color: colorResultado, fontWeight: '600' }, tachado]} />
            ) : null}
            {datos.filter(([, v]) => !!v).map(([label, v]) => (
              <Row key={label} title={label} value={v ?? undefined} valueStyle={tachado} />
            ))}
            {rec.document?.url ? (
              <Row title="Ver foto del documento" tinted chevron onPress={() => { Linking.openURL(rec.document!.url).catch(() => undefined); }} />
            ) : null}
            {rec.notes ? (
              <View style={st.bloque}>
                <Text style={[ios.body, { color: c.text }]}>Notas</Text>
                <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{rec.notes}</Text>
              </View>
            ) : null}
          </Section>

          {puedeModificar ? (
            <Section style={st.grupo} footer="No se borra nada: las correcciones y la anulación quedan en el historial.">
              <Row title="Corregir" tinted onPress={() => onCorregir(rec)} />
              <Row title="Anular registro" destructive onPress={() => onAnular(rec)} />
            </Section>
          ) : null}

          <Section header="Historial de cambios" style={st.grupo}>
            {isLoading ? (
              <View style={st.bloque}><ActivityIndicator color={c.brand} /></View>
            ) : !historial?.length ? (
              <Row title="Sin cambios registrados" titleStyle={{ color: c.textMuted }} />
            ) : historial.map((h) => {
              const lineas = lineasDeAuditoria(h, fechaCorta);
              return (
                <View key={h.id} style={st.bloque} accessible>
                  <View style={st.cabecera}>
                    <Text style={[ios.body, { color: h.action === 'anulacion' ? c.danger : c.text, flexShrink: 1 }]}>
                      {TITULO_ACCION_MEDICA[h.action]}
                    </Text>
                    <Text style={[ios.subhead, { color: c.textMuted }]}>
                      {fechaCorta(h.created_at)} · {horaCorta(h.created_at)}
                    </Text>
                  </View>
                  <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }]}>{h.user_name ?? 'Usuario eliminado'}{h.user_vet_license ? ` · Mat. ${h.user_vet_license}` : ''}</Text>
                  {lineas.map((l) => (
                    <Text key={l.campo} style={[ios.subhead, { color: c.text, marginTop: 4 }]}>
                      <Text style={{ color: c.textMuted }}>{l.campo}: </Text>
                      {h.action === 'anulacion' ? l.despues : (
                        <>
                          <Text style={{ color: c.textMuted, textDecorationLine: 'line-through' }}>{l.antes ?? 'vacío'}</Text>
                          {` → ${l.despues ?? 'vacío'}`}
                        </>
                      )}
                    </Text>
                  ))}
                </View>
              );
            })}
          </Section>
        </>
      ) : null}
    </FormSheet>
  );
}

const st = StyleSheet.create({
  grupo: { marginHorizontal: 0 },
  bloque: { paddingHorizontal: 16, paddingVertical: 11 },
  cabecera: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
});
