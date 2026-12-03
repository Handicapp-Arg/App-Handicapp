/**
 * Entrenamientos de VARIOS caballos (lista y agenda del jinete, selector de la
 * hoja "Nuevo entrenamiento"). Comparte la caché de `useTrainingHistory`
 * (misma clave y mismo endpoint), así que no duplica pedidos.
 */
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import api from '../lib/api';
import { diaISO } from '../lib/fechas';
import type { TrainingHistoryItem } from './use-training-metrics';

async function traer(horseId: string): Promise<TrainingHistoryItem[]> {
  const { data } = await api.get(`/events/horse/${horseId}/training-history`);
  const list = Array.isArray(data) ? data : (data?.items ?? []);
  return list as TrainingHistoryItem[];
}

export type EntrenamientosPorCaballo = {
  /** horseId → montas (más nuevas primero, como las manda el backend). */
  porCaballo: Record<string, TrainingHistoryItem[]>;
  /** horseId → montas de un día dado. */
  delDia: (horseId: string, dia: string) => TrainingHistoryItem[];
  isLoading: boolean;
  refetch: () => void;
};

export function useCampoEntrenamientos(horseIds: string[]): EntrenamientosPorCaballo {
  const results = useQueries({
    queries: horseIds.map((id) => ({
      queryKey: ['training-history', id],
      queryFn: () => traer(id),
      enabled: !!id,
      staleTime: 30_000,
    })),
  });
  const firma = horseIds.join(',') + '|' + results.map((r) => r.dataUpdatedAt).join(',');
  const porCaballo = useMemo(() => {
    const m: Record<string, TrainingHistoryItem[]> = {};
    horseIds.forEach((id, i) => { m[id] = results[i]?.data ?? []; });
    return m;
    // `results` cambia de identidad en cada render: la firma alcanza.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);
  return {
    porCaballo,
    delDia: (horseId, dia) => (porCaballo[horseId] ?? []).filter((it) => it.date?.slice(0, 10) === dia),
    isLoading: results.some((r) => r.isLoading),
    refetch: () => results.forEach((r) => r.refetch()),
  };
}

export function hoyCampo(): string {
  return diaISO(new Date());
}
