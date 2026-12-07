/**
 * Módulo reproductivo del haras (docs/HARAS.md): tipos de la API y textos.
 *
 * Espeja `backend/src/reproduccion/` (ciclo.ts, reproduccion.service.ts): el
 * build del backend no ve `packages/`. Si cambia uno, cambia el otro.
 */

export type OrgType = 'caballeriza' | 'haras';

export type TipoPerfil = 'padrillo' | 'yegua' | 'receptora';
export type TipoServicio =
  | 'monta_natural'
  | 'ia_fresco'
  | 'ia_refrigerado'
  | 'ia_congelado'
  | 'transferencia_embrionaria';
export type ResultadoControl = 'preñada' | 'vacia' | 'dudosa' | 'reabsorcion';
export type ResultadoParto = 'vivo' | 'muerto' | 'aborto';
export type EstadoServicio =
  | 'servida'
  | 'en_control'
  | 'preñada'
  | 'vacia'
  | 'perdida'
  | 'parida'
  | 'muerto'
  | 'aborto';
export type EstadoYegua =
  | 'sin_servicio'
  | 'servida'
  | 'preñada'
  | 'proxima_a_parir'
  | 'con_cria'
  | 'vacia';
export type NivelReproduccion = 'gestion' | 'carga' | 'lectura';

export const DIAS_GESTACION = 340;
export const VENTANA_PARTO = { desde: 320, hasta: 360 } as const;

// ─── Textos ──────────────────────────────────────────────────────────────────

export const TIPO_PERFIL_TEXTO: Record<TipoPerfil, string> = {
  padrillo: 'Padrillo',
  yegua: 'Yegua madre',
  receptora: 'Receptora',
};

export const TIPO_SERVICIO_TEXTO: Record<TipoServicio, string> = {
  monta_natural: 'Monta natural',
  ia_fresco: 'Inseminación · semen fresco',
  ia_refrigerado: 'Inseminación · semen refrigerado',
  ia_congelado: 'Inseminación · semen congelado',
  transferencia_embrionaria: 'Transferencia embrionaria',
};

/** Versión corta para filas y chips. */
export const TIPO_SERVICIO_CORTO: Record<TipoServicio, string> = {
  monta_natural: 'Monta natural',
  ia_fresco: 'IA fresco',
  ia_refrigerado: 'IA refrigerado',
  ia_congelado: 'IA congelado',
  transferencia_embrionaria: 'Transferencia',
};

export const RESULTADO_CONTROL_TEXTO: Record<ResultadoControl, string> = {
  preñada: 'Preñada',
  vacia: 'Vacía',
  dudosa: 'Dudosa',
  reabsorcion: 'Reabsorción',
};

export const RESULTADO_PARTO_TEXTO: Record<ResultadoParto, string> = {
  vivo: 'Nació vivo',
  muerto: 'Nació muerto',
  aborto: 'Aborto',
};

export const ESTADO_SERVICIO_TEXTO: Record<EstadoServicio, string> = {
  servida: 'Servida',
  en_control: 'En control',
  preñada: 'Preñada',
  vacia: 'Vacía',
  perdida: 'Reabsorción',
  parida: 'Parida',
  muerto: 'Nació muerto',
  aborto: 'Aborto',
};

export const ESTADO_YEGUA_TEXTO: Record<EstadoYegua, string> = {
  sin_servicio: 'Sin servicio',
  servida: 'Servida',
  preñada: 'Preñada',
  proxima_a_parir: 'Próxima a parir',
  con_cria: 'Con cría al pie',
  vacia: 'Vacía',
};

/**
 * Tono de cada estado para el punto o el chip, en colores de sistema (sin
 * marrón): verde = bien, naranja = atender, rojo = pérdida, gris = neutro.
 */
export type TonoEstado = 'verde' | 'azul' | 'naranja' | 'rojo' | 'gris';
export const TONO_ESTADO_YEGUA: Record<EstadoYegua, TonoEstado> = {
  sin_servicio: 'gris',
  servida: 'azul',
  preñada: 'verde',
  proxima_a_parir: 'naranja',
  con_cria: 'verde',
  vacia: 'gris',
};
export const TONO_ESTADO_SERVICIO: Record<EstadoServicio, TonoEstado> = {
  servida: 'azul',
  en_control: 'naranja',
  preñada: 'verde',
  vacia: 'gris',
  perdida: 'rojo',
  parida: 'verde',
  muerto: 'rojo',
  aborto: 'rojo',
};

// ─── Respuestas de la API ────────────────────────────────────────────────────

export interface CaballoMini {
  id: string;
  name: string;
  image_url: string | null;
  sex: string | null;
  owner_id: string;
  owner_name: string | null;
  organization_id: string | null;
}

export interface ControlSugerido {
  clave: 'c15' | 'c28' | 'c45';
  titulo: string;
  objetivo: string;
  fecha: string;
  desde: string;
  hasta: string;
  hecho: boolean;
  vencido: boolean;
}

export interface ControlVista {
  id: string;
  check_date: string;
  dias_post_servicio: number;
  result: ResultadoControl;
  embryos: number | null;
  heartbeat: boolean | null;
  vet_name: string | null;
  notes: string | null;
  certificado: boolean;
  created_by: string;
}

