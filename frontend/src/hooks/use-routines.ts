import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import type {
  RegistroTildes,
  SupervisionRutina,
  TareaRutina,
} from '../../../packages/shared/src/rutina';

export type { SupervisionRutina, TareaRutina } from '../../../packages/shared/src/rutina';

export interface DailyRoutine {
  id: string;
  horse_id: string;
  date: string;
  morning_feed: boolean;
  afternoon_feed: boolean;
  evening_feed: boolean;
  water_ok: boolean;
  paddock: boolean;
  trained: boolean;
  health_check: boolean;
  box_cleaned?: boolean;
  groomed?: boolean;
  observations: string | null;
  /** Quién tildó cada tarea y a qué hora. */
  task_log?: RegistroTildes;
  filler?: { id: string; name: string };
  created_at: string;
}

export function useRoutines(horseId: string, limit = 30) {
  return useQuery<DailyRoutine[]>({
    queryKey: ['routines', horseId],
    queryFn: async () => (await api.get(`/horses/${horseId}/routines?limit=${limit}`)).data,
    enabled: !!horseId,
  });
}

export function useUpsertRoutine(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: Partial<Omit<DailyRoutine, 'id' | 'horse_id' | 'filler' | 'created_at' | 'task_log'>>) => {
      const { data } = await api.post(`/horses/${horseId}/routines`, dto);
      return data as DailyRoutine;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['routines', horseId] }),
  });
}

/**
 * Tilda o destilda UNA tarea: cada tilde se guarda sola, con su autor y hora.
 * Optimista: la lista cambia al toque y vuelve atrás si el servidor falla.
 */
export function useSetRoutineTask(horseId: string) {
  const qc = useQueryClient();
  const key = ['routines', horseId];
  return useMutation({
    mutationKey: ['routine-task', horseId],
    mutationFn: async (v: { date: string; task: TareaRutina; done: boolean }) => {
      const { data } = await api.put(
        `/horses/${horseId}/routines/${v.date}/tasks/${v.task}`,
        { done: v.done, at: new Date().toISOString() },
      );
      return data as DailyRoutine;
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<DailyRoutine[]>(key);
      qc.setQueryData<DailyRoutine[]>(key, (old) => {
        const lista = old ?? [];
        const hoy = lista.find((r) => r.date === v.date);
        if (hoy) return lista.map((r) => (r.date === v.date ? { ...r, [v.task]: v.done } : r));
        const nueva = {
          id: `tmp-${v.date}`, horse_id: horseId, date: v.date, observations: null,
          morning_feed: false, afternoon_feed: false, evening_feed: false, water_ok: false,
          paddock: false, trained: false, health_check: false, box_cleaned: false, groomed: false,
          created_at: new Date().toISOString(),
          [v.task]: v.done,
        } as DailyRoutine;
        return [nueva, ...lista];
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev);
    },
    onSuccess: (data) => {
      // Con otras tildes en vuelo, esta respuesta pisaría su estado optimista:
      // la última en volver es la que escribe.
      if (qc.isMutating({ mutationKey: ['routine-task', horseId] }) > 1) return;
      qc.setQueryData<DailyRoutine[]>(key, (old) => {
        const lista = (old ?? []).filter((r) => r.date !== data.date);
        return [data, ...lista].sort((a, b) => b.date.localeCompare(a.date));
      });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['routines-supervision'] }),
  });
}

/** Avance del día por categoría, caballo y persona (`GET /routines/supervision`). */
export function useRoutineSupervision(date?: string, enabled = true) {
  return useQuery<SupervisionRutina>({
    queryKey: ['routines-supervision', date ?? 'hoy'],
    queryFn: async () =>
      (await api.get('/routines/supervision', { params: date ? { date } : undefined })).data,
    enabled,
    refetchInterval: 60_000,
  });
}
