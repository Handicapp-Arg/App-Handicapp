import type { ResumenSanitario } from '../../../packages/shared/src/sanidad';

export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  created_at: string;
  plan?: string;
  phone?: string | null;
  avatar_url?: string | null;
  avatar_color?: string | null;
  cover_url?: string | null;
  vet_license_number?: string | null;
  vet_province?: string | null;
  vet_license_url?: string | null;
  vet_license_status?: string;
  /** CUIT/CUIL, 11 dígitos sin guiones (veterinario, propietario o establecimiento). */
  cuit?: string | null;
}

export interface CatalogItem {
  id: string;
  type: string;
  name: string;
  created_at: string;
}

export interface HorseOwnership {
  id: string;
  user_id: string;
  percentage: number | null;
  user?: Pick<User, 'id' | 'name' | 'email'>;
}

export interface Horse {
  id: string;
  name: string;
  birth_date: string | null;
  image_url: string | null;
  owner_id: string;
  establishment_id: string | null;
  microchip: string | null;
  /** RENSPA propio del lugar donde está (formato SENASA). */
  renspa?: string | null;
  organization_id?: string | null;
  /** RENSPA de su caballeriza (solo en la ficha): vale si no tiene uno propio. */
  organizacion_renspa?: string | null;
  /** Solo en el listado del jinete: el Entrenamiento de hoy no está tildado. */
  entrenamiento_pendiente?: boolean;
  /** Número o código interno del haras/stud ("214", "A-12"). */
  internal_number?: string | null;
  /** Campo donde está. */
  field_name?: string | null;
  /** Lote donde está. */
  lot_name?: string | null;
  /*
   * Lo que ESTE usuario puede hacer con el caballo. Lo resuelve el backend en
   * `GET /horses` y `GET /horses/:id` (espejo de packages/shared/src/types.ts).
   */
  /** Tiene al menos un veterinario asignado. */
  tiene_veterinario?: boolean;
  /** Puede cargar registros médicos (libreta, carga por foto, eventos de salud). */
  puede_cargar_medico?: boolean;
  /** Ve gastos y finanzas del caballo. */
  puede_ver_finanzas?: boolean;
  /** Puede tildar la rutina diaria de este caballo. */
  puede_tildar_rutina?: boolean;
  /** Tareas de la rutina que puede tildar ([] si ninguna). */
  tareas_rutina?: string[];
  /** Solo en la ficha y solo para establecimiento/admin: contacto del dueño. */
  owner_contact?: { id: string; name: string | null; phone: string | null; email: string | null } | null;
  /** Solo en la ficha y solo para establecimiento/admin: saldo resumido del dueño. */
  owner_balance?: {
    al_dia: boolean;
    saldos: { currency: 'ARS' | 'USD'; facturado: number; pagado: number; observado: number; debe: number }[];
  } | null;
  breed_id: string | null;
  activity_id: string | null;
  registration_number: string | null;
  registration_source: 'studbook_ar' | 'sra' | 'accc' | 'aqha' | 'other' | null;
  sex: 'macho' | 'hembra' | 'castrado' | null;
  color: string | null;
  height_cm: number | null;
  owner?: User;
  establishment?: User;
  breed?: CatalogItem;
  activity?: CatalogItem;
  events?: Event[];
  co_owners?: HorseOwnership[];
  public_token: string | null;
  /** Semáforo sanitario que calcula el backend en el listado. Ausente en otras respuestas. */
  health?: ResumenSanitario;
  created_at: string;
}

export type DocumentType = 'official_certificate' | 'dna_certificate' | 'transfer_document' | 'other';

export interface PedigreeDocument {
  id: string;
  pedigree_id: string;
  type: DocumentType;
  file_url: string;
  file_name: string;
  uploaded_by: string;
  created_at: string;
}

export interface PedigreeNode {
  id?: string;
  name: string;
  in_system: boolean;
  registration_number?: string | null;
  sire?: PedigreeNode | null;
  dam?: PedigreeNode | null;
}

export interface Pedigree {
  id: string;
  horse_id: string;
  sire_id: string | null;
  dam_id: string | null;
  sire_name: string | null;
  dam_name: string | null;
  sire_registration_number: string | null;
  dam_registration_number: string | null;
  paternal_grandsire_name: string | null;
  paternal_granddam_name: string | null;
  maternal_grandsire_name: string | null;
  maternal_granddam_name: string | null;
  sire?: Horse | null;
  dam?: Horse | null;
  documents?: PedigreeDocument[];
  created_at: string;
  updated_at: string;
}

export enum EventType {
  SALUD = 'salud',
  ENTRENAMIENTO = 'entrenamiento',
  TAREA = 'tarea',
  GASTO = 'gasto',
  NOTA = 'nota',
}

export interface EventPhoto {
  id: string;
  url: string;
  public_id: string;
  file_type: 'image' | 'pdf' | 'video';
  caption: string | null;
  event_id: string;
  created_at: string;
}

export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'biweekly' | 'monthly';

export interface Event {
  id: string;
  type: EventType;
  description: string;
  amount: number | null;
  currency: 'ARS' | 'USD';
  date: string;
  event_time: string | null;
  author_id: string | null;
  is_public: boolean;
  recurrence_type: RecurrenceType;
  recurrence_end: string | null;
  recurrence_parent_id: string | null;
  horse_id: string;
  horse?: Horse;
  photos?: EventPhoto[];
  created_at: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  recipient_id: string;
  event_id: string | null;
  actor_id: string | null;
  created_at: string;
}
