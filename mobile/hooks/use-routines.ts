import { useEffect } from 'react';
import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { diaISO } from '../lib/fechas';
import {
  descartarPendiente,
  encolarTilde,
  esErrorDeRed,
  pendientes,
  suscribirCola,
} from '../lib/cola-rutina';
import type {
  RegistroTildes,
  SupervisionRutina,
  TareaRutina,
} from '../../packages/shared/src/rutina';

export type { SupervisionRutina, TareaRutina } from '../../packages/shared/src/rutina';

export interface DailyRoutine {
  id: string;
  date: string;
  morning_feed: boolean;
  afternoon_feed: boolean;
  evening_feed: boolean;
  water_ok: boolean;
  paddock: boolean;
  trained: boolean;
  health_check: boolean;
  box_cleaned: boolean;
  groomed: boolean;
  observations: string | null;
  /** Quién tildó cada tarea y a qué hora. */
  task_log?: RegistroTildes;
  /** Quién creó la rutina del día (viene eager del backend). */
  filled_by?: string;
  filler?: { id: string; name: string };
  created_at?: string;
  /** Hay tildes de este día que todavía no llegaron al servidor (sin señal). */
  pendiente?: boolean;
}

/** Alias corto usado por el Modo Peón. */
export type Routine = DailyRoutine;

export const ROUTINE_ITEMS = [
  { key: 'morning_feed',   label: 'Comida mañana', emoji: '🌅' },
  { key: 'afternoon_feed', label: 'Comida tarde',  emoji: '☀️' },
  { key: 'evening_feed',   label: 'Comida noche',  emoji: '🌙' },
  { key: 'water_ok',       label: 'Agua',          emoji: '💧' },
  { key: 'box_cleaned',    label: 'Box limpio',    emoji: '🧹' },
  { key: 'groomed',        label: 'Cepillado',     emoji: '🧽' },
  { key: 'paddock',        label: 'Paddock',        emoji: '🌿' },
  { key: 'trained',        label: 'Entrenamiento', emoji: '🏃' },
  { key: 'health_check',   label: 'Salud',         emoji: '❤️' },
] as const;

/** Roles que tildan la rutina (el veterinario no). Espejo de ROLES_RUTINA del backend. */
export const ROLES_RUTINA = ['peon', 'jinete', 'encargado', 'establecimiento', 'propietario', 'admin'];

function rutinaVacia(date: string): DailyRoutine {
  return {
    id: `local-${date}`, date, observations: null,
    morning_feed: false, afternoon_feed: false, evening_feed: false, water_ok: false,
    paddock: false, trained: false, health_check: false, box_cleaned: false, groomed: false,
  };
}

/**
 * Pisa lo que dice el servidor con las tildes que siguen en la cola local:
 * si no, al refrescar sin señal la pantalla "destildaba" lo que el peón hizo.
 */
export function aplicarPendientes(horseId: string, lista: DailyRoutine[]): DailyRoutine[] {
  const cola = pendientes(horseId);
  if (!cola.length) return lista;
  const out = lista.map((r) => ({ ...r }));
  for (const t of cola) {
    let r = out.find((x) => x.date?.slice(0, 10) === t.date);
    if (!r) {
      r = rutinaVacia(t.date);
      out.push(r);
    }
    r[t.task] = t.done;
    r.pendiente = true;
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

async function traerRutinas(horseId: string): Promise<DailyRoutine[]> {
  const { data } = await api.get<DailyRoutine[]>(`/horses/${horseId}/routines?limit=7`);
  return aplicarPendientes(horseId, data);
}

/** Cuando la cola cambia (se mandó algo o se encoló), se repinta la rutina del caballo. */
function useRepintarConCola(horseId: string) {
  const qc = useQueryClient();
  useEffect(
    () => suscribirCola(() => {
      qc.setQueryData<DailyRoutine[]>(['routines', horseId], (old) =>
        old ? aplicarPendientes(horseId, old.map((r) => ({ ...r, pendiente: false }))) : old,
      );
    }),
    [qc, horseId],
  );
}

export function useRoutines(horseId: string) {
  useRepintarConCola(horseId);
  return useQuery<DailyRoutine[]>({
    queryKey: ['routines', horseId],
    queryFn: () => traerRutinas(horseId),
    enabled: !!horseId,
  });
}

/**
 * Rutina de UN día concreto (`YYYY-MM-DD`). Usada por el Modo Peón para saber
 * qué tareas ya se hicieron hoy. Comparte la caché del listado reciente.
 */
export function useRoutine(horseId: string, date: string) {
  useRepintarConCola(horseId);
  return useQuery<DailyRoutine[], Error, DailyRoutine | null>({
    queryKey: ['routines', horseId],
    queryFn: () => traerRutinas(horseId),
    select: (lista) => lista.find((r) => r.date?.slice(0, 10) === date) ?? null,
    enabled: !!horseId && !!date,
  });
}

export function useUpsertRoutine(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: Partial<DailyRoutine> & { date: string }) => {
      const { data } = await api.post(`/horses/${horseId}/routines`, dto);
      return data as DailyRoutine;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['routines', horseId] }),
  });
}

