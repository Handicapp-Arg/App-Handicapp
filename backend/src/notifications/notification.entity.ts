import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../auth/user.entity';
import { Event } from '../events/event.entity';
import { Horse } from '../horses/horse.entity';

/**
 * Espeja `NotificationKind` de `packages/shared/src/notification.ts`.
 *
 * Hasta el 24/09 solo existían dos valores y TODO se emitía como "evento
 * creado" o "recordatorio de salud", facturas e invitaciones incluidas: la app
 * no podía saber qué pedía cada aviso ni ofrecer "Aceptar" o "Ver factura" en
 * la fila. Con `synchronize` activo, TypeORM amplía el enum de Postgres solo.
 */
export enum NotificationType {
  EVENT_CREATED = 'event_created',
  HEALTH_REMINDER = 'health_reminder',
  APPOINTMENT_REMINDER = 'appointment_reminder',
  BILL_CREATED = 'bill_created',
  BILL_DISPUTED = 'bill_disputed',
  BOARDING_REQUEST = 'boarding_request',
  BOARDING_ACCEPTED = 'boarding_accepted',
  BOARDING_REJECTED = 'boarding_rejected',
  INVITATION_RECEIVED = 'invitation_received',
  INVITATION_ACCEPTED = 'invitation_accepted',
  JOIN_REQUEST = 'join_request',
  JOIN_APPROVED = 'join_approved',
  JOIN_REJECTED = 'join_rejected',
  CONTRACT_SIGNED = 'contract_signed',
  CONTRACT_REJECTED = 'contract_rejected',
  ACTIVITY_PHOTO = 'activity_photo',
  ROUTINE_FILLED = 'routine_filled',
  /** Módulo reproductivo del haras: servicio, control, parto, avisos de parto. */
  REPRODUCCION = 'reproduccion',
}

@Entity('notifications')
// Un aviso por destinatario y por tema (ver `topic_key`). El índice es parcial
// (solo filas con tema) y lo crea la migración `CierreRutinaYAvisos`, después
// de limpiar los duplicados viejos: por eso `synchronize: false`.
@Index('uq_notifications_topic', { synchronize: false })
// La lista de avisos (`findByUser`): los de un destinatario, del más nuevo al
// más viejo. Sin esto Postgres recorría la tabla entera y ordenaba en cada
// apertura de la campana. Lo crea `synchronize` al arrancar.
@Index('idx_notifications_recipient_updated', ['recipient_id', 'updated_at'])
// El contador sin leer (`countUnread`, el globito de cada push) y "marcar
// todos como leídos".
@Index('idx_notifications_recipient_read', ['recipient_id', 'read'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column('text')
  title: string;

  @Column('text')
  message: string;

  @Column({ default: false })
  read: boolean;

  @Column('uuid')
  recipient_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient: User;

  @Column('uuid', { nullable: true })
  event_id: string | null;

  @ManyToOne(() => Event, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'event_id' })
  event: Event;

  @Column('uuid', { nullable: true })
  actor_id: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'actor_id' })
  actor: User;

  /**
   * El caballo del que habla el aviso, cuando hay uno. Permite mostrar su
   * foto en la fila y abrir su ficha o libreta de un toque, sin adivinar
   * a partir del texto.
   */
  @Column('uuid', { nullable: true })
  horse_id: string | null;

  @ManyToOne(() => Horse, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'horse_id' })
  horse: Horse;

  /**
   * Lo que el aviso pide resolver, si pide algo: el id de la factura, de la
   * solicitud de pensión o de unión, el token de la invitación, el id del
   * contrato. Qué es lo dice `type`. Con esto la fila puede tener acciones
   * ("Aceptar", "Ver factura") sin abrir nada antes.
   */
  @Column('varchar', { length: 120, nullable: true })
  ref_id: string | null;

  /**
   * Tema del aviso cuando es de los que se ACTUALIZAN en vez de repetirse:
   * `salud_sin_registro:<horse_id>`, `vencimiento:<horse_id>`, `rutina:<horse_id>`.
   * Hay a lo sumo una fila por destinatario y tema. Null en los avisos puntuales.
   */
  @Column('varchar', { length: 160, nullable: true })
  topic_key: string | null;

  /**
   * Lo que hace "relevante" un cambio del tema (p. ej. la fecha del último
   * registro de salud). Si cambia, el aviso vuelve a no leído; si solo cambia
   * el texto ("hace 107 días" → "hace 108"), se actualiza en silencio.
   */
  @Column('varchar', { length: 200, nullable: true })
  relevance_key: string | null;

  /** Último push enviado por este tema: limita a uno cada N días. */
  @Column({ type: 'timestamp', nullable: true })
  pushed_at: Date | null;

  @CreateDateColumn()
  created_at: Date;

  /**
   * Última vez que el aviso cambió de verdad (alta o cambio relevante). Ordena
   * la lista. No se toca cuando solo se reescribe el texto.
   */
  @Column({ type: 'timestamp', default: () => 'now()' })
  updated_at: Date;
}
