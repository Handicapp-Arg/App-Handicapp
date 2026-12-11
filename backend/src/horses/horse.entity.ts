import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  BeforeInsert,
  Index,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { User } from '../auth/user.entity';
import { Event } from '../events/event.entity';
import { HorseUser } from './horse-user.entity';
import { CatalogItem } from '../catalog-items/catalog-item.entity';
import { HorseRecord } from '../horse-records/horse-record.entity';

@Entity('horses')
// Número interno único por caballeriza (sin distinguir mayúsculas, entre los
// caballos activos). Es un índice parcial sobre una expresión: lo crea la
// migración NumeroCaballoCampoLote y `synchronize` no lo toca.
@Index('uq_horses_org_internal_number', { synchronize: false })
export class Horse {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ type: 'date', nullable: true })
  birth_date: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_url: string | null;

  @Column({ type: 'varchar', nullable: true })
  image_public_id: string | null;

  @Column('uuid')
  owner_id: string;

  @ManyToOne(() => User, (user) => user.horses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column('uuid', { nullable: true })
  establishment_id: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'establishment_id' })
  establishment: User;

  // Organización que gestiona el caballo (temporal, mutable, puede ser null).
  // El propietario es siempre dueño de los datos (owner_id).
  @Column('uuid', { nullable: true })
  organization_id: string | null;

  // Microchip ISO 11784/11785 (15 dígitos), único: un chip identifica a UN
  // caballo. Validación en `common/identificacion.ts`.
  @Column({ type: 'varchar', length: 15, nullable: true, unique: true })
  microchip: string | null;

  // RENSPA del lugar donde está el caballo (radicación), con el formato de
  // SENASA `NN.NNN.N.NNNNN/NN`. Si es null, vale el de su caballeriza.
  @Column({ type: 'varchar', length: 20, nullable: true })
  renspa: string | null;

  // Número o código con el que el haras o el stud identifica al caballo
  // ("214", "A-12"). Único dentro de su caballeriza.
  @Column({ type: 'varchar', length: 20, nullable: true })
  internal_number: string | null;

  // Campo y lote donde está (texto libre: cada haras nombra los suyos).
  @Column({ type: 'varchar', length: 60, nullable: true })
  field_name: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  lot_name: string | null;

  @Column({ type: 'uuid', unique: true, nullable: true })
  public_token: string | null;

  @BeforeInsert()
  generatePublicToken() {
    if (!this.public_token) this.public_token = randomUUID();
  }

  @Column('uuid', { nullable: true })
  breed_id: string | null;

  @ManyToOne(() => CatalogItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'breed_id' })
  breed: CatalogItem;

  @Column('uuid', { nullable: true })
  activity_id: string | null;

  @ManyToOne(() => CatalogItem, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'activity_id' })
  activity: CatalogItem;

  @OneToMany(() => Event, (event) => event.horse)
  events: Event[];

  @OneToMany(() => HorseUser, (hu) => hu.horse)
  horseUsers: HorseUser[];

  @Column({ type: 'varchar', nullable: true })
  registration_number: string | null;

  @Column({
    type: 'enum',
    enum: ['studbook_ar', 'sra', 'accc', 'aqha', 'other'],
    nullable: true,
  })
  registration_source: 'studbook_ar' | 'sra' | 'accc' | 'aqha' | 'other' | null;

  @Column({
    type: 'enum',
    enum: ['macho', 'hembra', 'castrado'],
    nullable: true,
  })
  sex: 'macho' | 'hembra' | 'castrado' | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  color: string | null;

  // Alzada en centímetros (e.g. 158)
  @Column({ type: 'smallint', nullable: true })
  height_cm: number | null;

  // Columna heredada del padrón importado (tabla horse_records, sin uso). Se conserva sin escribirla.
  @Column('uuid', { nullable: true })
  horse_record_id: string | null;

  @ManyToOne(() => HorseRecord, { nullable: true, onDelete: 'SET NULL', eager: false })
  @JoinColumn({ name: 'horse_record_id' })
  horse_record: HorseRecord | null;

  @Column({
    type: 'enum',
    enum: ['unverified', 'pending', 'partial', 'verified', 'disputed'],
    default: 'unverified',
  })
  pedigree_status: 'unverified' | 'pending' | 'partial' | 'verified' | 'disputed';

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @DeleteDateColumn()
  deleted_at: Date | null;

  /**
   * Vencimiento sanitario más urgente, calculado al listar. No es una columna:
   * lo adjunta `HorsesService.attachHealth` y viaja solo en la respuesta.
   *
   * `sin_datos` no es un vencimiento: es "nunca se cargó ninguna vacuna de la
   * libreta". Se distingue de `rojo` a propósito, porque falta de información
   * no es lo mismo que una vacuna vencida.
   */
  health?: {
    status: 'verde' | 'amarillo' | 'rojo' | 'sin_datos';
    /** Enfermedad del vencimiento que manda. null cuando status es 'sin_datos'. */
    name: string | null;
    next_due: string | null;
    /** Cuántas enfermedades de la libreta no tienen NINGÚN registro. */
    faltan: number;
  } | null;

  /** RENSPA de la caballeriza del caballo (solo en la ficha). No es columna. */
  organizacion_renspa?: string | null;

  /**
   * Para el jinete: la tarea Entrenamiento de hoy todavía no está tildada.
   * Lo adjunta el listado solo para ese rol. No es columna.
   */
  entrenamiento_pendiente?: boolean;

  /*
   * Lo que ESTE usuario puede hacer con el caballo (no son columnas). Vienen en
   * `GET /horses` y `GET /horses/:id`; los clientes muestran u ocultan acciones
   * con esto en vez de repetir las reglas (common/acceso-caballo.ts).
   */
  /** Tiene al menos un veterinario asignado. */
  tiene_veterinario?: boolean;
  /** Puede cargar registros médicos (libreta, carga por foto, eventos de salud). */
  puede_cargar_medico?: boolean;
  /** Ve gastos y finanzas del caballo. */
  puede_ver_finanzas?: boolean;
  /** Puede tildar la rutina diaria de este caballo. */
  puede_tildar_rutina?: boolean;
  /** Tareas de la rutina que puede tildar ([] si no tilda ninguna). */
  tareas_rutina?: string[];

  /** Solo en la ficha y solo para establecimiento/admin: contacto del dueño. */
  owner_contact?: { id: string; name: string | null; phone: string | null; email: string | null } | null;
  /** Solo en la ficha y solo para establecimiento/admin: saldo resumido del dueño. */
  owner_balance?: {
    al_dia: boolean;
    saldos: { currency: 'ARS' | 'USD'; facturado: number; pagado: number; observado: number; debe: number }[];
  } | null;
}
