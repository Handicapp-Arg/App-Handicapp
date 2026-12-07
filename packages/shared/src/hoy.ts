/**
 * Hoy: la primera pantalla de la familia de gestión (ver docs/adr/0001).
 *
 * Responde "¿hay algo que atender con mis caballos?" en tres segundos. Es un
 * estado, no una lista: tres bloques máximo (Atención, Hoy en agenda, bloque
 * del rol). Lo arma el backend (`GET /dashboard/hoy`) para que móvil y web
 * muestren exactamente lo mismo.
 */

export type HoyRol = 'admin' | 'propietario' | 'establecimiento' | 'veterinario' | 'encargado' | 'jinete' | 'peon';

/** Una fila de Atención: algo que está mal y tiene nombre. */
export interface HoyAtencionFila {
  kind: 'vacuna' | 'factura';
  /** Id estable para keys de lista. */
  id: string;
  horse_id: string | null;
  horse_name: string | null;
  photo_url: string | null;
  /** "Malbec, Influenza vencida" / "Factura de septiembre 2026". */
  titulo: string;
  /** "venció el 12 sep" / "Zaino · $ 45.000". */
  detalle: string;
  /** Solo en `vacuna`: la fecha del vencimiento que manda. */
  next_due: string | null;
  /** Solo en `factura`. */
  bill_id: string | null;
}

export interface HoyAtencion {
  /** Hasta tres filas con nombre. El resto se cuenta en `mas`. */
  filas: HoyAtencionFila[];
  /** Cuántas filas quedaron afuera de las tres. */
  mas: number;
  /** Caballos con vacunas de la libreta que nunca se cargaron. No es alarma. */
  sin_cargar_caballos: number;
}

/** Un turno de hoy, con quién atiende y de qué caballeriza. */
export interface HoyTurno {
  id: string;
  horse_id: string;
  horse_name: string;
  photo_url: string | null;
  type: string;
  title: string;
  scheduled_at: string;
  professional: string | null;
  /** Nombre de la caballeriza del caballo, para el veterinario que atiende varias. */
  caballeriza: string | null;
  completed: boolean;
}

/** Supervisión: lo que pasó hoy en la caballeriza. Encargado y establecimiento. */
export interface HoyFeedItem {
  kind: 'rutina' | 'foto' | 'entrenamiento' | 'aviso';
  horse_id: string;
  horse_name: string;
  author_name: string | null;
  at: string;
  title: string;
  detail: string | null;
  photo_url: string | null;
  is_alert: boolean;
}

export interface HoyBloqueSupervision {
  tipo: 'supervision';
  horses_total: number;
  activity_today: number;
  alerts_count: number;
  feed: HoyFeedItem[];
}

/** Vencimientos próximos: caballos asignados al veterinario que vencen en 15 días. */
export interface HoyBloqueVencimientos {
  tipo: 'vencimientos';
  items: {
    horse_id: string;
    horse_name: string;
    photo_url: string | null;
    /** Enfermedad que vence. */
    name: string;
    next_due: string;
  }[];
}

/**
 * Campo: jinete y peón. Lo mismo que ven en la app (modo de campo): sus
 * caballos asignados, cómo va la rutina de hoy y, el jinete, qué entrenó.
 */
export interface HoyBloqueCampo {
  tipo: 'campo';
  caballos_asignados: number;
  /** Tareas de la rutina de hoy en sus caballos: hechas de cuántas. */
  rutina: { hechas: number; total: number };
  /** Entrenamientos cargados hoy en sus caballos. */
  entrenamientos_hoy: number;
  caballos: {
    horse_id: string;
    horse_name: string;
    photo_url: string | null;
    tareas_hechas: number;
    tareas_total: number;
    entrenado_hoy: boolean;
  }[];
}

export type HoyBloque = HoyBloqueSupervision | HoyBloqueVencimientos | HoyBloqueCampo | null;

export interface Hoy {
  role: HoyRol;
  /** Día calendario (YYYY-MM-DD) en Argentina al que corresponde este Hoy. */
  dia: string;
  atencion: HoyAtencion;
  agenda_hoy: HoyTurno[];
  bloque: HoyBloque;
}
