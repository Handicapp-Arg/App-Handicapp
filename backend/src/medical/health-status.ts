/**
 * Libreta sanitaria: la ÚNICA definición de enfermedades oficiales, vigencias
 * y semáforo. La usan el móvil y la web directamente.
 *
 * El backend no puede importar `packages/` (su build compila solo `backend/`),
 * así que tiene una COPIA literal en `backend/src/medical/health-status.ts`.
 * Un test del backend (`health-status.spec.ts`) falla si las dos copias
 * difieren en una sola línea: antes había cuatro versiones a mano (backend,
 * listado, móvil, web) y ya habían divergido en la regex del tétanos y en el
 * manejo de fechas, con el listado diciendo verde y la libreta rojo para el
 * mismo caballo.
 *
 * Este archivo NO importa nada: tiene que poder copiarse tal cual.
 */

/**
 * Tipos de registro que pueden CUMPLIR una fila de la libreta.
 *
 * Nadie carga "sanidad": una antigripal se carga como `vacuna` y una
 * desparasitación como `desparasitacion`, que son los tipos del formulario.
 * Quedan afuera `analisis` y `tratamiento`, que no inmunizan contra nada.
 */
export const TIPOS_LIBRETA = ['sanidad', 'vacuna', 'desparasitacion'] as const;

/**
 * El AIE (Coggins) es un análisis, no una vacuna: un `analisis` con resultado
 * informado (negativo o positivo) también cumple su fila. Sin resultado (los
 * cargados antes de v1.1) no cuenta, como siempre.
 */
export const ENFERMEDADES_POR_ANALISIS: readonly string[] = ['aie'];

/** Tipos que hay que traer de la base para calcular la libreta. */
export const TIPOS_CONSULTA_LIBRETA = [...TIPOS_LIBRETA, 'analisis'] as const;

function cuentaPara(r: RegistroLibreta, enfermedad: EnfermedadLibreta): boolean {
  if (!enfermedad.match.test(r.name)) return false;
  if (r.type !== 'analisis') return true;
  return ENFERMEDADES_POR_ANALISIS.includes(enfermedad.key) && (r.result === 'negativo' || r.result === 'positivo');
}

export interface EnfermedadLibreta {
  key: string;
  name: string;
  /** Vigencia oficial en días. */
  validityDays: number;
  /** Cómo se reconoce en el nombre libre que escribió el usuario. */
  match: RegExp;
}

/** Enfermedades oficiales (SENASA) con su vigencia. */
export const SANITARY_DISEASES: EnfermedadLibreta[] = [
  { key: 'aie',              name: 'AIE',              validityDays: 60,  match: /aie|anemia|coggins/i },
  { key: 'encefalomielitis', name: 'Encefalomielitis', validityDays: 365, match: /encefalo/i },
  { key: 'influenza',        name: 'Influenza',        validityDays: 90,  match: /influenza|gripe/i },
  // `toxoide` a secas clasificaba un "Toxoide botulínico" como antitetánica.
  { key: 'tetanos',          name: 'Tétanos',          validityDays: 365, match: /t[eé]tano|toxoide\s*tet/i },
  { key: 'desparasitacion',  name: 'Desparasitación',  validityDays: 180, match: /desparasit|antiparasit|ivermectina|vermífug|vermifug/i },
];

/**
 * - `rojo`      → hay registro y su fecha ya pasó (urgente).
 * - `amarillo`  → hay registro y vence dentro de `DIAS_AVISO`.
 * - `verde`     → hay registro y está vigente.
 * - `sin_datos` → nunca se cargó. Es falta de información, no una alarma:
 *                 antes se pintaba rojo y "Vencido" a lo que nunca existió.
 */
export type HealthStatus = 'verde' | 'amarillo' | 'rojo' | 'sin_datos';

export const DIAS_AVISO = 15;

/**
 * El "hoy" del semáforo es el de Argentina, no el del servidor. El backend
 * corre en UTC: entre las 21 y las 24 hora argentina ya era "mañana" para él
 * y una vacuna que vencía hoy figuraba vencida.
 */
export const ZONA_HORARIA = 'America/Argentina/Buenos_Aires';

/** Fecha de hoy como `YYYY-MM-DD` en la zona horaria de la app. */
export function hoyISO(): string {
  try {
    // `en-CA` formatea como YYYY-MM-DD, que es justo lo que se necesita.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA_HORARIA, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  } catch {
    return soloDia(new Date()) ?? '';
  }
}

