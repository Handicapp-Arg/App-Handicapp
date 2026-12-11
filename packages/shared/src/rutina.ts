/**
 * Rutina diaria: qué tareas tiene el día de un caballo, a qué categoría
 * pertenece cada una y cómo se calcula el avance.
 *
 * El backend tiene una copia literal en `backend/src/routines/rutina-tareas.ts`
 * (su build no ve `packages/`), custodiada por un test que compara los dos
 * archivos byte a byte. Si cambia uno, cambia el otro.
 */

/**
 * Las tareas del día. Son columnas booleanas de `daily_routines`.
 *
 * "Comida noche" (`evening_feed`) se retiró en dic-2026: la columna sigue en la
 * base con lo cargado hasta entonces, pero ya no se ofrece ni cuenta para el
 * avance ni la supervisión (ver `TAREAS_RUTINA_RETIRADAS`).
 */
export const TAREAS_RUTINA = [
  'morning_feed',
  'afternoon_feed',
  'water_ok',
  'box_cleaned',
  'groomed',
  'health_check',
  'paddock',
  'trained',
] as const;

export type TareaRutina = (typeof TAREAS_RUTINA)[number];

/**
 * Tareas que existieron y ya no se usan. Las apps instaladas todavía pueden
 * mandarlas: el servidor las acepta sin guardar nada (no es un error).
 */
export const TAREAS_RUTINA_RETIRADAS = ['evening_feed'] as const;

export function esTareaRetirada(x: unknown): boolean {
  return (
    typeof x === 'string' &&
    (TAREAS_RUTINA_RETIRADAS as readonly string[]).includes(x)
  );
}

export type CategoriaRutina = 'comida' | 'cuidados' | 'trabajo';

export const CATEGORIAS_RUTINA: readonly {
  key: CategoriaRutina;
  label: string;
}[] = [
  { key: 'comida', label: 'Comida' },
  { key: 'cuidados', label: 'Cuidados' },
  { key: 'trabajo', label: 'Trabajo' },
];

/** Nombre corto de cada tarea y su categoría. */
export const TAREA_INFO: Record<
  TareaRutina,
  { label: string; categoria: CategoriaRutina }
> = {
  morning_feed: { label: 'Comida mañana', categoria: 'comida' },
  afternoon_feed: { label: 'Comida tarde', categoria: 'comida' },
  water_ok: { label: 'Agua', categoria: 'comida' },
  box_cleaned: { label: 'Box limpio', categoria: 'cuidados' },
  groomed: { label: 'Cepillado', categoria: 'cuidados' },
  health_check: { label: 'Revisión de salud', categoria: 'cuidados' },
  paddock: { label: 'Paddock', categoria: 'trabajo' },
  trained: { label: 'Entrenamiento', categoria: 'trabajo' },
};

export function esTareaRutina(x: unknown): x is TareaRutina {
  return (
    typeof x === 'string' && (TAREAS_RUTINA as readonly string[]).includes(x)
  );
}

/**
 * Qué tareas puede tildar cada rol. El jinete, solo el Entrenamiento; los
 * demás roles que cargan la rutina, todas. (Si el rol carga la rutina de ESE
 * caballo lo decide `rolTildaRutina`, en `permisos.ts`.)
 */
export function tareasQueTilda(rol: string): readonly TareaRutina[] {
  return rol === 'jinete' ? ['trained'] : TAREAS_RUTINA;
}

export function rolTildaTarea(rol: string, tarea: TareaRutina): boolean {
  return tareasQueTilda(rol).includes(tarea);
}

/** Quién tildó una tarea y cuándo (instante ISO). */
export interface TildeRutina {
  by: string;
  by_name: string | null;
  at: string;
}

/** Registro de tildes de un día: una entrada por tarea hecha. */
export type RegistroTildes = Partial<Record<TareaRutina, TildeRutina>>;

/** Avance de una categoría o del total: cuántas hechas de cuántas. */
export interface Avance {
  hechas: number;
  total: number;
  /** 0 a 100, redondeado. 0 si no hay tareas. */
  pct: number;
}

export function avance(hechas: number, total: number): Avance {
  return {
    hechas,
    total,
    pct: total > 0 ? Math.round((hechas / total) * 100) : 0,
  };
}

/** Respuesta de `GET /routines/supervision`. */
export interface SupervisionRutina {
  /** Día calendario en Argentina (YYYY-MM-DD). */
  dia: string;
  total: Avance;
  categorias: ({ key: CategoriaRutina; label: string } & Avance)[];
  caballos: {
    horse_id: string;
    horse_name: string;
    photo_url: string | null;
    avance: Avance;
    por_categoria: Record<CategoriaRutina, Avance>;
    /** Última tilde del día en ese caballo, o null si no se tildó nada. */
    ultima: string | null;
  }[];
  personas: {
    user_id: string;
    name: string | null;
    /** Rol en la plataforma (peon, jinete, encargado...). null si ya no existe. */
    role: string | null;
    /** Tildes que hizo ese día (en todos los caballos). */
    tildes: number;
    por_categoria: Record<CategoriaRutina, number>;
    caballos: number;
    ultima: string;
  }[];
}

/** Nombre del rol para mostrar ("Por persona" de la supervisión). */
export const ETIQUETA_ROL: Record<string, string> = {
  admin: 'Administrador',
  propietario: 'Propietario',
  establecimiento: 'Establecimiento',
  encargado: 'Encargado',
  veterinario: 'Veterinario',
  jinete: 'Jinete',
  peon: 'Peón',
};

export function etiquetaRol(role: string | null | undefined): string | null {
  if (!role) return null;
  return ETIQUETA_ROL[role] ?? role.charAt(0).toUpperCase() + role.slice(1);
}
