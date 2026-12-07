/**
 * Registro de auditoría del caballo (`GET /horses/:id/auditoria`), compartido
 * por la web y el móvil: el tipo de cada evento y cómo se cuenta en texto
 * ("Cambió el microchip", "RENSPA: vacío → 06.882.0.00395/00").
 *
 * Los ids (propietario, establecimiento, veterinario) no se muestran: no le
 * dicen nada a una persona. Esos cambios se cuentan con el título y la
 * descripción del evento.
 *
 * Este archivo NO importa nada: el formato de fecha lo pone cada plataforma.
 */

export interface EventoAuditoria {
  id: string;
  created_at: string;
  entity_type: 'registro_sanitario' | 'caballo' | 'certificado' | 'libreta' | 'caballeriza' | 'veterinario' | 'usuario' | string;
  entity_id: string | null;
  horse_id: string | null;
  action: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  actor_vet_license: string | null;
  platform: string | null;
  changes: Record<string, { antes: unknown; despues: unknown }>;
  detail: string | null;
  /** Solo para el admin. */
  ip?: string | null;
}

export interface PaginaAuditoria {
  total: number;
  eventos: EventoAuditoria[];
}

const TITULOS: Record<string, Record<string, string>> = {
  registro_sanitario: {
    alta: 'Cargó un registro sanitario',
    edicion: 'Corrigió un registro sanitario',
    anulacion: 'Anuló un registro sanitario',
  },
  caballo: {
    alta: 'Registró el caballo',
    identificacion: 'Cambió la identificación',
    propietario: 'Cambió el propietario',
    tenencia: 'Cambió la tenencia',
    radicacion: 'Cambió el lugar donde está',
    veterinario: 'Cambió los veterinarios',
    equipo: 'Cambió el equipo',
    baja: 'Dio de baja el caballo',
  },
  certificado: { emision: 'Emitió el certificado sanitario' },
  libreta: { exportacion: 'Exportó la libreta sanitaria' },
  caballeriza: { renspa: 'Cambió el RENSPA de la caballeriza' },
  veterinario: { matricula: 'Actualizó la matrícula' },
  usuario: { rol: 'Cambió el rol del usuario' },
};

export function tituloEvento(e: Pick<EventoAuditoria, 'entity_type' | 'action'>): string {
  return TITULOS[e.entity_type]?.[e.action] ?? `${e.entity_type} · ${e.action}`;
}

/** Eventos que sacan algo o lo anulan: se muestran en rojo. */
export function eventoDestructivo(e: Pick<EventoAuditoria, 'action'>): boolean {
  return e.action === 'anulacion' || e.action === 'baja';
}

const ETIQUETAS: Record<string, string> = {
  name: 'Nombre',
  microchip: 'Microchip',
  renspa: 'RENSPA',
  sex: 'Sexo',
  birth_date: 'Nacimiento',
  color: 'Pelaje',
  registration_number: 'Registro genealógico',
  type: 'Tipo',
  date: 'Fecha',
  next_due: 'Vencimiento',
  brand: 'Marca',
  batch: 'Lote',
  laboratory: 'Laboratorio',
  protocol_number: 'N.º de protocolo',
  result: 'Resultado',
  cuit: 'CUIT',
  notes: 'Notas',
  void_reason: 'Motivo',
  formato: 'Formato',
  matricula: 'Matrícula',
  provincia: 'Provincia',
  estado: 'Estado',
  role: 'Rol',
};

const CAMPOS_FECHA = new Set(['birth_date', 'date', 'next_due']);

const VALORES: Record<string, string> = {
  macho: 'Macho', hembra: 'Hembra', castrado: 'Castrado',
  vacuna: 'Vacuna', desparasitacion: 'Desparasitación', analisis: 'Análisis', tratamiento: 'Tratamiento', sanidad: 'Sanidad',
  pending: 'En revisión', approved: 'Aprobada', rejected: 'Rechazada', none: 'Sin cargar',
  negativo: 'Negativo', positivo: 'Positivo', pendiente: 'Pendiente',
  json: 'JSON', csv: 'CSV', pdf: 'PDF',
};

export interface LineaAuditoria {
  campo: string;
  antes: string | null;
  despues: string | null;
}

function texto(campo: string, v: unknown, fecha: (iso: string) => string): string | null {
  if (v == null || v === '') return null;
  if (typeof v === 'object') return null;
  const s = String(v);
  if (CAMPOS_FECHA.has(campo)) return fecha(s) || s;
  return VALORES[s] ?? s;
}

/**
 * Qué cambió, en texto. Solo los campos que una persona entiende; en un
 * alta, solo lo cargado (sin "antes").
 */
export function lineasEvento(e: Pick<EventoAuditoria, 'changes' | 'action'>, fecha: (iso: string) => string): LineaAuditoria[] {
  return Object.entries(e.changes ?? {})
    .filter(([campo]) => campo in ETIQUETAS)
    .map(([campo, c]) => ({
      campo: ETIQUETAS[campo],
      antes: texto(campo, c?.antes, fecha),
      despues: texto(campo, c?.despues, fecha),
    }))
    .filter((l) => l.antes !== null || l.despues !== null);
}

const ROLES: Record<string, string> = {
  veterinario: 'Veterinario', propietario: 'Propietario', establecimiento: 'Establecimiento',
  encargado: 'Encargado', jinete: 'Jinete', peon: 'Peón', admin: 'Administrador',
};

const PLATAFORMAS: Record<string, string> = {
  ios: 'iPhone', android: 'Android', web: 'Web', api: 'API', sistema: 'Sistema', migracion: 'Historial previo',
};

/** "Dra. Gómez · Veterinario · Mat. MP 1234 · iPhone" */
export function quienEvento(e: Pick<EventoAuditoria, 'actor_name' | 'actor_role' | 'actor_vet_license' | 'platform'>): string {
  return [
    e.actor_name ?? 'Sistema',
    e.actor_role ? ROLES[e.actor_role] ?? e.actor_role : null,
    e.actor_vet_license ? `Mat. ${e.actor_vet_license}` : null,
    e.platform ? PLATAFORMAS[e.platform] ?? e.platform : null,
  ].filter(Boolean).join(' · ');
}

/** Exportación de la libreta: formatos disponibles. */
export const FORMATOS_EXPORT = [
  { formato: 'json', titulo: 'JSON (estructurado)', mime: 'application/json', ext: 'json' },
  { formato: 'csv', titulo: 'CSV (planilla)', mime: 'text/csv', ext: 'csv' },
] as const;
export type FormatoExport = (typeof FORMATOS_EXPORT)[number]['formato'];
