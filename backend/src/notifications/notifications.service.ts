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
  horse: { id: string; name: string; image_url: string | null } | null;
  actor: { id: string; name: string } | null;
}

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

  /** Lo que ve la lista: cada aviso con su caballo (foto) y quién lo originó. */
  async findByUser(userId: string): Promise<NotificationRow[]> {
    const rows = await this.repo.find({
      where: { recipient_id: userId },
      order: { created_at: 'DESC' },
      take: 50,
      relations: ['horse', 'actor'],
    });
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
