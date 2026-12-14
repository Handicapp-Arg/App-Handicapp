import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Event, EventType } from './event.entity';
import { EventPhoto } from './event-photo.entity';
import { EventComment } from './event-comment.entity';
import { FeedPost } from '../feed/feed-post.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { TrainingMetrics } from './training-metrics.entity';
import { TrainingMetricsDto } from './dto/training-metrics.dto';
import { CreateEventDto } from './dto/create-event.dto';
import { CreateBulkEventDto } from './dto/create-bulk-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventsQueryDto } from './dto/events-query.dto';
import { User } from '../auth/user.entity';
import { EventCreatedEvent } from '../notifications/events/event-created.event';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import {
  assertAccesoCaballo,
  assertPuedeCargarMedico,
  condicionAccesoCaballo,
  puedeModificarRegistroMedico,
  puedeVerFinanzas,
} from '../common/acceso-caballo';
import { esEquipoDeCampo, rolCargaGastos } from '../common/permisos';

/**
 * Jinete y peón trabajan con el caballo sin su parte sanitaria: los eventos de
 * salud (con su descripción y sus fotos) no les llegan, igual que los gastos a
 * quien no ve plata. Mismo criterio que la ficha del móvil (`deCampo`).
 */
function veSalud(user: Pick<User, 'role'>): boolean {
  return !esEquipoDeCampo(user.role);
}

