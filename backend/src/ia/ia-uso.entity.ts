import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * Cada lectura pedida al proveedor de IA: sirve para el límite diario por
 * usuario y para saber cuánto se usa. NO guarda la imagen ni lo leído.
 *
 * Nombres de constraints fijos: la migración `1764900000000-LibretaFoto` crea
 * la tabla antes de `synchronize`, y los dos tienen que coincidir.
 */
@Entity('ia_usos')
@Index('IDX_ia_usos_usuario', ['user_id', 'created_at'])
export class IaUso {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_ia_usos' })
  id: string;

  @Column('uuid')
  user_id: string;

  @Column('uuid', { nullable: true })
  horse_id: string | null;

  /** Para qué se usó. Por ahora solo 'libreta_foto'. */
  @Column({ type: 'varchar', length: 30 })
  funcion: string;

  @Column({ type: 'varchar', length: 20 })
  proveedor: string;

  /** La lectura terminó bien (aunque no haya encontrado registros). */
  @Column({ type: 'boolean', default: false })
  ok: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