function escribirEnCache(qc: QueryClient, horseId: string, date: string, task: TareaRutina, done: boolean) {
  qc.setQueryData<DailyRoutine[]>(['routines', horseId], (old) => {
    const lista = old ? [...old] : [];
    const i = lista.findIndex((r) => r.date?.slice(0, 10) === date);
    if (i >= 0) lista[i] = { ...lista[i], [task]: done };
    else lista.unshift({ ...rutinaVacia(date), [task]: done });
    return lista;
  });
}

/**
 * Tilda o destilda UNA tarea. La pantalla cambia al toque (optimista). Si no
 * hay señal, la tilde queda en la cola local y se manda sola después: para el
 * que la hizo es como si se hubiera guardado (`resultado: 'en_cola'`).
 * Solo vuelve atrás si el SERVIDOR la rechaza (sin permiso, fecha inválida).
 */
export function useSetRoutineTask(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['routine-task', horseId],
    // La pantalla decide el mensaje (en cola / rechazada): sin toast global.
    meta: { silencioso: true },
    // Sin señal no hay que "pausar" la mutación: la resuelve la cola.
    networkMode: 'always',
    mutationFn: async (v: { date: string; task: TareaRutina; done: boolean }) => {
      const at = new Date().toISOString();
      // Esta tilde reemplaza a cualquier otra pendiente de la misma tarea.
      await descartarPendiente({ horseId, date: v.date, task: v.task });
      try {
        const { data } = await api.put<DailyRoutine>(
          `/horses/${horseId}/routines/${v.date}/tasks/${v.task}`,
          { done: v.done, at },
        );
        return { resultado: 'guardada' as const, routine: data };
      } catch (err) {
        if (!esErrorDeRed(err)) throw err;
        await encolarTilde({ horseId, date: v.date, task: v.task, done: v.done, at });
        return { resultado: 'en_cola' as const, routine: null };
      }
    },
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: ['routines', horseId] });
      const prev = qc.getQueryData<DailyRoutine[]>(['routines', horseId]);
      escribirEnCache(qc, horseId, v.date, v.task, v.done);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(['routines', horseId], ctx.prev);
    },
    onSuccess: (res) => {
      if (!res.routine) return;
      // Con otras tildes en vuelo, esta respuesta pisaría su estado optimista.
      if (qc.isMutating({ mutationKey: ['routine-task', horseId] }) > 1) return;
      const r = res.routine;
      qc.setQueryData<DailyRoutine[]>(['routines', horseId], (old) =>
        aplicarPendientes(horseId, [r, ...(old ?? []).filter((x) => x.date?.slice(0, 10) !== r.date)]),
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['routines-supervision'] }),
  });
}

/** Avance del día por categoría, caballo y persona (`GET /routines/supervision`). */
export function useRoutineSupervision(enabled = true) {
  return useQuery<SupervisionRutina>({
    queryKey: ['routines-supervision', 'hoy'],
    queryFn: async () => (await api.get('/routines/supervision')).data,
    enabled,
    refetchInterval: 60_000,
  });
}

/** Fecha de hoy en formato `YYYY-MM-DD` (hora local). */
export function todayISO(): string {
  return diaISO(new Date());
}
