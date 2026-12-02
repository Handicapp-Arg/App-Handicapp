import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ServiceAppointment } from './service-appointment.entity';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { EmailService } from '../email/email.service';
import { NotificationType } from '../notifications/notification.entity';
import { ZONA_AR, cuandoEs } from '../common/fechas';
import { HorsesService } from '../horses/horses.service';

const TYPE_LABELS: Record<string, string> = {
  veterinario: 'Veterinario',
  herrador: 'Herrador',
  competencia: 'Competencia',
  desparasitacion: 'Desparasitación',
  vacuna: 'Vacuna',
  entrenamiento: 'Entrenamiento',
  otro: 'Otro',
};

@Injectable()
export class AgendaService {
  constructor(
    @InjectRepository(ServiceAppointment)
    private readonly appointmentRepository: Repository<ServiceAppointment>,
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
    private readonly emailService: EmailService,
    private readonly horsesService: HorsesService,
  ) {}

  async findByUser(user: User, upcoming?: boolean): Promise<ServiceAppointment[]> {
    const qb = this.appointmentRepository
      .createQueryBuilder('a')
      .leftJoin('a.horse', 'horse')
      .addSelect(['horse.id', 'horse.name'])
      .orderBy('a.scheduled_at', 'ASC');

    if (upcoming) {
      qb.andWhere('a.scheduled_at >= :now', { now: new Date() })
        .andWhere('a.completed = false');
    }

    if (user.role === 'propietario') {
      qb.leftJoin('horse.horseUsers', 'hu')
        .andWhere('horse.owner_id = :uid OR (hu.user_id = :uid AND hu.role = :ownerRole)', {
          uid: user.id, ownerRole: 'owner',
        });
    } else if (user.role === 'establecimiento') {
      qb.andWhere('horse.establishment_id = :uid', { uid: user.id });
    } else if (user.role === 'veterinario') {
      qb.innerJoin('horse.horseUsers', 'hu2').andWhere('hu2.user_id = :uid', { uid: user.id });
    }

    return qb.getMany();
  }

  async findByHorse(horseId: string, user: User): Promise<ServiceAppointment[]> {
    const horse = await this.horseRepository.findOne({ where: { id: horseId } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    return this.appointmentRepository.find({
      where: { horse_id: horseId },
      order: { scheduled_at: 'ASC' },
    });
  }

  async create(dto: CreateAppointmentDto, user: User): Promise<ServiceAppointment> {
    const horse = await this.horseRepository.findOne({ where: { id: dto.horse_id } });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await this.assertAccess(horse, user);

    const appointment = this.appointmentRepository.create({
      ...dto,
      scheduled_at: new Date(dto.scheduled_at),
      notes: dto.notes ?? null,
      professional: dto.professional?.trim() || null,
      // Ojo con `??`: si el usuario eligió "no avisar" llega null (el DTO ya
      // convirtió un 0 en null), y un `?? 24` se lo pisaría. Solo el campo
      // ausente toma el default.
      remind_hours_before:
        dto.remind_hours_before === undefined ? 24 : dto.remind_hours_before,
      created_by: user.id,
    });
    return this.appointmentRepository.save(appointment);
  }

  async findOne(id: string, user: User): Promise<ServiceAppointment> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id }, relations: ['horse'],
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    await this.assertAccess(appointment.horse, user);

    // El caballo se devuelve recortado. La entidad completa incluye
    // `public_token`, que es la llave de `GET /horses/public/:token` — un
    // endpoint SIN autenticación que expone la ficha entera con su historial
    // médico. Quien puede ver un turno no tiene por qué llevarse esa llave, y
    // el token no expira ni se rota.
    if (appointment.horse) {
      const { id: hid, name, image_url } = appointment.horse;
      appointment.horse = { id: hid, name, image_url } as Horse;
    }
    return appointment;
  }

