import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Notification, NotificationType } from './notification.entity';

/** Espeja `NotificationItem` de `packages/shared/src/notification.ts`. */
export interface NotificationRow {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  recipient_id: string;
  event_id: string | null;
  actor_id: string | null;
  horse_id: string | null;
  ref_id: string | null;
  created_at: Date;
  /** Última vez que el aviso cambió de verdad (igual a `created_at` en los puntuales). */
  updated_at: Date;
  horse: { id: string; name: string; image_url: string | null } | null;
  actor: { id: string; name: string } | null;
}

/** Cada cuántos días, como máximo, sale un push por tema y destinatario. */
const AVISOS_PUSH_CADA_DIAS = Math.max(
  0,
  parseInt(process.env.AVISOS_PUSH_CADA_DIAS ?? '3', 10) || 0,
);

export interface AvisoDeTema {
  type: NotificationType;
  title: string;
  message: string;
  recipient_id: string;
  /** Un aviso por destinatario y tema: `salud_sin_registro:<horse_id>`, etc. */
  topic_key: string;
  /** Si cambia respecto del guardado, el aviso vuelve a no leído. */
  relevance_key: string;
  actor_id?: string | null;
  horse_id?: string | null;
  ref_id?: string | null;
}

export interface ResultadoUpsert {
  notification: Notification;
  /** Fila nueva o cambio relevante: hay que avisar en vivo (socket). */
  notify: boolean;
  /** Además corresponde push (respeta el tope de uno cada N días). */
  push: boolean;
}

const DIA_MS = 86_400_000;

