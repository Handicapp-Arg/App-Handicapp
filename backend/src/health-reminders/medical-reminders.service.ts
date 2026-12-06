import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MedicalRecord } from '../medical/medical-record.entity';
import { User } from '../auth/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { EmailService } from '../email/email.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { PlansService } from '../plans/plans.service';
import { NotificationType } from '../notifications/notification.entity';
import { diaEnZona, diasEntre, sumarDiasISO } from '../common/fechas';

@Injectable()
export class MedicalRemindersService {
  private readonly logger = new Logger(MedicalRemindersService.name);

  constructor(
    @InjectRepository(MedicalRecord)
    private readonly medicalRepo: Repository<MedicalRecord>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
    private readonly emailService: EmailService,
    private readonly whatsappService: WhatsappService,
    private readonly plansService: PlansService,
  ) {}

  // Corre todos los días a las 8:00 AM
  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async checkMedicalDueDates(): Promise<void> {
    this.logger.log('Verificando vencimientos médicos...');

    // Días en hora argentina: con `toISOString()` del servidor (UTC) "hoy"
    // podía ser mañana y el aviso decía "vence en 6 días" a uno de 7.
    const todayISO = diaEnZona(new Date());
    const in7DaysISO = sumarDiasISO(todayISO, 7);

    const records: Array<{
      id: string; horse_id: string; name: string; next_due: string;
      owner_id: string; owner_email: string; owner_name: string; owner_phone: string | null;
      horse_name: string; organization_id: string | null;
    }> = await this.medicalRepo.query(
      `SELECT mr.id, mr.horse_id, mr.name, mr.next_due::text AS next_due,
              h.name AS horse_name, h.organization_id AS organization_id,
              u.id AS owner_id, u.email AS owner_email, u.name AS owner_name, u.phone AS owner_phone
         FROM medical_records mr
         JOIN horses h ON h.id = mr.horse_id
         JOIN users u ON u.id = h.owner_id
        WHERE mr.next_due IS NOT NULL
          AND mr.voided_at IS NULL
          AND mr.next_due >= $1
          AND mr.next_due <= $2
          AND h.deleted_at IS NULL
        ORDER BY mr.next_due ASC, mr.name ASC`,
      [todayISO, in7DaysISO],
    );

    // Un aviso por caballo: se agrupan sus vencimientos de la semana.
    const porCaballo = new Map<string, typeof records>();
    for (const r of records) {
      const lista = porCaballo.get(r.horse_id);
      if (lista) lista.push(r); else porCaballo.set(r.horse_id, [r]);
    }

    // Los caballos que ya no tienen nada por vencer en la semana pierden el aviso.
    await this.notificationsService
      .resolveTopics(TEMA_VENCIMIENTO, [...porCaballo.keys()].map((id) => `${TEMA_VENCIMIENTO}${id}`))
      .catch((err) => this.logger.warn(`No se pudieron limpiar avisos de vencimiento: ${String(err)}`));

    if (!records.length) {
      this.logger.log('Sin vencimientos médicos próximos');
      return;
    }

    this.logger.log(`${records.length} vencimientos médicos próximos en ${porCaballo.size} caballos`);

    for (const lista of porCaballo.values()) {
      try {
        await this.avisarCaballo(lista, todayISO);
      } catch (err) {
        this.logger.error(`Aviso de vencimientos de ${lista[0].horse_id} falló`, err as Error);
      }
    }
  }