/**
 * Reduce cualquier fecha a `YYYY-MM-DD`, o null si no se puede leer.
 *
 * Acepta la fecha pelada, una ISO completa y un `Date`. No es cortesía: el
 * driver de Postgres convierte las columnas `date` en `Date` en las consultas
 * crudas, y eso llegaba como `2026-09-15T00:00:00.000Z`. Un `Date` se lee con
 * sus getters locales y no con `toISOString()`, que puede correr un día.
 */
export function soloDia(fecha: string | Date | null | undefined): string | null {
  if (fecha == null || fecha === '') return null;
  if (fecha instanceof Date) {
    if (Number.isNaN(fecha.getTime())) return null;
    // Antes de 1971 es un "sin fecha" guardado como época 0 (1970-01-01), no
    // un vencimiento real: pintaba "vencida desde el 31 dic 1969".
    if (fecha.getFullYear() < 1971) return null;
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const dd = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mm}-${dd}`;
  }
  const dia = String(fecha).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(dia) && dia >= '1971' ? dia : null;
}

function utcDe(diaISO: string): number {
  const [y, m, d] = diaISO.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Días enteros entre hoy y la fecha (negativo si ya pasó). null si es ilegible. */
export function diasHasta(fecha: string | Date | null | undefined, hoy: string = hoyISO()): number | null {
  const dia = soloDia(fecha);
  if (!dia) return null;
  // Todo en UTC: así ningún cambio de zona ni de horario de verano corre un día.
  return Math.round((utcDe(dia) - utcDe(hoy)) / 86_400_000);
}

/** Suma días a una fecha `YYYY-MM-DD`. */
export function sumarDias(fecha: string | Date, dias: number): string | null {
  const dia = soloDia(fecha);
  if (!dia) return null;
  return new Date(utcDe(dia) + dias * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Semáforo a partir de un vencimiento.
 *
 * Sin vencimiento → `sin_datos`. Con vencimiento ilegible → `rojo`: falla
 * hacia el lado SEGURO. Un semáforo que ante la duda dice "está sano" es peor
 * que no tener semáforo (ya pasó en producción, con caballos vencidos hace
 * meses figurando como sanos por una fecha con formato inesperado).
 */
export function healthStatusFromNextDue(
  nextDue: string | Date | null | undefined,
  hoy: string = hoyISO(),
): HealthStatus {
  if (nextDue == null || nextDue === '') return 'sin_datos';
  const dias = diasHasta(nextDue, hoy);
  if (dias == null) return 'rojo';
  if (dias < 0) return 'rojo';
  if (dias <= DIAS_AVISO) return 'amarillo';
  return 'verde';
}

/** Lo mínimo que necesita un registro médico para entrar en la libreta. */
export interface RegistroLibreta {
  type: string;
  name: string;
  date: string | Date;
  next_due?: string | Date | null;
  /**
   * Registro ANULADO (no se borra: queda tachado en el historial). Un
   * anulado no cumple ninguna enfermedad ni cuenta para vencimientos.
   */
  voided_at?: string | Date | null;
  /**
   * Resultado de un análisis. `positivo`: la enfermedad queda en rojo aunque
   * no haya vencido. `pendiente`: no certifica nada todavía, vale el anterior.
   */
  result?: string | null;
}

/**
 * Vencimiento efectivo de un registro para una enfermedad.
 *
 * Si el registro no trae `next_due` (los cargados antes de que el alta lo
 * calculara sola), se deriva de la fecha de aplicación más la vigencia. Antes
 * un registro así contaba como "falta cargar" en la lista y como "vencido"
 * en la libreta, según quién lo mirara.
 */
export function vencimientoDe(registro: RegistroLibreta, enfermedad: EnfermedadLibreta): string | null {
  return soloDia(registro.next_due) ?? sumarDias(registro.date, enfermedad.validityDays);
}

export interface FilaLibreta<R extends RegistroLibreta = RegistroLibreta> {
  key: string;
  name: string;
  validityDays: number;
  /** Último registro que cumple esta enfermedad, o null si nunca se cargó. */
  last: R | null;
  next_due: string | null;
  status: HealthStatus;
}

/**
 * La libreta completa: cada enfermedad oficial cruzada con su ÚLTIMO registro
 * por fecha (revacunar agrega un registro, no "resuelve" el anterior).
 *
 * Es la única forma válida de calcularla. Listado, libreta, PDF, reportes,
 * móvil y web tienen que pasar por acá para no contradecirse.
 */
export function resolverLibreta<R extends RegistroLibreta>(
  registros: readonly R[] | null | undefined,
  hoy: string = hoyISO(),
): FilaLibreta<R>[] {
  const tipos: readonly string[] = TIPOS_LIBRETA;
  const candidatos = (registros ?? [])
    .filter((r) => (tipos.includes(r.type) || r.type === 'analisis') && !r.voided_at && r.result !== 'pendiente')
    // Copia ordenada por fecha DESC: no se confía en el orden con que llegan.
    .sort((a, b) => (soloDia(b.date) ?? '').localeCompare(soloDia(a.date) ?? ''));

  return SANITARY_DISEASES.map((enfermedad) => {
    const last = candidatos.find((r) => cuentaPara(r, enfermedad)) ?? null;
    const next_due = last ? vencimientoDe(last, enfermedad) : null;
    // Con registro pero sin fecha legible: rojo, nunca "sin datos".
    // Un análisis positivo (AIE…) es rojo siempre: no es un vencimiento.
    const status: HealthStatus = !last
      ? 'sin_datos'
      : !next_due || last.result === 'positivo'
        ? 'rojo'
        : healthStatusFromNextDue(next_due, hoy);
    return { key: enfermedad.key, name: enfermedad.name, validityDays: enfermedad.validityDays, last, next_due, status };
  });
}

export interface ResumenSanitario {
  status: HealthStatus;
  /** Enfermedad del vencimiento que manda. null cuando status es 'sin_datos'. */
  name: string | null;
  /** Fecha del vencimiento que manda. null cuando status es 'sin_datos'. */
  next_due: string | null;
  /** Cuántas enfermedades de la libreta nunca se cargaron. Se cuenta siempre. */
  faltan: number;
}

/**
 * Una sola línea para toda la libreta: la que está PEOR.
 *
 * Orden de decisión: una vencida pesa más que una por vencer, y las dos pesan
 * más que la falta de información. Entre dos del mismo estado gana la que
 * vence antes. Con todo al día se devuelve igual la próxima a vencer, para
 * poder decir "Influenza, vence el ...".
 */
export function resumenLibreta(filas: readonly FilaLibreta[]): ResumenSanitario {
  const conFecha = (estado: HealthStatus) =>
    filas
      .filter((f): f is FilaLibreta & { next_due: string } => f.status === estado && f.next_due != null)
      .sort((a, b) => a.next_due.localeCompare(b.next_due));

  const faltan = filas.filter((f) => f.status === 'sin_datos').length;
  const [vencida] = conFecha('rojo');
  if (vencida) return { status: 'rojo', name: vencida.name, next_due: vencida.next_due, faltan };
  // Un registro con fecha ilegible también es rojo, pero sin fecha para mostrar.
  const rota = filas.find((f) => f.status === 'rojo');
  if (rota) return { status: 'rojo', name: rota.name, next_due: null, faltan };
  const [porVencer] = conFecha('amarillo');
  if (porVencer) return { status: 'amarillo', name: porVencer.name, next_due: porVencer.next_due, faltan };
  if (faltan > 0) return { status: 'sin_datos', name: null, next_due: null, faltan };
  const [proxima] = conFecha('verde');
  return { status: 'verde', name: proxima?.name ?? null, next_due: proxima?.next_due ?? null, faltan: 0 };
}

/**
 * Vencimiento que corresponde a un registro por la vigencia oficial de la
 * enfermedad. Una vacuna combinada toma la vigencia MÁS CORTA (ante la duda,
 * se avisa antes). Fuera de los tipos de la libreta, no hay vencimiento.
 * Es la misma regla que aplica el backend al guardar.
 */
export function vencimientoAutomatico(type: string, name: string, date: string): string | null {
  if (!(TIPOS_LIBRETA as readonly string[]).includes(type) || !date) return null;
  const vigencias = SANITARY_DISEASES.filter((d) => d.match.test(name ?? '')).map((d) => d.validityDays);
  return vigencias.length ? sumarDias(date, Math.min(...vigencias)) : null;
}

interface FormLibreta {
  type: string;
  name: string;
  date: string;
  next_due?: string | null;
}

/**
 * Aplica un cambio al formulario de un registro sanitario y, si cambió tipo,
 * nombre o fecha, mueve la próxima dosis con ellos, salvo que el usuario la
 * haya puesto a mano (no coincide con la automática anterior).
 */
export function conVencimientoAutomatico<F extends FormLibreta>(prev: F, cambio: Partial<F>): F {
  const next = { ...prev, ...cambio };
  const cambiaBase = (['type', 'name', 'date'] as const).some((c) => c in cambio && cambio[c] !== prev[c]);
  const eraAutomatico = !prev.next_due || prev.next_due === vencimientoAutomatico(prev.type, prev.name, prev.date);
  if ('next_due' in cambio || !cambiaBase || !eraAutomatico) return next;
  return { ...next, next_due: vencimientoAutomatico(next.type, next.name, next.date) ?? undefined };
}
