/**
 * Corrección y auditoría de registros de la libreta sanitaria, compartido por
 * la web y el móvil. El backend guarda cada alta, edición y anulación con
 * quién, cuándo y qué cambió (`GET /horses/:id/medical/:rid/auditoria`); acá
 * se arma el parche de una corrección y se traduce el historial a texto
 * legible ("Fecha: 1 sep → 3 sep"), no a JSON.
 *
 * Este archivo NO importa nada: el formato de fecha lo pone cada plataforma.
 */

export type AccionAuditoriaMedica = 'alta' | 'edicion' | 'anulacion';

/** Una fila de `GET .../auditoria`. */
export interface AuditoriaMedica {
  id: string;
  record_id: string;
  action: AccionAuditoriaMedica;
  user_id: string | null;
  user_name: string | null;
  /** Rol y matrícula de quien actuó, al momento del cambio (desde dic-2026). */
  user_role?: string | null;
  user_vet_license?: string | null;
  changes:
 Record<string, { antes: unknown; despues: unknown }>;
  created_at: string;
}

/** Campos que se pueden corregir (los mismos que audita el backend). */
export const CAMPOS_CORREGIBLES = [
  'type', 'name', 'date', 'next_due', 'brand', 'batch', 'laboratory', 'protocol_number', 'result', 'notes',
] as const;
export type CampoCorregible = (typeof CAMPOS_CORREGIBLES)[number];

export const ETIQUETA_CAMPO_MEDICO: Record<string, string> = {
  type: 'Tipo',
  name: 'Nombre',
  date: 'Fecha',
  next_due: 'Próxima dosis',
  brand: 'Marca',
  batch: 'Lote',
  laboratory: 'Laboratorio',
  protocol_number: 'N.º de protocolo',
  result: 'Resultado',
  notes: 'Notas',
  void_reason: 'Motivo',
};

const ETIQUETA_TIPO: Record<string, string> = {
  vacuna: 'Vacuna',
  desparasitacion: 'Desparasitación',
  analisis: 'Análisis',
  tratamiento: 'Tratamiento',
  sanidad: 'Sanidad',
};

/** Resultado de un análisis (AIE, por ejemplo). Solo aplica al tipo `analisis`. */
export const RESULTADOS_ANALISIS = ['negativo', 'positivo', 'pendiente'] as const;
export type ResultadoAnalisis = (typeof RESULTADOS_ANALISIS)[number];

export const ETIQUETA_RESULTADO: Record<ResultadoAnalisis, string> = {
  negativo: 'Negativo',
  positivo: 'Positivo',
  pendiente: 'Pendiente',
};

/**
 * Resultado, laboratorio y protocolo son del análisis: en otro tipo no se
 * mandan (y al corregir un análisis a otro tipo, el resultado y el protocolo
 * se borran). La marca y el lote se conservan tal cual.
 */
export function soloCamposDelTipo<F extends { type: string; result?: unknown; protocol_number?: unknown }>(form: F): F {
  if (form.type === 'analisis') return form;
  return { ...form, result: undefined, protocol_number: undefined };
}

export const TITULO_ACCION_MEDICA: Record<AccionAuditoriaMedica, string> = {
  alta: 'Cargó el registro',
  edicion: 'Corrigió el registro',
  anulacion: 'Anuló el registro',
};

const CAMPOS_FECHA = new Set(['date', 'next_due']);

/** Texto o null: vacío y espacios cuentan como "sin dato". */
function normalizar(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/**
 * El parche de una corrección: solo los campos que cambiaron respecto del
 * original. Un campo vaciado va como `null` (el backend lo borra); el nombre
 * no se puede vaciar. Si no cambió nada, devuelve `{}`.
 */
export function parcheDeCorreccion(
  original: Partial<Record<CampoCorregible, string | null | undefined>>,
  form: Partial<Record<CampoCorregible, string | null | undefined>>,
): Partial<Record<CampoCorregible, string | null>> {
  const parche: Partial<Record<CampoCorregible, string | null>> = {};
  for (const campo of CAMPOS_CORREGIBLES) {
    const antes = normalizar(original[campo]);
    const despues = normalizar(form[campo]);
    if (antes === despues) continue;
    if (despues === null && (campo === 'name' || campo === 'type' || campo === 'date')) continue;
    parche[campo] = despues;
  }
  return parche;
}

/** Un cambio de un campo, ya en texto: "Fecha", "1 sep", "3 sep". */
export interface LineaCambio {
  campo: string;
  antes: string | null;
  despues: string | null;
}

function valorLegible(campo: string, v: unknown, formatoFecha: (iso: string) => string): string | null {
  const s = normalizar(v);
  if (s === null) return null;
  if (campo === 'type') return ETIQUETA_TIPO[s] ?? s;
  if (campo === 'result') return ETIQUETA_RESULTADO[s as ResultadoAnalisis] ?? s;
  if (CAMPOS_FECHA.has(campo)) return formatoFecha(s) || s;
  return s;
}

/**
 * Qué cambió en una entrada del historial, en texto. En el alta no se listan
 * los valores (son los del registro); en la anulación, solo el motivo.
 */
export function lineasDeAuditoria(
  entrada: Pick<AuditoriaMedica, 'action' | 'changes'>,
  formatoFecha: (iso: string) => string,
): LineaCambio[] {
  const cambios = entrada.changes ?? {};
  if (entrada.action === 'alta') return [];
  const campos = entrada.action === 'anulacion'
    ? ['void_reason']
    : Object.keys(cambios).filter((k) => k in ETIQUETA_CAMPO_MEDICO);
  return campos
    .filter((campo) => cambios[campo])
    .map((campo) => ({
      campo: ETIQUETA_CAMPO_MEDICO[campo] ?? campo,
      antes: entrada.action === 'anulacion' ? null : valorLegible(campo, cambios[campo].antes, formatoFecha),
      despues: valorLegible(campo, cambios[campo].despues, formatoFecha),
    }));
}

/** "9:41" en hora local. */
export function horaCorta(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
}
