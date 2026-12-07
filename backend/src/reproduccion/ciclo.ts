import { diasEntre, sumarDiasISO } from '../common/fechas';

/**
 * Las cuentas del ciclo reproductivo, sin base de datos: fechas de control,
 * fecha probable de parto, estado de un servicio y de una yegua, temporada.
 *
 * Espeja `packages/shared/src/reproduccion.ts` (el build del backend no ve
 * `packages/`). Si cambia uno, cambia el otro.
 *
 * Todas las fechas son días calendario YYYY-MM-DD (hora argentina), igual que
 * la libreta: nada pasa por `Date` con la zona del servidor.
 */

/** Gestación media de la yegua y su ventana normal. */
export const DIAS_GESTACION = 340;
export const VENTANA_PARTO = { desde: 320, hasta: 360 } as const;

/** Avisos antes de la fecha probable de parto. */
export const AVISOS_PARTO_DIAS = [30, 7] as const;

/** Una yegua parida sigue "con cría al pie" este tiempo. */
export const DIAS_CON_CRIA = 90;

/**
 * Controles de preñez sugeridos, en días post-servicio. `dia` es la fecha que
 * se propone en la agenda; la ventana dice cuándo un control cuenta como hecho.
 */
export const CONTROLES_SUGERIDOS = [
  { clave: 'c15', dia: 15, desde: 14, hasta: 16, titulo: 'Primer control (14-16 días)', objetivo: 'Confirmar preñez y descartar mellizos' },
  { clave: 'c28', dia: 28, desde: 25, hasta: 30, titulo: 'Control de latido (25-30 días)', objetivo: 'Ver el latido cardíaco' },
  { clave: 'c45', dia: 45, desde: 45, hasta: 60, titulo: 'Confirmación (45-60 días)', objetivo: 'Confirmar la gestación' },
] as const;
export type ClaveControl = (typeof CONTROLES_SUGERIDOS)[number]['clave'];

/** Margen para dar por hecho un control sugerido con uno real cercano. */
const MARGEN_ANTES = 3;
const MARGEN_DESPUES = 10;

export type EstadoServicio =
  | 'servida' // sin controles todavía
  | 'en_control' // control dudoso
  | 'preñada'
  | 'vacia'
  | 'perdida' // reabsorción
  | 'parida' // nació vivo
  | 'muerto' // nació muerto
  | 'aborto';

export const ESTADOS_ABIERTOS: readonly EstadoServicio[] = ['servida', 'en_control', 'preñada'];

export type EstadoYegua =
  | 'sin_servicio'
  | 'servida'
  | 'preñada'
  | 'proxima_a_parir'
  | 'con_cria'
  | 'vacia';

interface ControlMin {
  check_date: string;
  result: string;
  created_at?: Date | string;
}

interface PartoMin {
  foaling_date: string;
  result: string;
}

export function fechaProbableParto(servicio: string): string {
  return sumarDiasISO(servicio, DIAS_GESTACION);
}

export function ventanaParto(servicio: string): { desde: string; hasta: string } {
  return {
    desde: sumarDiasISO(servicio, VENTANA_PARTO.desde),
    hasta: sumarDiasISO(servicio, VENTANA_PARTO.hasta),
  };
}

export function diasPostServicio(servicio: string, fecha: string): number {
  return diasEntre(servicio, fecha);
}

/** Los controles ordenados del más viejo al más nuevo (fecha y, a igual fecha, alta). */
function ordenados<T extends ControlMin>(controles: T[]): T[] {
  return [...controles].sort((a, b) => {
    if (a.check_date !== b.check_date) return a.check_date < b.check_date ? -1 : 1;
    return String(a.created_at ?? '') < String(b.created_at ?? '') ? -1 : 1;
  });
}

/** El estado de un servicio: manda el parto; si no hay, el último control. */
export function estadoServicio(controles: ControlMin[], parto?: PartoMin | null): EstadoServicio {
  if (parto) {
    if (parto.result === 'vivo') return 'parida';
    if (parto.result === 'muerto') return 'muerto';
    return 'aborto';
  }
  const ultimo = ordenados(controles).at(-1);
  if (!ultimo) return 'servida';
  switch (ultimo.result) {
    case 'preñada':
      return 'preñada';
    case 'vacia':
      return 'vacia';
    case 'reabsorcion':
      return 'perdida';
    default:
      return 'en_control';
  }
}

export interface ControlSugerido {
  clave: ClaveControl;
  titulo: string;
  objetivo: string;
  fecha: string;
  desde: string;
  hasta: string;
  hecho: boolean;
  /** Pasó la ventana sin control. */
  vencido: boolean;
}

/**
 * Los tres controles sugeridos de un servicio, marcando cuáles ya se hicieron
 * (hay un control real cerca de su ventana). Si el ciclo terminó (vacía,
 * perdida, parto) devuelve solo los hechos: los demás ya no hacen falta.
 */
