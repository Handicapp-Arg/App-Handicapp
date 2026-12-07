import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, ManyToOne, JoinColumn,
} from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { User } from '../auth/user.entity';
import { HorseDocument } from '../horses/horse-document.entity';

/** De dónde salió el registro: cargado a mano o leído de una foto y confirmado. */
export type OrigenRegistro = 'manual' | 'foto';

export enum MedicalRecordType {
  VACCINE = 'vacuna',
  DEWORMING = 'desparasitacion',
  LAB = 'analisis',
  TREATMENT = 'tratamiento',
  SANIDAD = 'sanidad',
}

@Entity('medical_records')
export class MedicalRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  horse_id: string;

  @ManyToOne(() => Horse, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'horse_id' })
  horse: Horse;

  // Guardado como varchar (no enum de Postgres) para poder agregar tipos nuevos
  // sin depender de ALTER TYPE. La validación de valores vive en el DTO (MedicalRecordType).
  @Column({ type: 'varchar' })
  type: MedicalRecordType;

  @Column()
  name: string;

  @Column({ type: 'date' })
  date: string;

  // Próxima aplicación calculada
  @Column({ type: 'date', nullable: true })
  next_due: string | null;

  // Laboratorio / producto / marca
  @Column({ type: 'varchar', nullable: true })
  brand: string | null;

  // Lote / número de serie
  @Column({ type: 'varchar', nullable: true })
  batch: string | null;

  // Dosis / notas adicionales
  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column('uuid')
  recorded_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true, eager: true })
  @JoinColumn({ name: 'recorded_by' })
  recorder: User;

  @CreateDateColumn()
  created_at: Date;

  // ─── Origen (libreta por foto, docs/IA-LIBRETA-FOTO.md) ───

  /** 'foto': lo propuso la lectura de una foto y lo confirmó `recorded_by`. */
  @Column({ type: 'varchar', length: 20, default: 'manual' })
  source: OrigenRegistro;

  /** La foto del documento de donde salió (en los documentos del caballo). */
  @Column('uuid', { nullable: true })
  document_id: string | null;

  @ManyToOne(() => HorseDocument, { onDelete: 'SET NULL', nullable: true, eager: true })
  @JoinColumn({ name: 'document_id' })
  document: HorseDocument | null;

  // ─── Anulación ───
  // La libreta es un documento sanitario: un registro no se borra, se ANULA.
  // Queda tachado en el historial con el motivo, quién y cuándo, y deja de
  // contar para la libreta y los vencimientos (ver `resolverLibreta`).

  @Column({ type: 'timestamptz', nullable: true })
  voided_at: Date | null;

  @Column('uuid', { nullable: true })
  voided_by: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true, eager: true })
  @JoinColumn({ name: 'voided_by' })
  voider: User | null;

  @Column({ type: 'text', nullable: true })
  void_reason: string | null;
}
