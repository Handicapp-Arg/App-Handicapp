import { useCallback, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { ZONA_HORARIA, hoyISO } from '../../../packages/shared/src/sanidad';
import {
  TAREAS_RUTINA,
  TAREA_INFO,
  CATEGORIAS_RUTINA,
  type CategoriaRutina,
  type RegistroTildes,
  type SupervisionRutina,
  type TareaRutina,
} from '../../../packages/shared/src/rutina';

export type { SupervisionRutina, TareaRutina, CategoriaRutina } from '../../../packages/shared/src/rutina';
export { hoyISO };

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
 * Tilda o destilda UNA tarea (`PUT /horses/:id/routines/:date/tasks/:task`):
 * cada tilde se guarda sola, con su autor y hora. Optimista: la lista cambia
 * al toque y vuelve atrás si el servidor falla.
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
          ...Object.fromEntries(TAREAS_RUTINA.map((t) => [t, false])),
          created_at: new Date().toISOString(),
          [v.task]: v.done,
        } as unknown as DailyRoutine;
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
    onSettled: (_d, _e, v) => {
      qc.invalidateQueries({ queryKey: ['routines-supervision'] });
      // El chip "Entrenamiento pendiente" del listado del jinete sale de ahí.
      if (v.task === 'trained') qc.invalidateQueries({ queryKey: ['horses'] });
    },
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

/* ═══════════════════════════════════════════════════════════════
   useRoutine — TODA la lógica de datos de la rutina de un caballo.
   Las pantallas (ficha, peón, jinete, encargado) solo consumen esto:
   las 9 tareas del catálogo compartido (packages/shared/src/rutina.ts)
   con su estado, autor y hora (desde `task_log`), avance, historial y
   `tildar(key)`, que pega al PUT por tarea.
   ═══════════════════════════════════════════════════════════════ */

export const GRUPOS_RUTINA = CATEGORIAS_RUTINA;

export interface TareaDelDia {
  key: TareaRutina;
  label: string;
  grupo: CategoriaRutina;
  hecha: boolean;
  /** Quién la tildó. */
  autor: string | null;
  /** A qué hora (HH:MM, Argentina) se tildó. */
  hora: string | null;
}

const horaAR = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA_HORARIA });

/** Roles que tildan la rutina (el backend valida que esté asignado al caballo). El veterinario no. */
export const ROLES_RUTINA = ['peon', 'jinete', 'encargado', 'establecimiento', 'propietario', 'admin'];

export function useRoutine(horseId: string, { dias = 7 }: { dias?: number } = {}) {
  const query = useRoutines(horseId, dias);
  const setTask = useSetRoutineTask(horseId);
  const [guardadoA, setGuardadoA] = useState<number | null>(null);
  const hoy = hoyISO();

  const deHoy = query.data?.find((r) => r.date === hoy);

  const tareas: TareaDelDia[] = useMemo(
    () => TAREAS_RUTINA.map((key) => {
      const tilde = deHoy?.task_log?.[key];
      const hecha = !!deHoy?.[key];
      return {
        key,
        label: TAREA_INFO[key].label,
        grupo: TAREA_INFO[key].categoria,
        hecha,
        autor: hecha ? tilde?.by_name ?? null : null,
        hora: hecha && tilde?.at ? horaAR(tilde.at) : null,
      };
    }),
    [deHoy],
  );

  const historial = useMemo(
    () =>
      (query.data ?? [])
        .filter((r) => r.date !== hoy)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => {
          const tildes = Object.values(r.task_log ?? {}).filter((t): t is NonNullable<typeof t> => !!t);
          const ultima = [...tildes].sort((a, b) => b.at.localeCompare(a.at))[0];
          const personas = new Set(tildes.map((t) => t.by)).size;
          const nombre = ultima?.by_name ?? r.filler?.name ?? null;
          return {
            id: r.id,
            fecha: r.date,
            hechas: TAREAS_RUTINA.filter((t) => r[t]).map((t) => TAREA_INFO[t].label),
            autor: nombre && personas > 1 ? `${nombre} y ${personas - 1} más` : nombre,
            hora: horaAR(ultima?.at ?? r.created_at),
            observaciones: r.observations,
          };
        }),
    [query.data, hoy],
  );

  /** Tilda o destilda una tarea. Optimista: se ve al instante y se guarda sola. */
  const tildar = useCallback(
    (key: TareaRutina) => {
      setTask.mutate(
        { date: hoy, task: key, done: !deHoy?.[key] },
        { onSuccess: () => setGuardadoA(Date.now()) },
      );
    },
    [deHoy, hoy, setTask],
  );

  const hechas = tareas.filter((t) => t.hecha).length;
  const siguiente = tareas.find((t) => !t.hecha) ?? null;

  return {
    tareas,
    hechas,
    total: tareas.length,
    siguiente,
    historial,
    observaciones: deHoy?.observations ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    guardando: setTask.isPending,
    errorAlGuardar: setTask.isError,
    guardadoA,
    tildar,
  };
}
