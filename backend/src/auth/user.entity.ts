import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Horse } from '../horses/horse.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column({ select: false })
  password: string;

  @Column()
  name: string;

  @Column()
  role: string;

  @OneToMany(() => Horse, (horse) => horse.owner)
  horses: Horse[];

  @Column({ type: 'varchar', default: 'free' })
  plan: string;

  @Column({ type: 'timestamptz', nullable: true })
  plan_expires_at: Date | null;

  @Column({ type: 'varchar', nullable: true, select: false })
  reset_token: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  reset_token_expires: Date | null;

  /**
   * Los access tokens emitidos ANTES de este instante dejan de valer (cambio o
   * reseteo de contraseña, borrado de cuenta). El JWT dura 15 minutos y no se
   * puede revocar de otra forma: sin esto, un token robado seguía sirviendo
   * después de que el dueño cambiara la contraseña.
   */
  @Column({ type: 'timestamptz', nullable: true })
  tokens_valid_after: Date | null;

  @Column({ type: 'varchar', nullable: true })
  push_token: string | null;

  @Column({ type: 'varchar', nullable: true })
  phone: string | null;

  @Column({ type: 'boolean', default: false })
  whatsapp_opt_in: boolean;

  @Column({ type: 'varchar', nullable: true })
  avatar_url: string | null;

  @Column({ type: 'varchar', nullable: true })
  avatar_public_id: string | null;

  // Color de avatar elegido por el usuario (id de tono de la paleta de marca).
  // null = automático (derivado del nombre). Ver avatar-color en web/móvil.
  @Column({ type: 'varchar', length: 24, nullable: true })
  avatar_color: string | null;

  @Column({ type: 'varchar', nullable: true })
  cover_url: string | null;

  @Column({ type: 'varchar', nullable: true })
  cover_public_id: string | null;

  // ─── Matrícula profesional del veterinario (validada por el superadmin) ───
  @Column({ type: 'varchar', nullable: true })
  vet_license_number: string | null;

  @Column({ type: 'varchar', nullable: true })
  vet_province: string | null;

  @Column({ type: 'varchar', nullable: true })
  vet_license_url: string | null;

  @Column({ type: 'varchar', nullable: true })
  vet_license_public_id: string | null;

  // none | pending | approved | rejected
  @Column({ type: 'varchar', default: 'none' })
  vet_license_status: string;

  /**
   * CUIT (11 dígitos, validado con el dígito verificador). Del veterinario
   * firmante o del titular (propietario, establecimiento). Sale en la libreta
   * que se entrega a SENASA; no sale en ningún otro JSON (ver `toJSON`).
   */
  @Column({ type: 'varchar', length: 11, nullable: true })
  cuit: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  /**
   * Un usuario llega a las respuestas por muchos caminos (autor de un post,
   * quien cargó una vacuna, vendedor de un remate...). Estos campos son
   * técnicos o privados y no deben salir NUNCA en un JSON, venga de donde venga.
   * El usuario autenticado ve los suyos por /auth/me, que arma su propio shape.
   */
  toJSON() {
    const {
      password,
      reset_token,
      reset_token_expires,
      tokens_valid_after,
      push_token,
      avatar_public_id,
      cover_public_id,
      vet_license_public_id,
      vet_license_url,
      whatsapp_opt_in,
      plan_expires_at,
      cuit,
      ...publico
    } = this;
    return publico;
  }
}

/** Datos de un usuario que puede ver cualquier otro usuario logueado. */
export function perfilPublico(u: User | null | undefined) {
  if (!u) return null;
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    avatar_url: u.avatar_url ?? null,
    avatar_color: u.avatar_color ?? null,
    vet_license_status: u.vet_license_status,
  };
}
