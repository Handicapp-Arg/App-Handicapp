'use client';

import { useState } from 'react';
import { useTrainingMetrics, useUpsertTrainingMetrics } from '@/hooks/use-events';
import { Button } from '@/components/ui/button';

const INTENSITY_LABELS = ['', 'Muy liviano', 'Liviano', 'Moderado', 'Intenso', 'Máximo'];

interface Props {
  eventId: string;
  canEdit: boolean;
}

export function TrainingMetricsPanel({ eventId, canEdit }: Props) {
  const { data: metrics } = useTrainingMetrics(eventId);
  const upsert = useUpsertTrainingMetrics(eventId);
  const [editing, setEditing] = useState(false);
  const [distance, setDistance] = useState('');
  const [duration, setDuration] = useState('');
  const [intensity, setIntensity] = useState('');
  const [discipline, setDiscipline] = useState('');

  const openEdit = () => {
    setDistance(metrics?.distance_km != null ? String(metrics.distance_km) : '');
    setDuration(metrics?.duration_min != null ? String(metrics.duration_min) : '');
    setIntensity(metrics?.intensity != null ? String(metrics.intensity) : '');
    setDiscipline(metrics?.discipline ?? '');
    setEditing(true);
  };

  const save = async () => {
    await upsert.mutateAsync({
      distance_km: distance ? parseFloat(distance) : undefined,
      duration_min: duration ? parseInt(duration) : undefined,
      intensity: intensity ? parseInt(intensity) : undefined,
      discipline: discipline || undefined,
    });
    setEditing(false);
  };

  const hasData = metrics && (metrics.distance_km || metrics.duration_min || metrics.intensity || metrics.discipline);

  if (!hasData && !canEdit) return null;

  const inputCls = 'w-full rounded-[10px] bg-surface px-3 py-2 text-[15px] text-label outline-none placeholder:text-label-3 focus:ring-2 focus:ring-[var(--tint)]/30';
  const labelCls = 'mb-1 block text-[13px] text-label-2';
  const filas: { label: string; value: string }[] = [];
  if (metrics?.distance_km != null) filas.push({ label: 'Distancia', value: `${metrics.distance_km} km` });
  if (metrics?.duration_min != null) filas.push({ label: 'Duración', value: `${metrics.duration_min} min` });
  if (metrics?.intensity != null) filas.push({ label: 'Intensidad', value: `${metrics.intensity}/5 · ${INTENSITY_LABELS[metrics.intensity] ?? ''}` });
  if (metrics?.discipline) filas.push({ label: 'Disciplina', value: metrics.discipline });

  return (
    <div className="mt-2 rounded-[14px] bg-fill p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="text-[15px] font-semibold text-label">Métricas</p>
        {canEdit && !editing && (
          <button type="button" onClick={openEdit} className="text-[15px] text-tint">
            {hasData ? 'Editar' : 'Agregar'}
          </button>
        )}
      </div>

      {!editing ? (
        hasData ? (
          <dl className="flex flex-wrap gap-x-6 gap-y-2">
            {filas.map((f) => (
              <div key={f.label}>
                <dt className="text-[13px] text-label-2">{f.label}</dt>
                <dd className="text-[15px] font-semibold text-label tabular-nums">{f.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-[15px] text-label-2">Sin métricas cargadas</p>
        )
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Distancia (km)</label>
              <input type="number" step="0.1" value={distance} onChange={(e) => setDistance(e.target.value)} placeholder="0.0" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Duración (min)</label>
              <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="60" className={inputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Intensidad</label>
              <select value={intensity} onChange={(e) => setIntensity(e.target.value)} className={inputCls}>
                <option value="">—</option>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>{n} · {INTENSITY_LABELS[n]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Disciplina</label>
              <input value={discipline} onChange={(e) => setDiscipline(e.target.value)} placeholder="Salto, doma, polo…" className={inputCls} />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setEditing(false)}>Cancelar</Button>
            <Button type="button" size="sm" onClick={save} loading={upsert.isPending}>Guardar</Button>
          </div>
        </div>
      )}
    </div>
  );
}