  private async avisarCaballo(
    lista: Array<{
      id: string; horse_id: string; name: string; next_due: string;
      owner_id: string; owner_email: string; owner_name: string; owner_phone: string | null;
      horse_name: string; organization_id: string | null;
    }>,
    todayISO: string,
  ): Promise<void> {
    const primero = lista[0];
    const aviso = armarAvisoVencimientos(
      lista.map((r) => ({ id: r.id, name: r.name, next_due: r.next_due })),
      primero.horse_name,
      todayISO,
    );

    const r = await this.notificationsService.upsertTopic({
      type: NotificationType.HEALTH_REMINDER,
      title: aviso.title,
      message: aviso.message,
      recipient_id: primero.owner_id,
      topic_key: `${TEMA_VENCIMIENTO}${primero.horse_id}`,
      relevance_key: aviso.relevance_key,
      horse_id: primero.horse_id,
      // El registro que vence primero: la fila puede abrir la libreta en él.
      ref_id: primero.id,
    });
    if (r.notify) void this.gateway.sendToUser(primero.owner_id, r.notification, { push: r.push });

    // Correo y WhatsApp solo los días clave (7, 3, 1 y el mismo día), por registro.
    for (const rec of lista) {
      const daysUntil = diasEntre(todayISO, rec.next_due);
      if (![0, 1, 3, 7].includes(daysUntil)) continue;
      const dueDateStr = fechaLarga(rec.next_due);

      await this.emailService.sendMedicalReminder({
        to: rec.owner_email,
        recipientName: rec.owner_name,
        horseName: rec.horse_name,
        recordName: rec.name,
        dueDate: dueDateStr,
        daysUntilDue: daysUntil,
      }).catch(() => {});

      // WhatsApp al owner (gateado por plan + opt-in). Nunca rompe el cron.
      if (rec.owner_phone) {
        const owner = await this.userRepository.findOne({ where: { id: rec.owner_id } });
        const allowed = rec.organization_id
          ? await this.plansService.hasFeature('whatsapp', { orgId: rec.organization_id })
          : await this.plansService.hasFeature('whatsapp', { user: owner ?? undefined });
        if (owner?.phone && owner.whatsapp_opt_in && allowed) {
          await this.whatsappService
            .sendMedicalReminder(owner.phone, rec.horse_name, `${rec.name} — ${dueDateStr}`)
            .catch(() => {});
        }
      }
    }
  }
}

/** Prefijo del tema "vacunas o tratamientos que vencen esta semana". */
export const TEMA_VENCIMIENTO = 'vencimiento:';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "05 dic 2026" a partir de YYYY-MM-DD, sin pasar por la zona del servidor. */
function fechaLarga(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${MESES[m - 1] ?? ''} ${y}`;
}

/** Tramo de urgencia: solo un cambio de tramo vuelve el aviso a no leído. */
function tramo(dias: number): string {
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'manana';
  if (dias <= 3) return '3';
  return '7';
}

/**
 * Título, texto y clave de relevancia del aviso de vencimientos de un caballo.
 * La clave junta qué registros vencen y el tramo del más próximo: si se suma
 * un registro o pasa de "en 7 días" a "en 3", el aviso vuelve a no leído; si
 * solo baja de 6 a 5 días, se reescribe en silencio.
 */
export function armarAvisoVencimientos(
  registros: { id: string; name: string; next_due: string }[],
  horseName: string,
  hoy: string,
): { title: string; message: string; relevance_key: string } {
  const orden = [...registros].sort((a, b) => a.next_due.localeCompare(b.next_due));
  const dias = diasEntre(hoy, orden[0].next_due);
  // Sin emojis: el tipo de aviso ya tiene su ícono en la app.
  const urgencia = dias <= 0 ? 'Hoy vence' : dias === 1 ? 'Mañana vence' : `Vence en ${dias} días`;
  const title = orden.length === 1
    ? `${urgencia} — ${orden[0].name}`
    : `${urgencia} — ${orden.length} vencimientos de ${horseName}`;
  const message = orden.length === 1
    ? `${orden[0].name} de ${horseName} vence el ${fechaLarga(orden[0].next_due)}`
    : orden.map((r) => `${r.name}: ${fechaLarga(r.next_due)}`).join(' · ');
  const ids = createHash('sha1').update(orden.map((r) => r.id).sort().join(',')).digest('hex');
  return { title, message, relevance_key: `${tramo(dias)}|${ids}` };
}