/** Cuántos avisos devuelve la lista (los más recientes). */
const LISTA_MAXIMO = 50;

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
  ) {}

  async create(data: {
    type: NotificationType;
    title: string;
    message: string;
    recipient_id: string;
    event_id?: string;
    actor_id?: string;
    horse_id?: string | null;
    ref_id?: string | null;
  }): Promise<Notification> {
    const notification = this.repo.create(data);
    return this.repo.save(notification);
  }

  async createMany(
    data: Array<{
      type: NotificationType;
      title: string;
      message: string;
      recipient_id: string;
      event_id?: string;
      actor_id?: string;
      horse_id?: string | null;
      ref_id?: string | null;
    }>,
  ): Promise<Notification[]> {
    if (!data.length) return [];
    const entities = data.map((d) => this.repo.create(d));
    return this.repo.save(entities);
  }

  /**
   * Alta o actualización del aviso de un tema (uno por destinatario y tema).
   *
   *  - No existe → se crea sin leer y corresponde push.
   *  - Existe y cambió `relevance_key` → se reescribe, vuelve a no leído y sube
   *    en la lista; push solo si el último fue hace `pushCadaDias` o más.
   *  - Existe y no cambió nada relevante → se reescribe el texto en silencio
   *    (sin tocar `read`, el orden ni mandar nada).
   *
   * Un aviso viejo sin `relevance_key` (de antes de este modelo) adopta la
   * clave nueva sin contarlo como cambio: si no, el primer cron después de la
   * migración le mandaba un push a todo el mundo.
   */
  async upsertTopic(
    data: AvisoDeTema,
    pushCadaDias: number = AVISOS_PUSH_CADA_DIAS,
    ahora: Date = new Date(),
  ): Promise<ResultadoUpsert> {
    const existing = await this.repo.findOne({
      where: { recipient_id: data.recipient_id, topic_key: data.topic_key },
    });

    if (!existing) {
      try {
        const nueva = await this.repo.save(
          this.repo.create({
            ...data,
            actor_id: data.actor_id ?? null,
            horse_id: data.horse_id ?? null,
            ref_id: data.ref_id ?? null,
            read: false,
            pushed_at: ahora,
            updated_at: ahora,
          }),
        );
        return { notification: nueva, notify: true, push: true };
      } catch (err) {
        // Dos procesos crearon el mismo tema a la vez: el índice único frenó
        // al segundo. Se reintenta como actualización.
        if ((err as { code?: string })?.code === '23505') {
          return this.upsertTopic(data, pushCadaDias, ahora);
        }
        throw err;
      }
    }

    const relevante =
      existing.relevance_key != null && existing.relevance_key !== data.relevance_key;

    existing.type = data.type;
    existing.title = data.title;
    existing.message = data.message;
    existing.relevance_key = data.relevance_key;
    if (data.actor_id !== undefined) existing.actor_id = data.actor_id;
    if (data.horse_id !== undefined) existing.horse_id = data.horse_id;
    if (data.ref_id !== undefined) existing.ref_id = data.ref_id;

    let push = false;
    if (relevante) {
      existing.read = false;
      existing.updated_at = ahora;
      const ultimo = existing.pushed_at ? new Date(existing.pushed_at).getTime() : 0;
      push = ahora.getTime() - ultimo >= pushCadaDias * DIA_MS;
      if (push) existing.pushed_at = ahora;
    }

    const saved = await this.repo.save(existing);
    return { notification: saved, notify: relevante, push };
  }

  /**
   * Borra los avisos de un tema que ya no aplican (p. ej. el caballo ya tiene
   * registro de salud): todos los de `prefijo` cuyo tema no esté en `vigentes`.
   */
  async resolveTopics(prefijo: string, vigentes: string[]): Promise<number> {
    const qb = this.repo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where('topic_key LIKE :p', { p: `${prefijo}%` });
    if (vigentes.length) qb.andWhere('NOT (topic_key = ANY(:v))', { v: vigentes });
    const r = await qb.execute();
    return r.affected ?? 0;
  }

  /** Lo que ve la lista: cada aviso con su caballo (foto) y quién lo originó. */
  async findByUser(userId: string): Promise<NotificationRow[]> {
    // Una sola consulta y solo las columnas que viajan. Con `find` + `take` +
    // `relations` TypeORM hacía dos (primero los ids con DISTINCT, después las
    // filas) y traía el caballo y el usuario enteros para usar tres campos.
    // `limit` y no `take`: las dos relaciones son a-uno, no multiplican filas.
    const rows = await this.repo
      .createQueryBuilder('n')
      .leftJoin('n.horse', 'horse')
      .leftJoin('n.actor', 'actor')
      .select([
        'n.id',
        'n.type',
        'n.title',
        'n.message',
        'n.read',
        'n.recipient_id',
        'n.event_id',
        'n.actor_id',
        'n.horse_id',
        'n.ref_id',
        'n.created_at',
        'n.updated_at',
        'horse.id',
        'horse.name',
        'horse.image_url',
        'actor.id',
        'actor.name',
      ])
      .where('n.recipient_id = :userId', { userId })
      // Los avisos de tema se actualizan: ordena su último cambio relevante.
      .orderBy('n.updated_at', 'DESC')
      .addOrderBy('n.created_at', 'DESC')
      .limit(LISTA_MAXIMO)
      .getMany();
    return rows.map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      read: n.read,
      recipient_id: n.recipient_id,
      event_id: n.event_id,
      actor_id: n.actor_id,
      horse_id: n.horse_id,
      ref_id: n.ref_id,
      created_at: n.created_at,
      updated_at: n.updated_at ?? n.created_at,
      horse: n.horse ? { id: n.horse.id, name: n.horse.name, image_url: n.horse.image_url ?? null } : null,
      actor: n.actor ? { id: n.actor.id, name: n.actor.name } : null,
    }));
  }

  async countUnread(userId: string): Promise<number> {
    return this.repo.count({
      where: { recipient_id: userId, read: false },
    });
  }

  async remove(userId: string, notificationId: string): Promise<void> {
    const r = await this.repo.delete({ id: notificationId, recipient_id: userId });
    if (!r.affected) throw new NotFoundException('Aviso no encontrado');
  }

  async markAsRead(userId: string, ids?: string | string[]): Promise<void> {
    const lista = ids == null ? [] : Array.isArray(ids) ? ids : [ids];
    if (lista.length) {
      await this.repo.update({ id: In(lista), recipient_id: userId }, { read: true });
    } else {
      await this.repo.update({ recipient_id: userId, read: false }, { read: true });
    }
  }

}
