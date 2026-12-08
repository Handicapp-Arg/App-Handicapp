import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { User } from '../auth/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { EmailService } from '../email/email.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { PlansService } from '../plans/plans.service';
import { NotificationType } from '../notifications/notification.entity';
import { diaEnZona, diasEntre, sumarDiasISO } from '../common/fechas';

const REMINDER_DAYS = parseInt(process.env.HEALTH_REMINDER_DAYS ?? '30', 10);

@Injectable()
export class HealthRemindersService {
  private readonly logger = new Logger(HealthRemindersService.name);

  constructor(
    @InjectRepository(Horse)
    private readonly horseRepository: Repository<Horse>,
    @InjectRepository(HorseUser)
    private readonly horseUserRepository: Repository<HorseUser>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
    private readonly emailService: EmailService,
    private readonly whatsappService: WhatsappService,
    private readonly plansService: PlansService,
  ) {}

  // Todos los días a las 8:00 AM
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkHealthReminders(): Promise<void> {
    this.logger.log(`Verificando recordatorios de salud (umbral: ${REMINDER_DAYS} días)`);

    const hoy = diaEnZona(new Date());
    const cutoffISO = sumarDiasISO(hoy, -REMINDER_DAYS);

    // Caballos cuyo último registro de salud fue hace más de REMINDER_DAYS días
    // o que nunca tuvieron uno. Cuenta tanto los eventos de salud como la
    // libreta sanitaria (medical_records): un caballo con la AIE cargada no
    // "nunca tuvo un registro". `::text` devuelve la fecha pelada (YYYY-MM-DD):
    // sin eso el driver la convierte en Date con zona y la cuenta se corre.
    const horses: { id: string; name: string; owner_id: string; organization_id: string | null; last_salud: string | null }[] =
      await this.horseRepository.query(
        `SELECT * FROM (
           SELECT h.id, h.name, h.owner_id, h.organization_id,
                  GREATEST(
                    (SELECT MAX(e.date) FROM events e
                      WHERE e.horse_id = h.id AND e.type = 'salud' AND e.deleted_at IS NULL),
                    (SELECT MAX(m.date) FROM medical_records m WHERE m.horse_id = h.id)
                  )::text AS last_salud
           FROM horses h
           WHERE h.deleted_at IS NULL
         ) t
         WHERE t.last_salud IS NULL OR t.last_salud < $1`,
        [cutoffISO],
      );

    // Los caballos que ya no califican (les cargaron salud) dejan de tener aviso.
    await this.notificationsService
      .resolveTopics(TEMA_SALUD, horses.map((h) => `${TEMA_SALUD}${h.id}`))
      .catch((err) => this.logger.warn(`No se pudieron limpiar avisos de salud: ${String(err)}`));

    if (!horses.length) {
      this.logger.log('Sin recordatorios pendientes');
      return;
    }

    this.logger.log(`${horses.length} caballos requieren recordatorio`);

    for (const horse of horses) {
      try {
        await this.recordar(horse, hoy);
      } catch (err) {
        // Un caballo con datos raros no frena el aviso de los demás.
        this.logger.error(`Recordatorio de salud de ${horse.id} falló`, err as Error);
      }
    }
  }

  /**
   * UN aviso por caballo y destinatario (tema `salud_sin_registro:<horse>`)
   * que se actualiza cada día. Solo vuelve a no leído si cambió la fecha del
   * último registro de salud; el texto ("hace 107 días") se reescribe en
   * silencio. Correo y WhatsApp salen junto con el push del propietario, no
   * todos los días.
   */
  private async recordar(
    horse: { id: string; name: string; owner_id: string; organization_id: string | null; last_salud: string | null },
    hoy: string,
  ): Promise<void> {
    const daysSince = horse.last_salud ? diasEntre(horse.last_salud, hoy) : null;

    const message = daysSince != null
      ? `${horse.name} no tiene un registro de salud desde hace ${daysSince} días.`
      : `${horse.name} nunca tuvo un registro de salud registrado.`;

    // Destinatarios: owner + vets asignados
    const vets = await this.horseUserRepository.find({
      where: { horse_id: horse.id, role: 'vet' },
    });
    const recipientIds = [...new Set([horse.owner_id, ...vets.map((v) => v.user_id)])];

    let pushAlOwner = false;
    for (const recipient_id of recipientIds) {
      const r = await this.notificationsService.upsertTopic({
        type: NotificationType.HEALTH_REMINDER,
        title: `Recordatorio de salud — ${horse.name}`,
        message,
        recipient_id,
        topic_key: `${TEMA_SALUD}${horse.id}`,
        relevance_key: horse.last_salud ?? 'nunca',
        horse_id: horse.id,
        // No hay registro puntual que resolver: el aviso es "hace mucho que no hay nada".
        ref_id: null,
      });
      if (r.notify) {
        void this.gateway.sendToUser(recipient_id, r.notification, { push: r.push });
      }
      if (recipient_id === horse.owner_id) pushAlOwner = r.push;
    }

    if (!pushAlOwner) return;

    // Email al owner
    const ownerData: { email: string; name: string; phone: string | null }[] = await this.horseRepository.query(
      `SELECT email, name, phone FROM users WHERE id = $1`,
      [horse.owner_id],
    );
    if (ownerData[0]?.email) {
      await this.emailService.sendEventNotification({
        to: ownerData[0].email,
        recipientName: ownerData[0].name,
        actorName: 'HandicApp',
        horseName: horse.name,
        eventType: 'Recordatorio de salud',
        description: message,
      }).catch(() => {});
    }

    // WhatsApp al owner (gateado por plan + opt-in). Nunca rompe el cron.
    // El destinatario sigue siendo el owner; el plan se resuelve por org si el caballo pertenece a una.
    if (ownerData[0]?.phone) {
      const owner = await this.userRepository.findOne({ where: { id: horse.owner_id } });
      const allowed = horse.organization_id
        ? await this.plansService.hasFeature('whatsapp', { orgId: horse.organization_id })
        : await this.plansService.hasFeature('whatsapp', { user: owner ?? undefined });
      if (owner?.phone && owner.whatsapp_opt_in && allowed) {
        await this.whatsappService.sendHealthReminder(owner.phone, horse.name).catch(() => {});
      }
    }
  }
}

/** Prefijo del tema "hace mucho que no hay registro de salud". */
const TEMA_SALUD = 'salud_sin_registro:';
