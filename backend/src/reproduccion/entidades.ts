import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { User } from '../auth/user.entity';
import { Organization } from '../organizations/organization.entity';

/**
 * Módulo reproductivo del haras (docs/HARAS.md).
 *
 * Todas las columnas "de lista cerrada" son varchar con validación en el DTO,
 * no enums de Postgres: la migración `HarasReproduccion` crea las tablas con
 * el tipo exacto que declara cada entidad y un enum obligaría a copiar el
 * nombre que TypeORM le inventa al tipo.
 */

export const TIPOS_PERFIL = ['padrillo', 'yegua', 'receptora'] as const;
export type TipoPerfil = (typeof TIPOS_PERFIL)[number];

export const TIPOS_SERVICIO = [
  'monta_natural',
  'ia_fresco',
  'ia_refrigerado',
  'ia_congelado',
  'transferencia_embrionaria',
] as const;
export type TipoServicio = (typeof TIPOS_SERVICIO)[number];

export const RESULTADOS_CONTROL = ['preñada', 'vacia', 'dudosa', 'reabsorcion'] as const;
export type ResultadoControl = (typeof RESULTADOS_CONTROL)[number];

export const RESULTADOS_PARTO = ['vivo', 'muerto', 'aborto'] as const;
export type ResultadoParto = (typeof RESULTADOS_PARTO)[number];

/**
 * Plantel reproductivo: un caballo marcado como padrillo, yegua madre o
 * receptora. Una fila por caballo. Vive aparte de `horses` a propósito: el
 * dato es del haras, no de la identidad del caballo.
 */
@Entity('reproductive_profiles')
@Index('UQ_reproductive_profiles_horse', ['horse_id'], { unique: true })
export class ReproductiveProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  horse_id: string;

  @ManyToOne(() => Horse, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'horse_id' })
  horse: Horse;

  /** Haras que lo marcó. Null si lo marcó un veterinario fuera de un haras. */
  @Column('uuid', { nullable: true })
  organization_id: string | null;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization | null;

  @Column({ type: 'varchar', length: 20 })
  kind: TipoPerfil;

  /** Padrillo: si está ofreciendo servicios esta temporada. */
  @Column({ type: 'boolean', default: true })
  available_for_service: boolean;

  /** Padrillo: precio del servicio, informativo (no se cobra por la app). */
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  service_price: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  service_currency: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

/**
 * Temporada reproductiva de un haras. Si no hay ninguna cargada vale la de
 * siempre (1 de septiembre al 31 de enero), ver `ciclo.ts`.
 */
@Entity('breeding_seasons')
@Index('IDX_breeding_seasons_org', ['organization_id', 'start_date'])
export class BreedingSeason {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  @Column({ type: 'date' })
  start_date: string;

  @Column({ type: 'date' })
  end_date: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}

/** Servicio (cubrición): una yegua, un padrillo (propio o de afuera), una fecha. */
@Entity('reproductive_services')
@Index('IDX_reproductive_services_mare', ['mare_id', 'service_date'])
@Index('IDX_reproductive_services_org', ['organization_id', 'service_date'])
export class ReproductiveService {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Haras donde se hizo (el de la yegua al momento del servicio). */
  @Column('uuid', { nullable: true })
  organization_id: string | null;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization | null;

  /** La yegua servida: la madre genética del potrillo. */
  @Column('uuid')
  mare_id: string;

  @ManyToOne(() => Horse, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'mare_id' })
  mare: Horse;

  /** Padrillo propio (o de la app). Null si es de afuera: va `stallion_name`. */
  @Column('uuid', { nullable: true })
  stallion_id: string | null;

  @ManyToOne(() => Horse, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'stallion_id' })
  stallion: Horse | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  stallion_name: string | null;

  @Column({ type: 'date' })
  service_date: string;

  @Column({ type: 'varchar', length: 30 })
  type: TipoServicio;

  /** Transferencia embrionaria: la receptora que gesta. */
  @Column('uuid', { nullable: true })
  recipient_mare_id: string | null;

  @ManyToOne(() => Horse, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'recipient_mare_id' })
  recipient_mare: Horse | null;

  @Column('uuid', { nullable: true })
  vet_id: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'vet_id' })
  vet: User | null;

  /** Veterinario por nombre (la mayoría no usa la app). */
  @Column({ type: 'varchar', length: 120, nullable: true })
  vet_name: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /**
   * Estado del ciclo, derivado de controles y parto (`ciclo.estadoServicio`).
   * Se guarda para poder filtrar sin recalcular: lo reescribe el servicio en
   * cada alta o baja de control o parto.
   */
  @Column({ type: 'varchar', length: 20, default: 'servida' })
  status: string;

  /**
   * Turnos que este servicio puso en la agenda: los controles sugeridos
   * (`c15`, `c28`, `c45`) y la fecha probable de parto (`parto`).
   */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  agenda: { clave: string; id: string }[];

  @Column('uuid', { nullable: true })
  certified_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  certified_at: Date | null;

  @Column('uuid')
  created_by: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}

/** Control de preñez (ecografía) de un servicio. */
@Entity('pregnancy_checks')
@Index('IDX_pregnancy_checks_service', ['service_id', 'check_date'])
export class PregnancyCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  service_id: string;

  @ManyToOne(() => ReproductiveService, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: ReproductiveService;

  @Column({ type: 'date' })
  check_date: string;

  @Column({ type: 'varchar', length: 20 })
  result: ResultadoControl;

  /** Embriones vistos (2 = mellizos). Solo si está preñada. */
  @Column({ type: 'smallint', nullable: true })
  embryos: number | null;

  /** Latido cardíaco visto. */
  @Column({ type: 'boolean', nullable: true })
  heartbeat: boolean | null;

  @Column('uuid', { nullable: true })
  vet_id: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'vet_id' })
  vet: User | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  vet_name: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  certified_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  certified_at: Date | null;

  @Column('uuid')
  created_by: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}

/** Parto (o aborto) que cierra un servicio. Uno por servicio. */
@Entity('foalings')
@Index('UQ_foalings_service', ['service_id'], { unique: true })
export class Foaling {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  service_id: string;

  @ManyToOne(() => ReproductiveService, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'service_id' })
  service: ReproductiveService;

  @Column({ type: 'date' })
  foaling_date: string;

  @Column({ type: 'varchar', length: 10 })
  result: ResultadoParto;

  @Column({ type: 'varchar', length: 10, nullable: true })
  sex: 'macho' | 'hembra' | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  color: string | null;

  /** El potrillo creado al registrar un nacimiento vivo. */
  @Column('uuid', { nullable: true })
  foal_id: string | null;

  @ManyToOne(() => Horse, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'foal_id' })
  foal: Horse | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column('uuid', { nullable: true })
  certified_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  certified_at: Date | null;

  @Column('uuid')
  created_by: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
