/**
 * La rutina tal como la ve el PEÓN: solo sus siete tareas, con nombres cortos.
 * "Entrenamiento" es del jinete, así que acá no aparece ni cuenta para el
 * avance. Si el servidor manda qué tareas puede tildar en ese caballo
 * (`tareas_rutina`), se muestran solo esas.
 *
 * Es una vista sobre `hooks/use-rutina` (no cambia lo que se guarda): el resto
 * de los roles sigue viendo la rutina completa.
 */
import type { CampoTarea, RutinaDelDia, TareaDelDia } from '../../hooks/use-rutina';

export const TAREAS_PEON: readonly CampoTarea[] = [
  'morning_feed', 'afternoon_feed', 'water_ok', 'box_cleaned', 'groomed', 'health_check', 'paddock',
];

/** Nombres cortos para leer de un vistazo. Los que no están usan el del catálogo. */
const ETIQUETA: Partial<Record<CampoTarea, string>> = {
  health_check: 'Revisión',
};

export type RutinaPeon = {
  tareas: TareaDelDia[];
  hechas: number;
  total: number;
  /** Primera tarea sin hacer. */
  siguiente?: TareaDelDia;
};

export function rutinaPeon(
  r: RutinaDelDia | undefined,
  /** El caballo, por si trae `tareas_rutina` del servidor. */
  horse?: { tareas_rutina?: string[] | null } | null,
): RutinaPeon | undefined {
  if (!r) return undefined;
  const permitidas = horse?.tareas_rutina;
  // Una lista vacía (no tilda nada) no deja la pantalla en blanco: ve sus tareas y el servidor decide.
  const claves = Array.isArray(permitidas) && permitidas.length > 0
    ? TAREAS_PEON.filter((k) => permitidas.includes(k))
    : TAREAS_PEON;
  const tareas = claves
    .map((k) => r.tareas.find((t) => t.key === k))
    .filter((t): t is TareaDelDia => !!t)
    .map((t) => ({ ...t, label: ETIQUETA[t.key] ?? t.label }));
  const hechas = tareas.filter((t) => t.hecha).length;
  return { tareas, hechas, total: tareas.length, siguiente: tareas.find((t) => !t.hecha) };
}
