import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn,
} from 'typeorm';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';

/**
 * Estados de una factura (dic-2026): al enviarla impacta directo, sin que el
 * propietario la apruebe.
 *
 *   borrador ──enviar──▶ aprobada ──observar──▶ disputada ──resolver──▶ aprobada
 *
 * `enviada` queda solo para las facturas anteriores al cambio (esperaban la
 * aprobación del propietario): cuentan igual que una aprobada. "Pagada" no es
 * un estado: es `paid_date` (null = impaga), así no se toca el enum de la base.
 */
export enum BillStatus {
  DRAFT = 'borrador',
  SENT = 'enviada',
  APPROVED = 'aprobada',
  DISPUTED = 'disputada',
}

/** Categorías de una factura (las mismas de un gasto). */
export const CATEGORIAS_FACTURA = [
  'alimentacion', 'veterinario', 'herradero', 'entrenamiento', 'mantenimiento', 'transporte', 'otros',
] as const;
export type CategoriaFactura = (typeof CATEGORIAS_FACTURA)[number];

export interface BillItem {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

@Entity('bills')
export class Bill {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  horse_id: string;

  @ManyToOne(() => Horse, { onDelete: 'CASCADE', eager: true })
  @JoinColumn({ name: 'horse_id' })
  horse: Horse;

  @Column('uuid')
  establishment_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'establishment_id' })
  establishment: User;

  @Column('uuid')
  owner_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'smallint' })
  month: number;

  @Column({ type: 'smallint' })
  year: number;

  @Column({ type: 'jsonb', default: '[]' })
  items: BillItem[];

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ type: 'varchar', length: 3, default: 'ARS' })
  currency: 'ARS' | 'USD';

  @Column({ type: 'enum', enum: BillStatus, default: BillStatus.DRAFT })
  status: BillStatus;

  @Column({ type: 'text', nullable: true })
  dispute_reason: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  /** Concepto en una línea (lo cargan las emisiones masivas; opcional en las demás). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  concept: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  category: CategoriaFactura | null;

  /** Fecha de la factura (YYYY-MM-DD). null en las anteriores: vale `created_at`. */
  @Column({ type: 'date', nullable: true })
  issue_date: string | null;

  /** Cuándo se envió al propietario (desde entonces cuenta en su cuenta corriente). */
  @Column({ type: 'timestamptz', nullable: true })
  sent_at: Date | null;

  /** Fecha en que el establecimiento la marcó pagada (YYYY-MM-DD). null = impaga. */
  @Column({ type: 'date', nullable: true })
  paid_date: string | null;

  @Column('uuid', { nullable: true })
  paid_by: string | null;

  @Column({ type: 'text', nullable: true })
  payment_note: string | null;

  /** Emisión masiva a la que pertenece (una por caballo, mismo `batch_id`). */
  @Column('uuid', { nullable: true })
  batch_id: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
