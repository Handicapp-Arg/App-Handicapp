import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { useTrainingHistory } from '../../hooks/use-training-metrics';
import { useTheme } from '../../lib/theme';
import { ios, ui } from '../ui';
import { capitalizar, km } from './campo-util';

/**
 * Bloque "Tu progreso" del jinete (render nativo-jinete-ficha): montas y km del
 * mes en curso. Lo muestra el Historial de la ficha arriba de la lista.
 * Cuenta las montas del caballo (el historial no distingue jinete).
 */
export function ProgresoJinete({ horseId }: { horseId: string }) {
  const { c } = useTheme();
  const { data } = useTrainingHistory(horseId);

  const { montas, kms } = useMemo(() => {
    const now = new Date();
    let n = 0; let k = 0;
    for (const it of data ?? []) {
      const d = new Date(`${it.date?.slice(0, 10)}T12:00:00`);
      if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) {
        n += 1;
        if (it.distance_km != null) k += Number(it.distance_km) || 0;
      }
    }
    return { montas: n, kms: k };
  }, [data]);

  const mes = capitalizar(format(new Date(), 'LLLL', { locale: es }));

  return (
    <View style={{ marginHorizontal: ui.inset, marginTop: 20 }}>
      <View style={st.header}>
        <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} accessibilityRole="header">Tu progreso</Text>
        <Text style={[ios.subhead, { color: c.textMuted }]}>{mes}</Text>
      </View>
      <View style={[st.card, { backgroundColor: c.surface }]}>
        <View style={st.mitad} accessibilityLabel={`${montas} ${montas === 1 ? 'monta' : 'montas'} este mes`}>
          <Text>
            <Text style={[ios.bigNumber, { color: c.text }]}>{montas}</Text>
            <Text style={[ios.headline, { color: c.textMuted }]}> {montas === 1 ? 'monta' : 'montas'}</Text>
          </Text>
          <Text style={[ios.footnote, { color: c.textMuted, marginTop: 4 }]}>Este mes</Text>
        </View>
        <View style={[st.divisor, { backgroundColor: c.border }]} />
        <View style={st.mitad} accessibilityLabel={`${km(kms)} kilómetros recorridos este mes`}>
          <Text>
            <Text style={[ios.bigNumber, { color: c.text }]}>{km(kms)}</Text>
            <Text style={[ios.headline, { color: c.textMuted }]}> km</Text>
          </Text>
          <Text style={[ios.footnote, { color: c.textMuted, marginTop: 4 }]}>Recorridos este mes</Text>
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 20 - ui.inset, marginBottom: 8 },
  card: { flexDirection: 'row', borderRadius: ui.groupRadius, paddingVertical: 16 },
  mitad: { flex: 1, paddingHorizontal: 18 },
  divisor: { width: StyleSheet.hairlineWidth, marginVertical: 2 },
});
