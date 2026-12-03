/**
 * Servicio de datos de la RUTINA diaria, aislado de la UI.
 *
 * La UI (peón, jinete, encargado, propietario, supervisión) solo usa lo que
 * exporta este archivo: `TAREAS`, `useRutinaDelDia`, `useRutinasDelDia`,
 * `useTildarTarea` y el tipo `RutinaDelDia`. Nunca toca el formato del backend.
 *
 * HOY: el backend guarda UNA fila por caballo y día (`DailyRoutine`) con un
 * booleano por tarea y un solo autor (`filler`). Tildar = `POST
 * /horses/:id/routines` con `{ date, [campo]: true }` (upsert).
 *
 * TODO(rutina-v2): el backend nuevo trae tildes POR TAREA con autor y hora, y
 * un endpoint para tildar una tarea. Para enchufarlo alcanza con cambiar
 * `adaptar()` (formato → `TareaDelDia[]`) y `tildar()` (llamada). La UI no cambia:
 * ya muestra `autor` y `hora` por tarea cuando vienen.
 */
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { diaISO } from '../lib/fechas';
import type { DailyRoutine } from './use-routines';

export type CategoriaTarea = 'comida' | 'cuidados' | 'trabajo';

export const CATEGORIAS: { key: CategoriaTarea; label: string }[] = [
  { key: 'comida', label: 'Comida' },
  { key: 'cuidados', label: 'Cuidados' },
  { key: 'trabajo', label: 'Trabajo' },
];

/** Campos de tarea que existen hoy en el backend. */
export type CampoTarea =
  | 'morning_feed' | 'afternoon_feed' | 'evening_feed'
  | 'water_ok' | 'paddock' | 'box_cleaned' | 'groomed'
  | 'trained' | 'health_check';

export const TAREAS: { key: CampoTarea; label: string; categoria: CategoriaTarea }[] = [
  { key: 'morning_feed', label: 'Comida mañana', categoria: 'comida' },
  { key: 'afternoon_feed', label: 'Comida tarde', categoria: 'comida' },
  { key: 'evening_feed', label: 'Comida noche', categoria: 'comida' },
  { key: 'water_ok', label: 'Agua', categoria: 'cuidados' },
  { key: 'paddock', label: 'Paddock', categoria: 'cuidados' },
  { key: 'box_cleaned', label: 'Box limpio', categoria: 'cuidados' },
  { key: 'groomed', label: 'Cepillado', categoria: 'cuidados' },
  { key: 'trained', label: 'Entrenamiento', categoria: 'trabajo' },
  { key: 'health_check', label: 'Revisión salud', categoria: 'trabajo' },
];

export type TareaDelDia = {
  key: CampoTarea;
  label: string;
  categoria: CategoriaTarea;
  hecha: boolean;
  /** Quién la tildó (nombre). Hoy: el que cargó la rutina del día. */
  autor?: string;
  /** "7:40". Hoy el backend no la guarda por tarea: viene vacía. */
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
};

export function hoyISO(): string {
  return diaISO(new Date());
}

function hora(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return undefined;
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Formato del backend → modelo de la UI. Único punto a cambiar en rutina-v2. */
export function adaptar(fecha: string, r: DailyRoutine | null | undefined): RutinaDelDia {
  const autor = r?.filler?.name?.trim().split(/\s+/)[0];
  const tareas: TareaDelDia[] = TAREAS.map((t) => {
    const hecha = !!r?.[t.key];
    return { ...t, hecha, autor: hecha ? autor : undefined, hora: undefined };
  });
  // Con una sola tarea hecha, la hora de la fila es la de esa tarea.
  const hechas = tareas.filter((t) => t.hecha);
  if (hechas.length === 1) hechas[0].hora = hora((r as { updated_at?: string } | null)?.updated_at ?? r?.created_at);
  return {
    fecha,
    tareas,
    hechas: hechas.length,
    total: tareas.length,
    siguiente: tareas.find((t) => !t.hecha),
    observaciones: r?.observations ?? null,
  };
}

async function traerRutinas(horseId: string): Promise<DailyRoutine[]> {
  return (await api.get<DailyRoutine[]>(`/horses/${horseId}/routines?limit=7`)).data;
}

/** Rutina de un caballo en un día (por defecto hoy). */
export function useRutinaDelDia(horseId: string, fecha: string = hoyISO()) {
  return useQuery({
    queryKey: ['routines', horseId, 'dia', fecha],
    queryFn: async () => {
      const lista = await traerRutinas(horseId);
      return adaptar(fecha, lista.find((r) => r.date?.slice(0, 10) === fecha));
    },
    enabled: !!horseId,
  });
}

/** Últimos días (hasta 7) de un caballo, del más nuevo al más viejo, sin hoy. */
export function useRutinaUltimosDias(horseId: string) {
  return useQuery({
    queryKey: ['routines', horseId, 'ultimos'],
    queryFn: async () => {
      const hoy = hoyISO();
      const lista = await traerRutinas(horseId);
      return lista
        .filter((r) => r.date && r.date.slice(0, 10) !== hoy)
        .sort((a, b) => (a.date < b.date ? 1 : -1))
        .map((r) => ({ ...adaptar(r.date.slice(0, 10), r), autor: r.filler?.name }));
    },
    enabled: !!horseId,
  });
}

/** Rutina de hoy de VARIOS caballos (lista del peón, supervisión). */
export function useRutinasDelDia(horseIds: string[], fecha: string = hoyISO()) {
  return useQueries({
    queries: horseIds.map((id) => ({
      queryKey: ['routines', id, 'dia', fecha],
      queryFn: async () => {
        const lista = await traerRutinas(id);
        return adaptar(fecha, lista.find((r) => r.date?.slice(0, 10) === fecha));
      },
      enabled: !!id,
    })),
  });
}

/**
 * Tildar o destildar UNA tarea. Se guarda sola, sin botón Guardar.
 * Actualiza la UI al instante (optimista) y revierte si falla.
 */
export function useTildarTarea(horseId: string, fecha: string = hoyISO()) {
  const qc = useQueryClient();
  const key = ['routines', horseId, 'dia', fecha];
  return useMutation({
    mutationFn: async ({ tarea, hecha }: { tarea: CampoTarea; hecha: boolean }) => {
      // TODO(rutina-v2): POST /horses/:id/routines/:fecha/tareas/:tarea (o el que defina el backend).
      const { data } = await api.post(`/horses/${horseId}/routines`, { date: fecha, [tarea]: hecha });
      return data as DailyRoutine;
    },
    onMutate: async ({ tarea, hecha }) => {
      await qc.cancelQueries({ queryKey: key });
      const previa = qc.getQueryData<RutinaDelDia>(key);
      if (previa) {
        const tareas = previa.tareas.map((t) => (t.key === tarea ? { ...t, hecha } : t));
        const n = tareas.filter((t) => t.hecha).length;
        qc.setQueryData<RutinaDelDia>(key, { ...previa, tareas, hechas: n, siguiente: tareas.find((t) => !t.hecha) });
      }
      return { previa };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previa) qc.setQueryData(key, ctx.previa);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['routines', horseId] }),
  });
}

/** Guardar la observación del día (nota del peón). */
export function useNotaRutina(horseId: string, fecha: string = hoyISO()) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (observaciones: string) => {
      const { data } = await api.post(`/horses/${horseId}/routines`, { date: fecha, observations: observaciones });
      return data as DailyRoutine;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['routines', horseId] }),
  });
}
