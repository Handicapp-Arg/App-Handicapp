export interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: string[];
  phone?: string | null;
  whatsapp_opt_in?: boolean;
  avatar_color?: string | null;
  vet_license_number?: string | null;
  vet_province?: string | null;
  vet_license_url?: string | null;
  vet_license_status?: string;
  /** CUIT/CUIL, 11 dígitos sin guiones (veterinario, propietario o establecimiento). */
  cuit?: string | null;
  created_at: string;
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

export type PedigreeStatus = 'unverified' | 'pending' | 'partial' | 'verified' | 'disputed';
export type ValidationSource = 'studbook_ar' | 'sra' | 'pedigreequery' | 'manual_admin';
export type ValidationStatus = 'pending' | 'validated' | 'failed' | 'partial' | 'disputed';
export type PedigreeDocumentType = 'official_certificate' | 'dna_certificate' | 'transfer_document' | 'other';

export interface PedigreeValidation {
  id: string;
  pedigree_id: string;
  source: ValidationSource;
  status: ValidationStatus;
  validated_fields: Record<string, boolean>;
  discrepancies: Record<string, { expected: string; found: string }> | null;
  validated_by: string | null;
  validated_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface PedigreeDocument {
  id: string;
  pedigree_id: string;
  type: PedigreeDocumentType;
  file_url: string;
  file_name: string;
  uploaded_by: string;
  created_at: string;
}

export interface PedigreeNode {
  id?: string;
  name: string;
  in_system: boolean;
  pedigree_status?: PedigreeStatus;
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
  validations?: PedigreeValidation[];
  documents?: PedigreeDocument[];
  created_at: string;
  updated_at: string;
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
   * `GET /horses` y `GET /horses/:id`.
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
  pedigree_status: PedigreeStatus;
  sex: 'macho' | 'hembra' | 'castrado' | null;
  color: string | null;
  height_cm: number | null;
  owner?: User;
  establishment?: User;
  breed?: CatalogItem;
  activity?: CatalogItem;
  co_owners?: HorseOwnership[];
  public_token: string | null;
  /**
   * Vencimiento sanitario más urgente. Solo viene en el listado (`GET /horses`),
   * donde el backend lo resuelve para todos los caballos en una consulta.
   */
  health?: {
    /**
     * - `rojo`      → hay registro de esa vacuna y su fecha ya pasó (urgente).
     * - `amarillo`  → hay registro y está por vencer.
     * - `sin_datos` → nada vencido ni por vencer, pero hay vacunas de la libreta
     *                 que NUNCA se cargaron. Es falta de información, no alarma.
     * - `verde`     → todo al día y la libreta completa.
     */
    status: 'verde' | 'amarillo' | 'rojo' | 'sin_datos';
    /** Enfermedad del vencimiento que manda. null cuando status es 'sin_datos'. */
    name: string | null;
    /** Fecha del vencimiento que manda. null cuando status es 'sin_datos'. */
    next_due: string | null;
    /** Cuántas enfermedades de la libreta no tienen NINGÚN registro. */
    faltan: number;
  } | null;
  created_at: string;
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
  file_type: 'image' | 'pdf';
  event_id: string;
  created_at: string;
}

export interface Event {
  id: string;
  type: EventType;
  description: string;
  amount: number | null;
  currency: 'ARS' | 'USD';
  date: string;
  /**
   * Hora del evento en formato "HH:MM". Es opcional a propósito: se puede
   * anotar algo que pasó sin acordarse de la hora, y todo lo cargado antes de
   * que el formulario tuviera selector de hora quedó en null.
   */
  event_time?: string | null;
  horse_id: string;
  horse?: Horse;
  photos?: EventPhoto[];
  /**
   * Quién cargó el evento. Viene en el historial del caballo
   * (`GET /horses/:id/events`) y en el listado general (`GET /events`), que lo
   * firman junto a la hora. Puede faltar: los eventos viejos se guardaron sin
   * autor.
   */
  author?: Pick<User, 'id' | 'name'> | null;
  created_at: string;
  updated_at: string;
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

export interface FinancialSummary {
  total: number;
  average_monthly: number;
  by_type: { type: string; total: number }[];
  monthly: { month: string; total: number }[];
}

export type AuctionType = 'venta_directa' | 'remate';
export type AuctionStatus = 'draft' | 'active' | 'paused' | 'closed' | 'sold' | 'cancelled';
export type AuctionCurrency = 'ARS' | 'USD';
export type BidStatus = 'active' | 'outbid' | 'won' | 'cancelled';

export interface AuctionBid {
  id: string;
  auction_id: string;
  bidder_id: string;
  bidder?: Pick<User, 'id' | 'name' | 'email'>;
  amount: number;
  currency: AuctionCurrency;
  status: BidStatus;
  notes: string | null;
  created_at: string;
}

export interface Auction {
  id: string;
  horse_id: string;
  horse?: Horse;
  seller_id: string;
  seller?: Pick<User, 'id' | 'name' | 'email'>;
  type: AuctionType;
  title: string;
  description: string | null;
  asking_price: number | null;
  starting_bid: number | null;
  reserve_price: number | null;
  bid_increment: number | null;
  currency: AuctionCurrency;
  auction_start: string | null;
  auction_end: string | null;
  status: AuctionStatus;
  winner_id: string | null;
  winner?: Pick<User, 'id' | 'name' | 'email'> | null;
  winning_price: number | null;
  closed_at: string | null;
  has_health_cert: boolean;
  health_cert_url: string | null;
  has_ownership_docs: boolean;
  payment_terms: string | null;
  delivery_terms: string | null;
  location: string | null;
  platform_fee_pct: number;
  bids?: AuctionBid[];
  bid_count?: number;
  top_bid?: number | null;
  watching?: boolean;
  created_at: string;
  updated_at: string;
}

export type PostType = 'general' | 'horse_update' | 'announcement';

export interface FeedPost {
  id: string;
  author_id: string;
  author?: Pick<User, 'id' | 'name' | 'email' | 'role' | 'avatar_color' | 'vet_license_status'>;
  horse_id: string | null;
  horse?: { id: string; name: string; breed?: string } | null;
  content: string;
  type: PostType;
  image_urls: string[] | null;
  video_urls: string[] | null;
  likes_count: number;
  comments_count: number;
  is_pinned: boolean;
  is_hidden: boolean;
  liked_by_me?: boolean;
  created_at: string;
  updated_at: string;
}

export interface FeedComment {
  id: string;
  post_id: string;
  user_id: string;
  user?: Pick<User, 'id' | 'name' | 'email' | 'role' | 'avatar_color' | 'vet_license_status'>;
  content: string;
  created_at: string;
}
