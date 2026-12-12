/**
 * Rutina diaria vista por la UI (peón, jinete, encargado, propietario, Hoy y
 * supervisión). Las pantallas usan SOLO lo que exporta este archivo.
 *
 * Es una capa fina sobre `hooks/use-routines.ts`, que es el único que habla
 * con el backend (rutina v2):
 * - Leer: `GET /horses/:id/routines` (una caché por caballo, con las tildes
 *   pendientes de la cola offline aplicadas encima).
 * - Tildar: `PUT /horses/:id/routines/:date/tasks/:task` con `{ done, at }`.
 *   Sin señal, la tilde queda en la cola del teléfono (`lib/cola-rutina.ts`) y
 *   se manda sola después.
 * - Autor y hora por tarea: `task_log[tarea] = { by, by_name, at }`.
 *
 * Las 9 tareas y sus categorías salen del catálogo compartido
 * (`packages/shared/src/rutina.ts`), el mismo que usa el backend.
 */
import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  useRoutine, useRoutines, useSetRoutineTask, useUpsertRoutine, traerRutinas,
  todayISO, type DailyRoutine,
} from './use-routines';
import {
  TAREAS_RUTINA, TAREA_INFO, CATEGORIAS_RUTINA,
  type CategoriaRutina, type TareaRutina,
} from '../../packages/shared/src/rutina';

export type CategoriaTarea = CategoriaRutina;
export type CampoTarea = TareaRutina;

export const CATEGORIAS = CATEGORIAS_RUTINA;

export const TAREAS: { key: CampoTarea; label: string; categoria: CategoriaTarea }[] =
  TAREAS_RUTINA.map((key) => ({ key, ...TAREA_INFO[key] }));

export type TareaDelDia = {
  key: CampoTarea;
  label: string;
  categoria: CategoriaTarea;
  hecha: boolean;
  /** Primer nombre de quien la tildó. */
  autor?: string;
  /** "7:40", hora en que se tildó. */
  hora?: string;
};

export type RutinaDelDia = {
  fecha: string;
  tareas: TareaDelDia[];
  hechas: number;
  total: number;
  /** Primera tarea sin hacer (para "Sigue: agua"). */
  siguiente?: TareaDelDia;
  observaciones: string | null;
  /** Hay tildes sin mandar (sin señal); se mandan solas. */
  pendiente: boolean;
  /** Personas que tildaron ese día (primeros nombres). */
  autores: string[];
};

export function hoyISO(): string {
  return todayISO();
}

function hora(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return undefined;
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const primerNombre = (n?: string | null) => n?.trim().split(/\s+/)[0] || undefined;

/** Formato del backend → modelo de la UI. */
export function adaptar(fecha: string, r: DailyRoutine | null | undefined): RutinaDelDia {
  const log = r?.task_log ?? {};
  const tareas: TareaDelDia[] = TAREAS.map((t) => {
    const hecha = !!r?.[t.key];
    const tilde = log[t.key];
    return {
      ...t,
      hecha,
      autor: hecha ? primerNombre(tilde?.by_name) : undefined,
      hora: hecha ? hora(tilde?.at) : undefined,
    };
  });
  const hechas = tareas.filter((t) => t.hecha).length;
  const autores = [...new Set(tareas.map((t) => t.autor).filter((x): x is string => !!x))];
  return {
    fecha,
    tareas,
    hechas,
    total: tareas.length,
    siguiente: tareas.find((t) => !t.hecha),
    observaciones: r?.observations ?? null,
    pendiente: !!r?.pendiente,
    autores,
  };
}

const delDia = (lista: DailyRoutine[] | undefined, fecha: string) =>
  lista?.find((r) => r.date?.slice(0, 10) === fecha) ?? null;

/** Rutina de un caballo en un día (por defecto hoy). */
export function useRutinaDelDia(horseId: string, fecha: string = hoyISO()) {
  const q = useRoutine(horseId, fecha);
  const data = useMemo(() => (q.isSuccess ? adaptar(fecha, q.data) : undefined), [q.isSuccess, q.data, fecha]);
  return { ...q, data };
}

/** Últimos días (sin hoy), del más nuevo al más viejo. */
export function useRutinaUltimosDias(horseId: string) {
  const q = useRoutines(horseId);
  const data = useMemo(() => {
    if (!q.data) return undefined;
    const hoy = hoyISO();
    return q.data
      .filter((r) => r.date && r.date.slice(0, 10) !== hoy)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .map((r) => {
        const d = adaptar(r.date.slice(0, 10), r);
        return { ...d, autor: d.autores.join(', ') || r.filler?.name };
      });
  }, [q.data]);
  return { ...q, data };
}

/** Rutina de hoy de VARIOS caballos (lista del peón, Hoy). Comparte la caché por caballo. */
export function useRutinasDelDia(horseIds: string[], fecha: string = hoyISO()) {
  return useQueries({
    queries: horseIds.map((id) => ({
      queryKey: ['routines', id],
      queryFn: () => traerRutinas(id),
      enabled: !!id,
      // Es UN pedido por caballo (no hay endpoint que traiga todas juntas).
      // Con los 30 s por defecto, cada vuelta a Hoy, a Supervisión o a la
      // lista del peón volvía a disparar los N pedidos. Las tildes propias
      // ya actualizan la caché al toque; tirar para refrescar las pide igual.
      staleTime: 2 * 60_000,
      select: (lista: DailyRoutine[]) => adaptar(fecha, delDia(lista, fecha)),
    })),
  });
}

/**
 * Tildar o destildar UNA tarea. Se guarda sola (optimista); sin señal queda en
 * la cola y `resultado` viene `'en_cola'`. Solo vuelve atrás si el servidor la
 * rechaza.
 */
export function useTildarTarea(horseId: string, fecha: string = hoyISO()) {
  const m = useSetRoutineTask(horseId);
  return {
    ...m,
    mutate: (
      v: { tarea: CampoTarea; hecha: boolean },
      opts?: Parameters<typeof m.mutate>[1],
    ) => m.mutate({ date: fecha, task: v.tarea, done: v.hecha }, opts),
  };
}

/** Guardar la observación del día (nota del peón). */
export function useNotaRutina(horseId: string, fecha: string = hoyISO()) {
  const m = useUpsertRoutine(horseId);
  return {
    ...m,
    mutate: (observaciones: string, opts?: Parameters<typeof m.mutate>[1]) =>
      m.mutate({ date: fecha, observations: observaciones }, opts),
  };
}
