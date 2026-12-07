import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/notification.entity';
import { diaEnZona } from '../common/fechas';
import { AVISOS_PARTO_DIAS } from './ciclo';
import { CicloVista, diaCorto, ReproduccionService } from './reproduccion.service';

export const TEMA_CONTROL = 'repro_control:';
export const TEMA_PARTO = 'repro_parto:';

export interface AvisoCiclo {
  tema: string;
  relevancia: string;
  title: string;
  message: string;
}

/**
 * Qué aviso corresponde hoy a un ciclo abierto, sin base de datos:
 *  - control de preñez que toca hoy o que se pasó de su ventana;
 *  - parto a 30 días o menos y a 7 días o menos (dos escalones: al pasar de
 *    uno a otro el aviso vuelve a no leído).
 */
export function avisosDelCiclo(c: CicloVista, hoy: string): AvisoCiclo[] {
  const out: AvisoCiclo[] = [];
  const yegua = c.type === 'transferencia_embrionaria' && c.recipient ? c.recipient.name : c.mare.name;
  const p = c.proximo_control;
  if (p && (p.vencido || p.desde <= hoy)) {
    out.push({
      tema: `${TEMA_CONTROL}${c.id}`,
      relevancia: `${p.clave}:${p.vencido ? 'vencido' : 'hoy'}`,
      title: `Control de preñez: ${yegua}`,
      message: p.vencido
        ? `Quedó pendiente el ${p.titulo.toLowerCase()} del servicio del ${diaCorto(c.service_date)}.`
        : `Toca el ${p.titulo.toLowerCase()} del servicio del ${diaCorto(c.service_date)}.`,
    });
  }
  if (c.status === 'preñada') {
    const escalon = [...AVISOS_PARTO_DIAS].sort((a, b) => a - b).find((d) => c.dias_para_parto <= d);
    if (escalon !== undefined) {
      const faltan = c.dias_para_parto;
      out.push({
        tema: `${TEMA_PARTO}${c.id}`,
        relevancia: String(escalon),
        title: `Parto próximo: ${yegua}`,
        message:
          faltan > 0
            ? `Faltan ${faltan} días para la fecha probable de parto (${diaCorto(c.fecha_probable_parto)}).`
            : `Ya está en fecha de parto (${diaCorto(c.fecha_probable_parto)}). Ventana normal hasta el ${diaCorto(c.ventana_parto.hasta)}.`,
      });
    }
  }
  return out;
}

/**
 * Avisos de tema del módulo reproductivo, una vez por día: uno por ciclo y
 * por tema, que se actualiza (mismo modelo que los vencimientos de la libreta).
 */
@Injectable()
export class ReproduccionAvisosService {
  private readonly logger = new Logger(ReproduccionAvisosService.name);

  constructor(
    private readonly reproduccion: ReproduccionService,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {}

  @Cron('30 8 * * *', { timeZone: 'America/Argentina/Buenos_Aires' })
  async revisar(): Promise<void> {
    const hoy = diaEnZona(new Date());
    const ciclos = await this.reproduccion.serviciosAbiertos();
    const vigentes: Record<string, string[]> = { [TEMA_CONTROL]: [], [TEMA_PARTO]: [] };
    let enviados = 0;

    for (const c of ciclos) {
      const avisos = avisosDelCiclo(c, hoy);
      if (!avisos.length) continue;
      const destinatarios = await this.reproduccion.destinatarios({
        owner_id: c.mare.owner_id,
        organization_id: c.mare.organization_id,
      });
      for (const a of avisos) {
        const prefijo = a.tema.startsWith(TEMA_CONTROL) ? TEMA_CONTROL : TEMA_PARTO;
        vigentes[prefijo].push(a.tema);
        for (const uid of destinatarios) {
          try {
            const r = await this.notificationsService.upsertTopic({
              type: NotificationType.REPRODUCCION,
              title: a.title,
              message: a.message,
              recipient_id: uid,
              topic_key: a.tema,
              relevance_key: a.relevancia,
              horse_id: c.type === 'transferencia_embrionaria' && c.recipient ? c.recipient.id : c.mare.id,
              ref_id: c.id,
            });
            if (r.notify) {
              enviados++;
              void this.gateway.sendToUser(uid, r.notification, { push: r.push });
            }
          } catch (err) {
            this.logger.warn(`Aviso ${a.tema} a ${uid} falló: ${String(err)}`);
          }
        }
      }
    }

    // Los temas que ya no aplican (control hecho, parto registrado) se borran.
    for (const [prefijo, temas] of Object.entries(vigentes)) {
      await this.notificationsService.resolveTopics(prefijo, temas).catch(() => 0);
    }
    this.logger.log(`Reproducción: ${ciclos.length} ciclos abiertos, ${enviados} avisos nuevos`);
  }
}
