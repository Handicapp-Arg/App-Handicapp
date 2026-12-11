/**
 * "Libreta por foto": tipos y reglas compartidas por web y móvil.
 *
 * El usuario saca una foto a la libreta sanitaria en papel, a un certificado
 * de vacuna o a un análisis de AIE; el backend la lee con un proveedor de IA y
 * devuelve PROPUESTAS de registros. Nada se guarda solo: la persona revisa,
 * corrige y confirma cada uno, y recién ahí se crean con el flujo normal.
 *
 * Contrato con el backend (docs/IA-LIBRETA-FOTO.md):
 *  - `GET  /ia/estado` → `EstadoIa`. Con `disponible: false` la UI esconde la función.
 *  - `POST /horses/:id/medical/foto/leer` (multipart `file`) → `LecturaLibretaFoto`.
 *  - `POST /horses/:id/medical/foto/confirmar` (multipart `file` + `registros`
 *    como JSON de `RegistroPropuesto[]`) → `{ registros, foto_guardada }`.
 *
 * Este archivo NO importa nada.
 */

export type TipoRegistroSanitario = 'vacuna' | 'desparasitacion' | 'analisis' | 'tratamiento' | 'sanidad';

/** Lo que devuelve `GET /ia/estado`. */
export interface EstadoIa {
  disponible: boolean;
  /** Fotos por día y por usuario. */
  limite_diario?: number;
  /** Cuántas le quedan hoy a este usuario. */
  restantes_hoy?: number;
}

/** Un registro listo para el formulario (mismos campos que el alta normal). */
export interface RegistroPropuesto {
  type: TipoRegistroSanitario;
  name: string;
  date: string;
  next_due?: string;
  brand?: string;
  batch?: string;
  notes?: string;
}

export interface PropuestaRegistro {
  registro: RegistroPropuesto;
  /** 0 a 1: qué tan seguro está el lector de lo que leyó. */
  confianza: number;
  /** Cosas a revisar sí o sí (fecha que no se leyó, etc.). */
  avisos: string[];
}

/** Lo que devuelve `POST .../medical/foto/leer`. */
export interface LecturaLibretaFoto {
  propuestas: PropuestaRegistro[];
  /** Nombre del caballo que figura en el papel, si se leyó (para avisar si no coincide). */
  caballo_en_foto: string | null;
  /** Avisos generales: foto borrosa, no parece un documento sanitario… */
  avisos: string[];
  restantes_hoy: number;
}

/**
 * Quién puede usar la carga por foto. Encargado, jinete y peón no cargan el
 * historial médico; el propietario tampoco si el caballo tiene veterinario
 * asignado (`puede_cargar_medico` en la ficha del caballo).
 */
export const ROLES_LIBRETA_FOTO = ['propietario', 'establecimiento', 'veterinario', 'admin'] as const;

export function puedeUsarLibretaFoto(role: string | null | undefined): boolean {
  return !!role && (ROLES_LIBRETA_FOTO as readonly string[]).includes(role);
}

/** Lado mayor al que se reduce la foto antes de subirla (los proveedores no usan más). */
export const LADO_MAX_FOTO = 1600;
/** Peso máximo que acepta el backend, ya reducida. */
export const BYTES_MAX_FOTO = 3_500_000;

export type NivelConfianza = 'alta' | 'media' | 'baja';

export function nivelConfianza(confianza: number): NivelConfianza {
  if (confianza >= 0.85) return 'alta';
  if (confianza >= 0.6) return 'media';
  return 'baja';
}

export const TEXTO_CONFIANZA: Record<NivelConfianza, string> = {
  alta: 'Lectura clara',
  media: 'Revisá los datos',
  baja: 'Lectura dudosa',
};

/** ¿Los dos nombres parecen el mismo caballo? Ignora mayúsculas, acentos y signos. */
export function mismoCaballo(enFoto: string | null | undefined, nombre: string | null | undefined): boolean {
  if (!enFoto || !nombre) return true;
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const a = norm(enFoto);
  const b = norm(nombre);
  if (!a || !b) return true;
  return a.includes(b) || b.includes(a);
}
