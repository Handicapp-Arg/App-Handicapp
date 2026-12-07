import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/** Qué cosa se auditó. */
export type EntidadAuditada =
  /** Un registro de la libreta sanitaria (vacuna, AIE, desparasitación…). */
  | 'registro_sanitario'
  /** La identificación, la titularidad o la radicación de un caballo. */
  | 'caballo'
  /** Un certificado de libreta sanitaria emitido por un veterinario. */
  | 'certificado'
  /** Una exportación de la libreta (PDF, JSON o CSV). */
  | 'libreta'
  /** El RENSPA de una caballeriza (vale para sus caballos sin RENSPA propio). */
  | 'caballeriza'
  /** La aprobación o el rechazo de la matrícula de un veterinario, o su CUIT. */
  | 'veterinario'
  /** El rol de plataforma de un usuario, cambiado por el admin. */
  | 'usuario'
  /** La exportación de la auditoría completa (para entregar a SENASA). */
  | 'auditoria';

/**
 * Acciones por entidad:
 *  - registro_sanitario: alta · edicion · anulacion
 *  - caballo: alta · identificacion · propietario · tenencia · radicacion ·
 *    veterinario · equipo · baja
 *  - certificado: emision
 *  - libreta: exportacion
 *  - caballeriza: renspa
 *  - veterinario: matricula · cuit
 *  - usuario: rol
 *  - auditoria: exportacion
 */
export type AccionAuditada = string;

/** Un campo que cambió: valor anterior y nuevo. */
export type CambiosAuditoria = Record<string, { antes: unknown; despues: unknown }>;

/** Desde dónde se hizo: app del iPhone, web, API directa o un proceso del sistema. */
export type PlataformaAuditada = 'ios' | 'android' | 'web' | 'api' | 'sistema' | 'migracion';

/**
 * Registro de auditoría de todo lo sanitario y de identificación (Res. SENASA
 * 831/2026, art. 18: trazabilidad; art. 21: conservar los registros operativos
 * 10 años).
 *
 * Es de SOLO AGREGADO, en tres capas:
 *  1. La API no tiene ninguna ruta que lo modifique o lo borre, ni para admin.
 *  2. El servicio solo hace `INSERT` (nunca `save`, que puede hacer UPDATE).
 *  3. La base lo garantiza: un trigger rechaza todo UPDATE, DELETE y TRUNCATE
 *     (migración `1764800000000-RegistroAuditoria`).
 *
 * Sin claves foráneas a propósito: la auditoría sobrevive al borrado del
 * caballo, del registro o a la anonimización de la cuenta del usuario. Por eso
 * guarda una FOTO del actor al momento del cambio (nombre, rol, matrícula): si
 * después el veterinario borra su cuenta, el registro sigue diciendo quién
 * firmó y con qué matrícula.
 *
 * Encadenado (migración `1764870000000-AuditoriaEncadenada`): cada fila lleva
 * `secuencia` (orden de inserción, 1, 2, 3…), `hash_anterior` y `hash` =
 * SHA-256 de sus campos canónicos más el hash anterior. Los calcula un
 * trigger de la base en cada INSERT, bajo un lock, así la cadena no se
 * bifurca aunque inserten dos procesos a la vez, y ningún camino de código
 * puede insertar sin encadenar. Alterar, borrar o intercalar una fila rompe
 * la cadena desde ahí: lo detecta `GET /auditoria/verificar` (ver
 * `cadena.ts`, que reimplementa la fórmula sin usar la de la base).
 *
 * Los nombres de constraints e índices son fijos porque la migración crea la
 * tabla antes de `synchronize`, y los dos tienen que coincidir.
 */
@Entity('audit_events')
@Index('UQ_audit_events_secuencia', ['secuencia'], { unique: true })
@Index('IDX_audit_events_horse', ['horse_id', 'created_at'])
@Index('IDX_audit_events_entity', ['entity_type', 'entity_id', 'created_at'])
@Index('IDX_audit_events_created', ['created_at'])
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_audit_events' })
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @Column({ type: 'varchar', length: 30 })
  entity_type: EntidadAuditada;

  @Column('uuid', { nullable: true })
  entity_id: string | null;

  @Column('uuid', { nullable: true })
  horse_id: string | null;

  @Column('uuid', { nullable: true })
  organization_id: string | null;

  @Column({ type: 'varchar', length: 30 })
  action: AccionAuditada;

  // ─── Quién (foto al momento del cambio) ───

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @Column({ type: 'varchar', nullable: true })
  actor_name: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  actor_role: string | null;

  /** Matrícula del veterinario que actuó (solo si es veterinario). */
  @Column({ type: 'varchar', nullable: true })
  actor_vet_license: string | null;

  @Column({ type: 'varchar', nullable: true })
  actor_vet_province: string | null;

  /** Estado de la matrícula en ese momento: none · pending · approved · rejected. */
  @Column({ type: 'varchar', length: 20, nullable: true })
  actor_vet_status: string | null;

  /** CUIT del veterinario al momento del cambio (11 dígitos, solo veterinarios). */
  @Column({ type: 'varchar', length: 11, nullable: true })
  actor_cuit: string | null;

  // ─── Desde dónde ───

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  platform: PlataformaAuditada | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  user_agent: string | null;

  // ─── Qué ───

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  changes: CambiosAuditoria;

  /** Texto libre: motivo de una anulación, descripción de un movimiento. */
  @Column({ type: 'text', nullable: true })
  detail: string | null;

  // ─── Encadenado (lo completa el trigger: lo que mande el código se ignora) ───

  /** Orden de inserción, sin huecos. bigint: llega como texto. */
  @Column({ type: 'bigint', nullable: true })
  secuencia: string | null;

  /** `hash` de la fila anterior en la secuencia (null en la primera). */
  @Column({ type: 'varchar', length: 64, nullable: true })
  hash_anterior: string | null;

  /** SHA-256 (hex) de los campos canónicos de esta fila y `hash_anterior`. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  hash: string | null;
}