@Injectable()
export class EventsService {
  constructor(
    @InjectRepository(Event)
    private readonly eventRepository: Repository<Event>,
    @InjectRepository(EventPhoto)
    private readonly photoRepository: Repository<EventPhoto>,
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    @InjectRepository(TrainingMetrics)
    private readonly metricsRepository: Repository<TrainingMetrics>,
    @InjectRepository(EventComment)
    private readonly commentRepository: Repository<EventComment>,
    @InjectRepository(FeedPost)
    private readonly feedPostRepository: Repository<FeedPost>,
    private readonly eventEmitter: EventEmitter2,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  // Gating por rol: jinete solo registra entrenamientos; peón, tareas o avisos.
  // Otros roles: sin restricción de tipo.
  private assertTypeAllowedForRole(type: EventType, user: User): void {
    if (user.role === 'jinete' && type !== EventType.ENTRENAMIENTO) {
      throw new BadRequestException(
        'El rol jinete solo puede registrar eventos de tipo entrenamiento',
      );
    }
    if (
      user.role === 'peon' &&
      type !== EventType.TAREA &&
      type !== EventType.AVISO
    ) {
      throw new BadRequestException(
        'El rol peón solo puede registrar tareas o avisos',
      );
    }
    // Los gastos son de quien ve la plata: propietario, establecimiento y admin.
    if (type === EventType.GASTO && !rolCargaGastos(user.role)) {
      throw new ForbiddenException('Tu rol no carga gastos');
    }
  }

  /**
   * Los eventos de salud siguen la regla del historial médico
   * (common/acceso-caballo.ts): cargan veterinario, establecimiento, admin y el
   * propietario cuyo caballo no tiene veterinario asignado. El encargado, no.
   */
  private async assertPuedeCargarTipo(type: EventType, horse: Horse, user: User): Promise<void> {
    if (type !== EventType.SALUD) return;
    await assertPuedeCargarMedico(this.horseRepository.manager, horse, user);
  }

  /**
   * Editar o borrar un evento. Salud: la regla médica (el veterinario y el
   * establecimiento, lo suyo; el propietario con veterinario asignado, nada).
   * Gasto: solo quien ve finanzas. El resto de los tipos, como siempre.
   */
  private async assertPuedeModificar(event: Event, user: User, accion: 'editar' | 'borrar'): Promise<void> {
    if (event.type === EventType.GASTO && !rolCargaGastos(user.role)) {
      // Para quien no ve plata el gasto no existe (igual que en findOne).
      throw new NotFoundException('Evento no encontrado');
    }
    if (event.type === EventType.SALUD) {
      const puede = await puedeModificarRegistroMedico(
        this.horseRepository.manager, event.horse, user, event.author_id,
      );
      if (!puede) {
        throw new ForbiddenException(`No podés ${accion} este registro de salud`);
      }
    }
  }

  async create(
    dto: CreateEventDto,
    user: User,
    files?: Express.Multer.File[],
  ): Promise<Event> {
    this.assertTypeAllowedForRole(dto.type, user);

    const horse = await this.horseRepository.findOne({
      where: { id: dto.horse_id },
    });

    if (!horse) {
      throw new NotFoundException('Caballo no encontrado');
    }

    await this.assertAccess(horse, user);
    await this.assertPuedeCargarTipo(dto.type, horse, user);

    const event = this.eventRepository.create({
      ...dto,
      amount: dto.amount ? parseFloat(dto.amount) : null,
      currency: dto.currency ?? 'ARS',
      author_id: user.id,
      is_public: dto.is_public ?? false,
    });

    if (files?.length) {
      const uploaded = await Promise.all(
        files.map((file) => {
          const isPdf = file.mimetype === 'application/pdf';
          const isVideo = file.mimetype.startsWith('video/');
          if (isVideo) {
            return this.cloudinaryService
              .uploadVideo(file, 'handicapp/events')
              .then((result) => ({ result, isPdf: false, isVideo: true }));
          }
          return this.cloudinaryService
            .upload(file, 'handicapp/events', { isPdf })
            .then((result) => ({ result, isPdf, isVideo: false }));
        }),
      );
      event.photos = uploaded.map(({ result, isPdf, isVideo }) =>
        this.photoRepository.create({
          url: result.secure_url,
          public_id: result.public_id,
          file_type: isVideo ? 'video' : isPdf ? 'pdf' : 'image',
        }),
      );
    }

    const savedEvent = await this.eventRepository.save(event);

    if (dto.recurrence_type && dto.recurrence_type !== 'none' && dto.recurrence_end) {
      const children = this.generateRecurrences(savedEvent, dto.recurrence_type, dto.recurrence_end);
      if (children.length) await this.eventRepository.save(children);
    }

    this.eventEmitter.emit(
      'event.created',
      new EventCreatedEvent(savedEvent, horse, user),
    );

    return savedEvent;
  }

  private generateRecurrences(
    parent: Event,
    recurrenceType: 'daily' | 'weekly' | 'biweekly' | 'monthly',
    recurrenceEnd: string,
  ): Event[] {
    const results: Event[] = [];
    const endDate = new Date(recurrenceEnd + 'T12:00:00');
    let current = new Date(parent.date + 'T12:00:00');
    const MAX = 52;

    const advance = (d: Date) => {
      const next = new Date(d);
      if (recurrenceType === 'daily') next.setDate(next.getDate() + 1);
      else if (recurrenceType === 'weekly') next.setDate(next.getDate() + 7);
      else if (recurrenceType === 'biweekly') next.setDate(next.getDate() + 14);
      else if (recurrenceType === 'monthly') next.setMonth(next.getMonth() + 1);
      return next;
    };

    current = advance(current);
    while (current <= endDate && results.length < MAX) {
      const dateStr = current.toISOString().split('T')[0];
      results.push(this.eventRepository.create({
        type: parent.type,
        description: parent.description,
        date: dateStr,
        event_time: parent.event_time,
        horse_id: parent.horse_id,
        author_id: parent.author_id,
        amount: parent.amount,
        currency: parent.currency,
        is_public: parent.is_public,
        recurrence_type: parent.recurrence_type,
        recurrence_end: parent.recurrence_end,
        recurrence_parent_id: parent.id,
      }));
      current = advance(current);
    }
    return results;
  }

  async createBulk(dto: CreateBulkEventDto, user: User): Promise<Event[]> {
    this.assertTypeAllowedForRole(dto.type, user);

    const horses = await this.horseRepository.find({
      where: { id: In(dto.horse_ids) },
    });

    if (horses.length !== dto.horse_ids.length) {
      throw new NotFoundException('Uno o más caballos no encontrados');
    }

    for (const horse of horses) {
      await this.assertAccess(horse, user);
      await this.assertPuedeCargarTipo(dto.type, horse, user);
    }

    const amount = dto.amount ? parseFloat(dto.amount) : null;
    const saved: Event[] = [];

    for (const horse of horses) {
      const event = this.eventRepository.create({
        type: dto.type,
        description: dto.description,
        date: dto.date,
        event_time: dto.event_time ?? null,
        horse_id: horse.id,
        amount,
        currency: dto.currency ?? 'ARS',
        // La categoría solo tiene sentido en un gasto.
        expense_category: dto.type === EventType.GASTO ? (dto.expense_category ?? null) : null,
        author_id: user.id,
      });

      const persisted = await this.eventRepository.save(event);

      this.eventEmitter.emit(
        'event.created',
        new EventCreatedEvent(persisted, horse, user),
      );

      saved.push(persisted);
    }

    return saved;
  }

  async findAllByUser(
    user: User,
    query: EventsQueryDto = {},
  ): Promise<{ data: Event[]; total: number; page: number; limit: number }> {
    const { type, date_from, date_to, horse_id, page = 1, limit = 20 } = query;

    const qb = this.eventRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.photos', 'photos')
      .leftJoin('event.horse', 'horse')
      // image_url va en la selección: el listado del móvil muestra la foto del
      // caballo en cada fila, y sin esto cae en el placeholder de la marca.
      .addSelect(['horse.id', 'horse.name', 'horse.image_url', 'horse.owner_id', 'horse.establishment_id'])
      // El feed firma cada evento con quién lo cargó. Va como leftJoin + select
      // acotado a id y nombre: el email y el resto del usuario no se muestran
      // en ningún lado del feed, así que tampoco salen del backend.
      .leftJoin('event.author', 'author')
      .addSelect(['author.id', 'author.name'])
      .orderBy('event.date', 'DESC')
      .addOrderBy('event.created_at', 'DESC');

    // Mismo criterio que GET /horses/:id (common/acceso-caballo.ts). La copia
    // anterior dejaba a cada rol con su propia regla y no filtraba los
    // caballos de las caballerizas que el usuario gestiona.
    const acceso = condicionAccesoCaballo('horse', user);
    qb.where(acceso.sql, acceso.params);

    if (!puedeVerFinanzas(user)) qb.andWhere("event.type != 'gasto'");
    if (!veSalud(user)) qb.andWhere("event.type != 'salud'");

    if (type) qb.andWhere('event.type = :type', { type });
    if (date_from) qb.andWhere('event.date >= :date_from', { date_from });
    if (date_to) qb.andWhere('event.date <= :date_to', { date_to });
    if (horse_id) qb.andWhere('event.horse_id = :horse_id', { horse_id });

    const total = await qb.getCount();
    const data = await qb.skip((page - 1) * limit).take(limit).getMany();

    return { data: this.sinMontos(data, user), total, page, limit };
  }

  async findByHorse(horseId: string, user: User): Promise<Event[]> {
    const horse = await this.horseRepository.findOne({
      where: { id: horseId },
    });

    if (!horse) {
      throw new NotFoundException('Caballo no encontrado');
    }

    await this.assertAccess(horse, user);

    const qb = this.eventRepository
      .createQueryBuilder('event')
      .leftJoinAndSelect('event.photos', 'photos')
      // El historial del caballo firma cada registro ("Joaquín Pérez · 10:20"),
      // así que el autor viaja con el evento. Solo id y nombre: el resto del
      // usuario no pinta en el timeline y no tiene por qué salir del backend.
      .leftJoin('event.author', 'author')
      .addSelect(['author.id', 'author.name'])
      .where('event.horse_id = :horseId', { horseId })
      .orderBy('event.date', 'DESC');

    // Roles operativos (jinete/peon): no ven eventos financieros (gastos).
    if (!puedeVerFinanzas(user)) {
      qb.andWhere("event.type != 'gasto'");
    }
    // Jinete y peón: tampoco los de salud (el álbum de fotos sale de acá).
    if (!veSalud(user)) {
      qb.andWhere("event.type != 'salud'");
    }

    return this.sinMontos(await qb.getMany(), user);
  }

  async findOne(id: string, user: User): Promise<Event> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: ['horse', 'photos'],
    });

    if (!event) {
      throw new NotFoundException('Evento no encontrado');
    }

    await this.assertAccess(event.horse, user);
    if (event.type === 'gasto' && !puedeVerFinanzas(user)) {
      throw new NotFoundException('Evento no encontrado');
    }
    if (event.type === 'salud' && !veSalud(user)) {
      throw new NotFoundException('Evento no encontrado');
    }

    // El caballo embebido va recortado: la entidad entera trae `public_token`,
    // la llave de la ficha pública sin login.
    if (event.horse) {
      const { id: hid, name, image_url, owner_id, establishment_id, organization_id } = event.horse;
      event.horse = { id: hid, name, image_url, owner_id, establishment_id, organization_id } as Horse;
    }
    return this.sinMontos([event], user)[0];
  }

  /**
   * Jinete y peón no ven plata: además de no recibir los gastos, cualquier
   * monto cargado en otro tipo de evento (un entrenamiento con costo, por
   * ejemplo) les llega vacío.
   */
  private sinMontos(events: Event[], user: User): Event[] {
    if (puedeVerFinanzas(user)) return events;
    return events.map((e) => Object.assign(e, { amount: null, currency: null }));
  }

  /**
   * Carga un evento validando el acceso al caballo y, si es un gasto, que el
   * usuario pueda ver plata (jinete y peón reciben 404, como en findOne).
   */
  private async eventoAccesible(eventId: string, user: User): Promise<Event> {
    const event = await this.eventRepository.findOne({ where: { id: eventId }, relations: ['horse', 'photos'] });
    if (!event) throw new NotFoundException('Evento no encontrado');
    await this.assertAccess(event.horse, user);
    if (event.type === 'gasto' && !puedeVerFinanzas(user)) {
      throw new NotFoundException('Evento no encontrado');
    }
    if (event.type === 'salud' && !veSalud(user)) {
      throw new NotFoundException('Evento no encontrado');
    }
    return event;
  }

  // ─── Compartir evento al feed ────────────────────────────────────────────
  async shareToFeed(eventId: string, user: User): Promise<FeedPost> {
    const event = await this.eventoAccesible(eventId, user);
    // Publicar en el muro hace público el registro de un caballo ajeno: solo lo
    // decide quien gestiona el caballo, no el equipo operativo.
    if (!puedeVerFinanzas(user)) {
      throw new ForbiddenException('No podés publicar registros de este caballo');
    }

    if (event.feed_post_id) {
      const existing = await this.feedPostRepository.findOne({ where: { id: event.feed_post_id } });
      if (existing) return existing;
    }

    const TYPE_LABELS: Record<string, string> = {
      salud: '🩺 Salud',
      entrenamiento: '🏇 Entrenamiento',
      gasto: '💰 Gasto',
      nota: '📝 Nota',
    };

    const content = `${TYPE_LABELS[event.type] ?? event.type} · ${event.horse.name}\n\n${event.description}`;
    const imageUrls = event.photos.filter(p => p.file_type === 'image').map(p => p.url);
    const videoUrls = event.photos.filter(p => p.file_type === 'video').map(p => p.url);

    const post = this.feedPostRepository.create({
      content,
      author_id: user.id,
      horse_id: event.horse_id,
      type: 'horse_update',
      image_urls: imageUrls.length ? imageUrls : null,
      video_urls: videoUrls.length ? videoUrls : null,
    });

    const saved = await this.feedPostRepository.save(post);
    await this.eventRepository.update(eventId, { feed_post_id: saved.id, is_public: true });
    return saved;
  }

  async upsertTrainingMetrics(eventId: string, dto: TrainingMetricsDto, user: User): Promise<TrainingMetrics> {
    const event = await this.eventRepository.findOne({ where: { id: eventId }, relations: ['horse'] });
    if (!event) throw new NotFoundException('Evento no encontrado');
    await this.assertAccess(event.horse, user);

    const existing = await this.metricsRepository.findOne({ where: { event_id: eventId } });
    if (existing) {
      Object.assign(existing, {
        distance_km: dto.distance_km ?? existing.distance_km,
        duration_min: dto.duration_min ?? existing.duration_min,
        intensity: dto.intensity ?? existing.intensity,
        discipline: dto.discipline ?? existing.discipline,
      });
      return this.metricsRepository.save(existing);
    }

    return this.metricsRepository.save(
      this.metricsRepository.create({ event_id: eventId, ...dto }),
    );
  }

  // Histórico de entrenamientos de un caballo (modo jinete: ver progreso).
  // Lista los eventos tipo entrenamiento con sus métricas embebidas + resumen.
  async getTrainingHistory(
    horseId: string,
    user: User,
  ): Promise<{
    summary: { total_rides: number; km_this_month: number };
    items: Array<{
      id: string;
      date: string;
      event_time: string | null;
      description: string;
      author_name?: string;
      distance_km: number | null;
      duration_min: number | null;
      intensity: number | null;
      discipline: string | null;
    }>;
  }> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const rows = await this.eventRepository
      .createQueryBuilder('event')
      .leftJoin(TrainingMetrics, 'tm', 'tm.event_id = event.id')
      .leftJoin('event.author', 'author')
      .select('event.id', 'id')
      .addSelect('event.date', 'date')
      .addSelect('event.event_time', 'event_time')
      .addSelect('event.description', 'description')
      .addSelect('author.name', 'author_name')
      .addSelect('tm.distance_km', 'distance_km')
      .addSelect('tm.duration_min', 'duration_min')
      .addSelect('tm.intensity', 'intensity')
      .addSelect('tm.discipline', 'discipline')
      .where('event.horse_id = :horseId', { horseId })
      .andWhere('event.type = :type', { type: EventType.ENTRENAMIENTO })
      .andWhere('event.deleted_at IS NULL')
      .orderBy('event.date', 'DESC')
      .addOrderBy('event.event_time', 'DESC')
      .limit(50)
      .getRawMany();

    const items = rows.map((r) => ({
      id: r.id,
      date: r.date,
      event_time: r.event_time ?? null,
      description: r.description,
      author_name: r.author_name ?? undefined,
      distance_km: r.distance_km != null ? Number(r.distance_km) : null,
      duration_min: r.duration_min != null ? Number(r.duration_min) : null,
      intensity: r.intensity != null ? Number(r.intensity) : null,
      discipline: r.discipline ?? null,
    }));

    const now = new Date();
    const monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;

    const agg = await this.eventRepository
      .createQueryBuilder('event')
      .leftJoin(TrainingMetrics, 'tm', 'tm.event_id = event.id')
      .select('COUNT(event.id)', 'total_rides')
      .addSelect(
        'COALESCE(SUM(CASE WHEN event.date >= :monthStart THEN tm.distance_km ELSE 0 END), 0)',
        'km_this_month',
      )
      .where('event.horse_id = :horseId', { horseId })
      .andWhere('event.type = :type', { type: EventType.ENTRENAMIENTO })
      .andWhere('event.deleted_at IS NULL')
      .setParameters({ horseId, type: EventType.ENTRENAMIENTO, monthStart })
      .getRawOne();

    return {
      summary: {
        total_rides: Number(agg?.total_rides ?? 0),
        km_this_month: Number(agg?.km_this_month ?? 0),
      },
      items,
    };
  }

  async getTrainingMetrics(eventId: string, user: User): Promise<TrainingMetrics | null> {
    const event = await this.eventRepository.findOne({ where: { id: eventId }, relations: ['horse'] });
    if (!event) throw new NotFoundException('Evento no encontrado');
    await this.assertAccess(event.horse, user);
    return this.metricsRepository.findOne({ where: { event_id: eventId } });
  }

  async update(id: string, dto: UpdateEventDto, user: User): Promise<Event> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: ['horse'],
    });

    if (!event) {
      throw new NotFoundException('Evento no encontrado');
    }

    await this.assertAccess(event.horse, user);
    await this.assertPuedeModificar(event, user, 'editar');
    // Cambiarle el tipo no es un atajo: el tipo nuevo pide lo mismo que un alta.
    if (dto.type !== undefined && dto.type !== event.type) {
      this.assertTypeAllowedForRole(dto.type, user);
      await this.assertPuedeCargarTipo(dto.type, event.horse, user);
    }

    if (dto.type !== undefined) event.type = dto.type;
    if (dto.description !== undefined) event.description = dto.description;
    if (dto.date !== undefined) event.date = dto.date;
    // Quien no ve la plata tampoco la pisa a ciegas al editar otra cosa.
    if (puedeVerFinanzas(user)) {
      if (dto.amount !== undefined) {
        event.amount = dto.amount ? parseFloat(dto.amount) : null;
      }
      if (dto.currency !== undefined) event.currency = dto.currency;
      if (dto.expense_category !== undefined) event.expense_category = dto.expense_category;
    }
    if (dto.is_public !== undefined) event.is_public = dto.is_public;

    const saved = await this.eventRepository.save(event);
    return this.sinMontos([saved], user)[0];
  }

  async remove(id: string, user: User): Promise<void> {
    const event = await this.eventRepository.findOne({
      where: { id },
      relations: ['horse'],
    });

    if (!event) {
      throw new NotFoundException('Evento no encontrado');
    }

    await this.assertAccess(event.horse, user);
    await this.assertPuedeModificar(event, user, 'borrar');

    await this.eventRepository.softDelete(id);
  }

  async getComments(eventId: string, user: User): Promise<EventComment[]> {
    await this.eventoAccesible(eventId, user);
    return this.commentRepository.find({
      where: { event_id: eventId },
      order: { created_at: 'ASC' },
    });
  }

  async addComment(eventId: string, text: string, user: User): Promise<EventComment> {
    await this.eventoAccesible(eventId, user);
    const limpio = typeof text === 'string' ? text.trim() : '';
    if (!limpio) throw new BadRequestException('El comentario no puede estar vacío');
    if (limpio.length > 2000) throw new BadRequestException('El comentario es demasiado largo');
    text = limpio;
    const comment = this.commentRepository.create({ event_id: eventId, user_id: user.id, text });
    return this.commentRepository.save(comment);
  }

  async deleteComment(commentId: string, user: User): Promise<void> {
    const comment = await this.commentRepository.findOne({ where: { id: commentId }, relations: ['event', 'event.horse'] });
    if (!comment) throw new NotFoundException('Comentario no encontrado');

    const isAuthor = comment.user_id === user.id;
    const isAdmin = user.role === 'admin';
    const isEstabWithAccess = user.role === 'establecimiento'
      && comment.event.horse.establishment_id === user.id;

    if (!isAuthor && !isAdmin && !isEstabWithAccess) {
      throw new ForbiddenException('No podés eliminar este comentario');
    }
    await this.commentRepository.delete(commentId);
  }

  /** La regla única de acceso a un caballo (common/acceso-caballo.ts), sin copia. */
  private assertAccess(horse: Horse, user: User): Promise<void> {
    return assertAccesoCaballo(this.horseRepository.manager, horse, user);
  }

}

/** La regla vive en common/acceso-caballo.ts; se reexporta por compatibilidad. */
export { puedeVerFinanzas };
