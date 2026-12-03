import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type AccionAuditoriaMedica = 'alta' | 'edicion' | 'anulacion';

/** Un campo que cambió: valor anterior y nuevo. */
export type CambiosAuditoria = Record<
  string,
  { antes: unknown; despues: unknown }
>;

/**
 * Auditoría de la libreta sanitaria: cada alta, edición y anulación de un
 * registro deja una fila con quién, cuándo y qué cambió.
 *
 * Sin claves foráneas a propósito: la auditoría tiene que sobrevivir aunque se
 * borre el usuario que hizo el cambio. `user_name` guarda el nombre de ese
 * momento por la misma razón. Las constraints tienen nombre fijo porque la
 * migración `1764790000000-LibretaAnulacionYAuditoria` crea la tabla antes de
 * `synchronize`, y los dos tienen que coincidir.
 */
@Entity('medical_record_audits')
@Index('IDX_medical_record_audits_record', ['record_id', 'created_at'])
export class MedicalRecordAudit {
  @PrimaryGeneratedColumn('uuid', {
    primaryKeyConstraintName: 'PK_medical_record_audits',
  })
  id: string;

  @Column('uuid')
  record_id: string;

  @Column('uuid')
  horse_id: string;

  @Column({ type: 'varchar', length: 20 })
  action: AccionAuditoriaMedica;

  @Column('uuid', { nullable: true })
  user_id: string | null;

  @Column({ type: 'varchar', nullable: true })
  user_name: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  changes: CambiosAuditoria;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
