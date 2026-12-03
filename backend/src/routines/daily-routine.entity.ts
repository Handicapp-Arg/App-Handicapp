import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { User } from '../auth/user.entity';
import type { RegistroTildes } from './rutina-tareas';

@Entity('daily_routines')
@Unique(['horse_id', 'date'])
export class DailyRoutine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('uuid')
  horse_id: string;

  @ManyToOne(() => Horse, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'horse_id' })
  horse: Horse;

  @Column({ type: 'date' })
  date: string;

  // Alimentación
  @Column({ default: false })
  morning_feed: boolean;

  @Column({ default: false })
  afternoon_feed: boolean;

  @Column({ default: false })
  evening_feed: boolean;

  @Column({ default: false })
  water_ok: boolean;

  // Actividad
  @Column({ default: false })
  paddock: boolean;

  @Column({ default: false })
  trained: boolean;

  // Salud
  @Column({ default: false })
  health_check: boolean;

  // Cuidado / modo peón
  @Column({ type: 'boolean', default: false })
  box_cleaned: boolean;

  @Column({ type: 'boolean', default: false })
  groomed: boolean;

  @Column({ type: 'text', nullable: true })
  observations: string | null;

  /**
   * Quién tildó cada tarea y a qué hora. Una entrada por tarea hecha; al
   * destildar se borra la entrada. Los booleanos de arriba siguen siendo el
   * estado (hecha / no hecha) y esto agrega el autor y la hora de cada una.
   */
  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  task_log: RegistroTildes;

  /** Quién creó la rutina del día (la primera tilde o la primera carga). */
  @Column('uuid')
  filled_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true, eager: true })
  @JoinColumn({ name: 'filled_by' })
  filler: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
