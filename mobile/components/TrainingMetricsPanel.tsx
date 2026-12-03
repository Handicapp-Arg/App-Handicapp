import { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { useTrainingMetrics, useUpsertTrainingMetrics } from '../hooks/use-training-metrics';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { useToast } from './Toast';
import { Button, Row, Section, Segmented, ios } from './ui';

const INTENSITY_LABELS = ['', 'Muy liviano', 'Liviano', 'Moderado', 'Intenso', 'Máximo'];
const INTENSIDADES = ['0', '1', '2', '3', '4', '5'] as const;

interface Props {
  eventId: string;
  canEdit: boolean;
  /** Estilo del grupo (p. ej. sin margen lateral dentro de una hoja). */
  style?: object;
}

/**
 * Métricas de un entrenamiento (distancia, duración, intensidad, disciplina)
 * como lista agrupada. Quien puede cargar eventos las edita en el lugar.
 */
export function TrainingMetricsPanel({ eventId, canEdit, style }: Props) {
  const { c } = useTheme();
  const { data: metrics } = useTrainingMetrics(eventId);
  const upsert = useUpsertTrainingMetrics();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [intensity, setIntensity] = useState(0);
  const [discipline, setDiscipline] = useState('');

  const hasData = !!metrics && (
    metrics.distance_km != null || metrics.duration_min != null ||
    metrics.intensity != null || !!metrics.discipline
  );

  const openEdit = () => {
    setDistance(metrics?.distance_km != null ? String(metrics.distance_km) : '');
    setDuration(metrics?.duration_min != null ? String(metrics.duration_min) : '');
    setIntensity(metrics?.intensity ?? 0);
    setDiscipline(metrics?.discipline ?? '');
    setEditing(true);
    haptic.light();
  };

  const save = async () => {
    try {
      await upsert.mutateAsync({
        eventId,
        distance_km: distance ? parseFloat(distance.replace(',', '.')) : undefined,
        duration_min: duration ? parseInt(duration, 10) : undefined,
        intensity: intensity > 0 ? intensity : undefined,
        discipline: discipline.trim() || undefined,
      });
      haptic.success();
      setEditing(false);
    } catch {
      haptic.error();
      toast.error('No se pudieron guardar las métricas. Probá de nuevo.');
    }
  };

  if (!hasData && !canEdit) return null;

  const accion = canEdit && !editing ? (
    <Pressable onPress={openEdit} hitSlop={10} accessibilityRole="button"
      accessibilityLabel={hasData ? 'Editar métricas' : 'Agregar métricas'}>
      <Text style={[ios.subhead, { color: c.brand, fontWeight: '600' }]}>{hasData ? 'Editar' : 'Agregar'}</Text>
    </Pressable>
  ) : undefined;

  if (editing) {
    const campo = (value: string, onChange: (v: string) => void, placeholder: string, kb: 'decimal-pad' | 'number-pad' | 'default') => (
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={c.textFaint}
        keyboardType={kb}
        style={[ios.body, { color: c.text, textAlign: 'right', minWidth: 120, padding: 0 }]}
      />
    );
    return (
      <View>
        <Section header="Métricas" style={style}>
          <Row title="Distancia (km)" right={campo(distance, setDistance, '0', 'decimal-pad')} />
          <Row title="Duración (min)" right={campo(duration, setDuration, '0', 'number-pad')} />
          <Row title="Disciplina" right={campo(discipline, setDiscipline, 'Salto, doma…', 'default')} />
        </Section>
        <Section header="Intensidad" style={style} footer={intensity > 0 ? INTENSITY_LABELS[intensity] : 'Sin intensidad'}>
          <View style={{ padding: 8 }}>
            <Segmented
              options={INTENSIDADES.map((n) => ({ value: n, label: n === '0' ? '—' : n }))}
              value={String(intensity) as (typeof INTENSIDADES)[number]}
              onChange={(v) => setIntensity(Number(v))}
            />
          </View>
        </Section>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
          <Button title="Cancelar" kind="gray" style={{ flex: 1 }} onPress={() => setEditing(false)} />
          <Button title="Guardar" style={{ flex: 1 }} loading={upsert.isPending} onPress={save} />
        </View>
      </View>
    );
  }

  const filas: { label: string; value: string }[] = [];
  if (metrics?.distance_km != null) filas.push({ label: 'Distancia', value: `${metrics.distance_km} km` });
  if (metrics?.duration_min != null) filas.push({ label: 'Duración', value: `${metrics.duration_min} min` });
  if (metrics?.intensity != null) filas.push({ label: 'Intensidad', value: `${metrics.intensity}/5 · ${INTENSITY_LABELS[metrics.intensity] ?? ''}` });
  if (metrics?.discipline) filas.push({ label: 'Disciplina', value: metrics.discipline });

  return (
    <Section header="Métricas" headerRight={accion} style={style}>
      {hasData
        ? filas.map((m) => <Row key={m.label} title={m.label} value={m.value} />)
        : <Row title="Sin métricas cargadas" titleStyle={{ color: c.textMuted }} />}
    </Section>
  );
}