export function controlesSugeridos(
  servicio: string,
  controles: ControlMin[],
  estado: EstadoServicio,
  hoy: string,
): ControlSugerido[] {
  const abiertos = ESTADOS_ABIERTOS.includes(estado);
  const dias = controles.map((c) => diasEntre(servicio, c.check_date));
  return CONTROLES_SUGERIDOS.map((s) => {
    const hecho = dias.some((d) => d >= s.desde - MARGEN_ANTES && d <= s.hasta + MARGEN_DESPUES);
    const hasta = sumarDiasISO(servicio, s.hasta);
    return {
      clave: s.clave,
      titulo: s.titulo,
      objetivo: s.objetivo,
      fecha: sumarDiasISO(servicio, s.dia),
      desde: sumarDiasISO(servicio, s.desde),
      hasta,
      hecho,
      vencido: !hecho && hoy > hasta,
    };
  }).filter((s) => s.hecho || abiertos);
}

/** El próximo control que falta (el primero no hecho), o null. */
export function proximoControl(sugeridos: ControlSugerido[]): ControlSugerido | null {
  return sugeridos.find((s) => !s.hecho) ?? null;
}

/**
 * Estado de la yegua a partir de su último ciclo como gestante (para una
 * transferencia embrionaria, la gestante es la receptora).
 */
export function estadoYegua(
  ultimo: { service_date: string; status: EstadoServicio | string; foaling_date?: string | null } | null,
  hoy: string,
): EstadoYegua {
  if (!ultimo) return 'sin_servicio';
  switch (ultimo.status) {
    case 'servida':
    case 'en_control':
      return 'servida';
    case 'preñada': {
      const fpp = fechaProbableParto(ultimo.service_date);
      return diasEntre(hoy, fpp) <= AVISOS_PARTO_DIAS[0] ? 'proxima_a_parir' : 'preñada';
    }
    case 'parida':
      return ultimo.foaling_date && diasEntre(ultimo.foaling_date, hoy) <= DIAS_CON_CRIA
        ? 'con_cria'
        : 'vacia';
    default:
      return 'vacia';
  }
}

export interface Temporada {
  nombre: string;
  desde: string;
  hasta: string;
  /** true si es la de siempre (no la cargó el haras). */
  por_defecto: boolean;
}

/**
 * La temporada por defecto que contiene (o, fuera de temporada, la última que
 * terminó antes de) `dia`: 1-sep a 31-ene del año siguiente.
 */
export function temporadaPorDefecto(dia: string): Temporada {
  const [y, m] = dia.split('-').map(Number);
  // Septiembre a diciembre: la que empieza este año. Enero a agosto: la que
  // empezó el año anterior (en curso en enero, la última cerrada después).
  const inicio = m >= 9 ? y : y - 1;
  return {
    nombre: `Temporada ${inicio}/${String(inicio + 1).slice(2)}`,
    desde: `${inicio}-09-01`,
    hasta: `${inicio + 1}-01-31`,
    por_defecto: true,
  };
}

/** Temporada vigente: la cargada que contiene `dia`; si no, la por defecto. */
export function temporadaVigente(
  cargadas: { name: string; start_date: string; end_date: string }[],
  dia: string,
): Temporada {
  const propia = cargadas
    .filter((t) => t.start_date <= dia && dia <= t.end_date)
    .sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
  if (propia) {
    return { nombre: propia.name, desde: propia.start_date, hasta: propia.end_date, por_defecto: false };
  }
  // Fuera de cualquier cargada: la última cargada ya terminada si es más
  // nueva que la por defecto; si no, la por defecto.
  const defecto = temporadaPorDefecto(dia);
  const ultimaCerrada = cargadas
    .filter((t) => t.end_date < dia)
    .sort((a, b) => (a.end_date < b.end_date ? 1 : -1))[0];
  if (ultimaCerrada && ultimaCerrada.start_date > defecto.desde) {
    return { nombre: ultimaCerrada.name, desde: ultimaCerrada.start_date, hasta: ultimaCerrada.end_date, por_defecto: false };
  }
  return defecto;
}

export interface ResumenTemporada {
  servicios: number;
  yeguas_servidas: number;
  /** Yeguas con al menos un control "preñada" en un servicio de la temporada. */
  preñeces: number;
  /** Yeguas con diagnóstico (preñada o vacía/perdida) en la temporada. */
  diagnosticadas: number;
  /** preñeces / diagnosticadas, en %. Null sin diagnósticos. */
  tasa_preñez: number | null;
  nacimientos: number;
}

/** Resumen de una temporada a partir de sus servicios con estado y yegua gestante. */
export function resumenTemporada(
  servicios: { mare_id: string; status: string; tuvo_preñez: boolean }[],
): ResumenTemporada {
  const yeguas = new Set(servicios.map((s) => s.mare_id));
  const preñadas = new Set(servicios.filter((s) => s.tuvo_preñez).map((s) => s.mare_id));
  const diagnosticadas = new Set(
    servicios
      .filter((s) => s.tuvo_preñez || ['vacia', 'perdida'].includes(s.status))
      .map((s) => s.mare_id),
  );
  const nacimientos = servicios.filter((s) => s.status === 'parida').length;
  return {
    servicios: servicios.length,
    yeguas_servidas: yeguas.size,
    preñeces: preñadas.size,
    diagnosticadas: diagnosticadas.size,
    tasa_preñez: diagnosticadas.size ? Math.round((preñadas.size / diagnosticadas.size) * 100) : null,
    nacimientos,
  };
}