  /**
   * Edición parcial. El control de acceso es el mismo que `complete()` y
   * `remove()` (acceso al caballo del turno) MÁS una validación extra: si el
   * turno se muda a otro caballo hay que tener acceso también al de destino,
   * o alguien podría mover un turno propio al caballo de un tercero.
   */
  async update(id: string, dto: UpdateAppointmentDto, user: User): Promise<ServiceAppointment> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id }, relations: ['horse'],
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    await this.assertAccess(appointment.horse, user);

    if (dto.horse_id && dto.horse_id !== appointment.horse_id) {
      const destino = await this.horseRepository.findOne({ where: { id: dto.horse_id } });
      if (!destino) throw new NotFoundException('Caballo no encontrado');
      await this.assertAccess(destino, user);
      appointment.horse_id = destino.id;
      appointment.horse = destino;
    }

    if (dto.type !== undefined) appointment.type = dto.type;
    if (dto.title !== undefined) appointment.title = dto.title;
    if (dto.notes !== undefined) appointment.notes = dto.notes ?? null;
    if (dto.professional !== undefined) {
      appointment.professional = dto.professional?.trim() || null;
    }

    // Si se movió la fecha o cambió la anticipación, el aviso que ya se mandó
    // (o el que no se mandó) dejó de corresponder: se rearma el recordatorio.
    let rearmar = false;
    if (dto.scheduled_at !== undefined) {
      const nueva = new Date(dto.scheduled_at);
      if (nueva.getTime() !== appointment.scheduled_at.getTime()) rearmar = true;
      appointment.scheduled_at = nueva;
    }
    if (dto.remind_hours_before !== undefined
        && dto.remind_hours_before !== appointment.remind_hours_before) {
      appointment.remind_hours_before = dto.remind_hours_before;
      rearmar = true;
    }
    if (rearmar) appointment.reminder_sent = false;

    return this.appointmentRepository.save(appointment);
  }

  async complete(id: string, user: User): Promise<ServiceAppointment> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id }, relations: ['horse'],
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    await this.assertAccess(appointment.horse, user);
    appointment.completed = true;
    return this.appointmentRepository.save(appointment);
  }

  async remove(id: string, user: User): Promise<void> {
    const appointment = await this.appointmentRepository.findOne({
      where: { id }, relations: ['horse'],
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    await this.assertAccess(appointment.horse, user);
    await this.appointmentRepository.remove(appointment);
  }

  /**
   * Cada 10 minutos: avisa de cada turno cuando entra en SU propia ventana de
   * anticipación (`remind_hours_before`), no en una de 24 h fija.
   *
   * La ventana se calcula en SQL contra la fila, no en JS, para no traerse
   * todos los turnos futuros y filtrarlos en memoria. `remind_hours_before`
   * NULL significa "no avisar" y queda fuera de la consulta (si el cliente
   * mandó 0, el DTO ya lo normalizó a NULL antes de guardar).
   *
   * Por qué cada 10 minutos y no cada hora, las dos por la anticipación
   * configurable:
   *
   * 1. PRECISIÓN. "Avisame 1 hora antes" con un cron horario podía salir hasta
   *    59 minutos antes de lo pedido (nunca después de la hora del turno,
   *    porque el filtro exige `scheduled_at >= now`).
   * 2. TOLERANCIA A FALLOS. El filtro es una ventana, no un umbral: si el turno
   *    sale de la ventana por arriba sin que el cron lo haya tomado, ya no
   *    vuelve a entrar y el aviso NO SALE NUNCA. Con ventana de 1 hora y cron
   *    horario, una sola corrida perdida (un deploy, un reinicio) bastaba para
   *    perder el aviso. Con 10 minutos hay seis oportunidades por ventana.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async sendReminders(): Promise<void> {
    const now = new Date();

    const upcoming = await this.appointmentRepository
      .createQueryBuilder('a')
      .where('a.scheduled_at >= :now', { now })
      .andWhere('a.remind_hours_before IS NOT NULL')
      .andWhere(
        `a.scheduled_at <= CAST(:now AS timestamptz) + make_interval(hours => a.remind_hours_before)`,
      )
      .andWhere('a.completed = false')
      .andWhere('a.reminder_sent = false')
      .leftJoinAndSelect('a.horse', 'horse')
      .getMany();

    for (const appt of upcoming) {
      const horseUsers = await this.horseUserRepository.find({
        where: { horse_id: appt.horse_id },
      });

      const timeStr = appt.scheduled_at.toLocaleTimeString('es-AR', {
        timeZone: ZONA_AR, hour: '2-digit', minute: '2-digit',
      });
      const typeLabel = TYPE_LABELS[appt.type] ?? appt.type;
      // Con la anticipación configurable, "mañana" dejó de ser cierto: el aviso
      // puede salir el mismo día o varios días antes. Se dice cuándo es.
      const cuando = cuandoEs(appt.scheduled_at, now);
      const title = `🗓️ Turno ${cuando} — ${typeLabel}`;
      const quien = appt.professional ? ` con ${appt.professional}` : '';
      const message = `${appt.horse.name}: ${appt.title}${quien} ${cuando} a las ${timeStr}.`;

      // Incluir propietario del caballo, creador del turno y usuarios asignados
      const recipientIds = new Set<string>([
        appt.horse.owner_id,
        appt.created_by,
        ...horseUsers.map((hu) => hu.user_id),
      ].filter(Boolean));

      const notifications = await this.notificationsService.createMany(
        [...recipientIds].map((recipient_id) => ({
          type: NotificationType.APPOINTMENT_REMINDER,
          title,
          message,
          recipient_id,
          horse_id: appt.horse_id,
          // El turno que se recuerda: la fila puede abrirlo o marcarlo hecho.
          ref_id: appt.id,
        })),
      );

      for (const n of notifications) this.gateway.sendToUser(n.recipient_id, n);

      appt.reminder_sent = true;
      await this.appointmentRepository.save(appt);
    }
  }

  /**
   * La misma guarda que `GET /horses/:id`, sin copia: un turno se puede ver,
   * crear, editar o borrar exactamente cuando se puede operar su caballo.
   */
  private assertAccess(horse: Horse, user: User): Promise<void> {
    return this.horsesService.assertAccess(horse, user);
  }
}
