import { useCallback, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { ZONA_HORARIA } from '../../../packages/shared/src/sanidad';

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
  observations: string | null;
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
    mutationFn: async (dto: Partial<Omit<DailyRoutine, 'id' | 'horse_id' | 'filler' | 'created_at'>>) => {
      const { data } = await api.post(`/horses/${horseId}/routines`, dto);
      return data as DailyRoutine;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['routines', horseId] }),
  });
}

/* ═══════════════════════════════════════════════════════════════
   useRoutine — TODA la lógica de datos de la rutina de un caballo.
   Las pantallas (ficha, peón, jinete, encargado) solo consumen esto:
   lista de tareas con su estado, avance, historial y `tildar(key)`.

   TODO(rutina-por-tarea): el backend está pasando a "tildes por tarea con
   autor y hora" (decisión aprobada: cada tilde se guarda sola, con su autor
   y la hora). Cuando el endpoint nuevo exista, reemplazar SOLO este bloque:
     - lectura: traer las tildes de hoy por tarea (autor + hora reales) y
       mapearlas a `TareaRutina.autor` / `TareaRutina.hora`;
     - escritura: `tildar(key)` debe pegarle al endpoint de tilde individual
       en lugar de `POST /horses/:id/routines` con el booleano.
   Mientras tanto, con el endpoint actual (una fila por día), el autor y la
   hora son los de quien cargó la rutina del día (`filler` / `created_at`),
   así que se muestran una sola vez y no por tarea.
   ═══════════════════════════════════════════════════════════════ */

export type TareaKey =
  | 'morning_feed' | 'afternoon_feed' | 'evening_feed'
  | 'water_ok' | 'paddock'
  | 'trained' | 'health_check';

export type GrupoRutina = 'comida' | 'cuidados' | 'trabajo';

export const GRUPOS_RUTINA: { key: GrupoRutina; label: string }[] = [
  { key: 'comida', label: 'Comida' },
  { key: 'cuidados', label: 'Cuidados' },
  { key: 'trabajo', label: 'Trabajo' },
];

export const TAREAS_RUTINA: { key: TareaKey; label: string; grupo: GrupoRutina }[] = [
  { key: 'morning_feed', label: 'Comida mañana', grupo: 'comida' },
  { key: 'afternoon_feed', label: 'Comida tarde', grupo: 'comida' },
  { key: 'evening_feed', label: 'Comida noche', grupo: 'comida' },
  { key: 'water_ok', label: 'Agua', grupo: 'cuidados' },
  { key: 'paddock', label: 'Paddock', grupo: 'cuidados' },
  { key: 'trained', label: 'Entrenamiento', grupo: 'trabajo' },
  { key: 'health_check', label: 'Revisión salud', grupo: 'trabajo' },
];

export interface TareaRutina {
  key: TareaKey;
  label: string;
  grupo: GrupoRutina;
  hecha: boolean;
  /** Quién la tildó (con el endpoint por tarea). Hoy: null. */
  autor: string | null;
  /** A qué hora (HH:MM, Argentina) se tildó (con el endpoint por tarea). Hoy: null. */
  hora: string | null;
}

/** Día calendario de hoy en Argentina (YYYY-MM-DD), igual que el celular. */
export function hoyISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

const horaAR = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA_HORARIA });

/** Roles que pueden tildar la rutina (el backend valida que esté asignado al caballo). */
export const ROLES_RUTINA = ['establecimiento', 'veterinario', 'propietario', 'admin', 'encargado', 'jinete', 'peon'];

export function useRoutine(horseId: string, { dias = 7 }: { dias?: number } = {}) {
  const qc = useQueryClient();
  const query = useRoutines(horseId, dias);
  const upsert = useUpsertRoutine(horseId);
  const [guardadoA, setGuardadoA] = useState<number | null>(null);
  const hoy = hoyISO();

  const deHoy = query.data?.find((r) => r.date === hoy);

  const tareas: TareaRutina[] = useMemo(
    () => TAREAS_RUTINA.map((t) => ({ ...t, hecha: !!deHoy?.[t.key], autor: null, hora: null })),
    [deHoy],
  );

  const historial = useMemo(
    () =>
      (query.data ?? [])
        .filter((r) => r.date !== hoy)
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((r) => ({
          id: r.id,
          fecha: r.date,
          hechas: TAREAS_RUTINA.filter((t) => r[t.key]).map((t) => t.label),
          autor: r.filler?.name ?? null,
          hora: horaAR(r.created_at),
          observaciones: r.observations,
        })),
    [query.data, hoy],
  );

  /** Tilda o destilda una tarea. Optimista: se ve al instante y se guarda sola. */
  const tildar = useCallback(
    (key: TareaKey) => {
      const actual = !!deHoy?.[key];
      const prev = qc.getQueryData<DailyRoutine[]>(['routines', horseId]);
      qc.setQueryData<DailyRoutine[]>(['routines', horseId], (old = []) => {
        const existe = old.some((r) => r.date === hoy);
        if (existe) return old.map((r) => (r.date === hoy ? { ...r, [key]: !actual } : r));
        const nueva = {
          id: `tmp-${hoy}`, horse_id: horseId, date: hoy, observations: null, created_at: new Date().toISOString(),
          ...Object.fromEntries(TAREAS_RUTINA.map((t) => [t.key, false])),
          [key]: !actual,
        } as DailyRoutine;
        return [nueva, ...old];
      });
      upsert.mutate(
        { date: hoy, [key]: !actual },
        {
          onSuccess: () => setGuardadoA(Date.now()),
          onError: () => { qc.setQueryData<DailyRoutine[]>(['routines', horseId], prev); },
        },
      );
    },
    [deHoy, qc, horseId, hoy, upsert],
  );

  const hechas = tareas.filter((t) => t.hecha).length;
  const siguiente = tareas.find((t) => !t.hecha) ?? null;

  return {
    tareas,
    hechas,
    total: tareas.length,
    siguiente,
    historial,
    /** Quién cargó la rutina de hoy y cuándo (endpoint actual, una fila por día). */
    cargadaPor: deHoy?.filler ? { nombre: deHoy.filler.name, hora: horaAR(deHoy.created_at) } : null,
    observaciones: deHoy?.observations ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    guardando: upsert.isPending,
    errorAlGuardar: upsert.isError,
    guardadoA,
    tildar,
  };
}