export interface PartoVista {
  id: string;
  foaling_date: string;
  result: ResultadoParto;
  sex: 'macho' | 'hembra' | null;
  color: string | null;
  notes: string | null;
  certificado: boolean;
  foal: { id: string; name: string } | null;
}

/** Un servicio con todo su ciclo: controles, gestación, parto y potrillo. */
export interface Ciclo {
  id: string;
  organization_id: string | null;
  mare: CaballoMini;
  stallion: { id: string | null; name: string };
  recipient: CaballoMini | null;
  service_date: string;
  type: TipoServicio;
  vet_name: string | null;
  notes: string | null;
  status: EstadoServicio;
  certificado: boolean;
  created_by: string;
  dias_post_servicio: number;
  fecha_probable_parto: string;
  ventana_parto: { desde: string; hasta: string };
  dias_para_parto: number;
  controles: ControlVista[];
  controles_sugeridos: ControlSugerido[];
  proximo_control: ControlSugerido | null;
  parto: PartoVista | null;
  puede_modificar: boolean;
}

export interface Temporada {
  nombre: string;
  desde: string;
  hasta: string;
  por_defecto: boolean;
}

export interface PerfilReproductivo {
  id: string;
  horse: CaballoMini;
  organization_id: string | null;
  kind: TipoPerfil;
  available_for_service: boolean;
  service_price: number | null;
  service_currency: 'ARS' | 'USD' | null;
  notes: string | null;
  estado: EstadoYegua | null;
  ciclo_actual: Pick<
    Ciclo,
    'id' | 'service_date' | 'status' | 'fecha_probable_parto' | 'dias_para_parto' | 'proximo_control' | 'dias_post_servicio'
  > | null;
  servicios_temporada: number;
}

/** GET /reproduccion/plantel */
export interface Plantel {
  nivel: { gestiona: boolean; carga: boolean };
  temporada: Temporada;
  padrillos: PerfilReproductivo[];
  yeguas: PerfilReproductivo[];
  receptoras: PerfilReproductivo[];
}

/** GET /reproduccion/caballos/:id */
export interface FichaReproduccion {
  horse: CaballoMini;
  nivel: NivelReproduccion;
  perfil: Omit<PerfilReproductivo, 'horse'> | null;
  estado: EstadoYegua | null;
  temporada: Temporada;
  ciclos: Ciclo[];
  servicios_padrillo: Ciclo[];
}

export interface ResumenTemporada {
  servicios: number;
  yeguas_servidas: number;
  preñeces: number;
  diagnosticadas: number;
  tasa_preñez: number | null;
  nacimientos: number;
}

/** GET /reproduccion/resumen: el Hoy del haras. */
export interface ResumenReproduccion {
  temporada: Temporada;
  resumen: ResumenTemporada;
  servicios_hoy: Ciclo[];
  controles: { ciclo: Ciclo; control: ControlSugerido; cuando: 'vencido' | 'hoy' | 'proximo' }[];
  proximas_a_parir: Ciclo[];
  ultimos_nacimientos: Ciclo[];
}

/** GET /reproduccion/acceso: qué muestra el menú y el "+". */
export interface AccesoReproduccion {
  ve: boolean;
  carga: boolean;
  gestiona: boolean;
  organizaciones: { id: string; name: string }[];
}

// ─── Cuerpos de los POST ─────────────────────────────────────────────────────

export interface NuevoServicio {
  mare_id: string;
  stallion_id?: string | null;
  stallion_name?: string | null;
  service_date: string;
  type: TipoServicio;
  recipient_mare_id?: string | null;
  vet_id?: string | null;
  vet_name?: string | null;
  notes?: string | null;
}

export interface NuevoControl {
  check_date: string;
  result: ResultadoControl;
  embryos?: number | null;
  heartbeat?: boolean | null;
  vet_name?: string | null;
  notes?: string | null;
}

export interface NuevoParto {
  foaling_date: string;
  result: ResultadoParto;
  sex?: 'macho' | 'hembra' | null;
  color?: string | null;
  foal_name?: string | null;
  notes?: string | null;
}

export interface NuevoPerfil {
  horse_id: string;
  kind: TipoPerfil;
  available_for_service?: boolean;
  service_price?: number | null;
  service_currency?: 'ARS' | 'USD' | null;
  notes?: string | null;
}

// ─── Fechas ──────────────────────────────────────────────────────────────────

function masDias(dia: string, dias: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Fecha probable de parto: servicio + 340 días. */
export function fechaProbableParto(servicio: string): string {
  return masDias(servicio, DIAS_GESTACION);
}

/** Estados de un servicio con el ciclo todavía abierto. */
export const ESTADOS_ABIERTOS: readonly EstadoServicio[] = ['servida', 'en_control', 'preñada'];

/** GET /reproduccion/servicios */
export interface ServiciosRespuesta {
  temporada: Temporada;
  ciclos: Ciclo[];
}

/** Una temporada cargada por el haras (GET /reproduccion/organizaciones/:id/temporadas). */
export interface TemporadaCargada {
  id: string;
  organization_id: string;
  name: string;
  start_date: string;
  end_date: string;
}
