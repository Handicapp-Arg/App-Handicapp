import { NotificationsService } from './notifications.service';
import { Notification, NotificationType } from './notification.entity';

const DIA = 86_400_000;

function armar(existing: Partial<Notification> | null) {
  const repo = {
    findOne: jest.fn().mockResolvedValue(existing),
    create: jest.fn((d: Partial<Notification>) => ({ ...d })),
    save: jest.fn((d: Partial<Notification>) =>
      Promise.resolve({ ...d, id: d.id ?? 'nuevo' }),
    ),
  };
  return { svc: new NotificationsService(repo as never), repo };
}

const base = {
  type: NotificationType.HEALTH_REMINDER,
  title: 'Recordatorio de salud — Malbec',
  recipient_id: 'u1',
  topic_key: 'salud_sin_registro:h1',
  horse_id: 'h1',
};

describe('NotificationsService.findByUser', () => {
  it('una sola consulta, acotada, solo del destinatario, con caballo y actor', async () => {
    const qb: Record<string, jest.Mock> = {};
    for (const m of [
      'leftJoin',
      'select',
      'where',
      'orderBy',
      'addOrderBy',
      'limit',
    ]) {
      qb[m] = jest.fn(() => qb);
    }
    const creado = new Date('2026-12-01T10:00:00Z');
    qb.getMany = jest.fn().mockResolvedValue([
      {
        id: 'n1',
        type: NotificationType.HEALTH_REMINDER,
        title: 't',
        message: 'm',
        read: false,
        recipient_id: 'u1',
        event_id: null,
        actor_id: null,
        horse_id: 'h1',
        ref_id: null,
        created_at: creado,
        updated_at: null,
        horse: { id: 'h1', name: 'Malbec', image_url: undefined },
        actor: null,
      },
    ]);
    const repo = { createQueryBuilder: jest.fn(() => qb) };
    const svc = new NotificationsService(repo as never);

    const filas = await svc.findByUser('u1');

    expect(repo.createQueryBuilder).toHaveBeenCalledTimes(1);
    expect(qb.where).toHaveBeenCalledWith('n.recipient_id = :userId', {
      userId: 'u1',
    });
    expect(qb.limit).toHaveBeenCalledWith(50);
    expect(qb.orderBy).toHaveBeenCalledWith('n.updated_at', 'DESC');
    expect(filas).toEqual([
      expect.objectContaining({
        id: 'n1',
        updated_at: creado,
        horse: { id: 'h1', name: 'Malbec', image_url: null },
        actor: null,
      }),
    ]);
  });
});

describe('NotificationsService.markAsRead', () => {
  it('varios ids: un solo UPDATE, y solo sobre avisos del usuario', async () => {
    const repo = { update: jest.fn().mockResolvedValue({ affected: 2 }) };
    const svc = new NotificationsService(repo as never);
    await svc.markAsRead('u1', ['a', 'b']);
    expect(repo.update).toHaveBeenCalledTimes(1);
    expect(repo.update.mock.calls[0][0]).toMatchObject({ recipient_id: 'u1' });
    expect(repo.update.mock.calls[0][1]).toEqual({ read: true });
  });
});

describe('NotificationsService.upsertTopic', () => {
  const ahora = new Date('2026-12-03T11:00:00Z');

  it('primera vez: crea el aviso sin leer y corresponde push', async () => {
    const { svc, repo } = armar(null);
    const r = await svc.upsertTopic(
      { ...base, message: 'hace 31 días', relevance_key: '2026-11-02' },
      3,
      ahora,
    );
    expect(r).toMatchObject({ notify: true, push: true });
    expect(repo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        read: false,
        pushed_at: ahora,
        updated_at: ahora,
      }),
    );
  });

  it('mismo tema sin cambio relevante: reescribe el texto en silencio, no duplica', async () => {
    const existing = {
      id: 'n1',
      read: true,
      relevance_key: '2026-11-02',
      pushed_at: new Date(ahora.getTime() - DIA),
      updated_at: new Date(ahora.getTime() - DIA),
    };
    const { svc, repo } = armar(existing);
    const r = await svc.upsertTopic(
      { ...base, message: 'hace 107 días', relevance_key: '2026-11-02' },
      3,
      ahora,
    );
    expect(r).toMatchObject({ notify: false, push: false });
    expect(repo.create).not.toHaveBeenCalled();
    const saved: Partial<Notification> = repo.save.mock.calls[0][0];
    expect(saved).toMatchObject({
      id: 'n1',
      read: true,
      message: 'hace 107 días',
    });
    expect(saved.updated_at).toEqual(existing.updated_at);
  });

  it('cambio relevante: vuelve a no leído; push solo si pasó el plazo', async () => {
    const reciente = armar({
      id: 'n1',
      read: true,
      relevance_key: 'a',
      pushed_at: new Date(ahora.getTime() - DIA),
    });
    const r1 = await reciente.svc.upsertTopic(
      { ...base, message: 'm', relevance_key: 'b' },
      3,
      ahora,
    );
    expect(r1).toMatchObject({ notify: true, push: false });
    expect(reciente.repo.save.mock.calls[0][0]).toMatchObject({
      read: false,
      updated_at: ahora,
    });

    const viejo = armar({
      id: 'n1',
      read: true,
      relevance_key: 'a',
      pushed_at: new Date(ahora.getTime() - 4 * DIA),
    });
    const r2 = await viejo.svc.upsertTopic(
      { ...base, message: 'm', relevance_key: 'b' },
      3,
      ahora,
    );
    expect(r2).toMatchObject({ notify: true, push: true });
    expect(viejo.repo.save.mock.calls[0][0]).toMatchObject({
      read: false,
      pushed_at: ahora,
    });
  });

  it('aviso migrado sin relevance_key: adopta la clave sin re-avisar', async () => {
    const { svc, repo } = armar({
      id: 'n1',
      read: true,
      relevance_key: null,
      pushed_at: null,
    });
    const r = await svc.upsertTopic(
      { ...base, message: 'm', relevance_key: 'x' },
      3,
      ahora,
    );
    expect(r).toMatchObject({ notify: false, push: false });
    expect(repo.save.mock.calls[0][0]).toMatchObject({
      read: true,
      relevance_key: 'x',
    });
  });

  it('carrera al crear (índice único): reintenta como actualización', async () => {
    const { svc, repo } = armar(null);
    repo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'n1',
      read: false,
      relevance_key: 'k',
      pushed_at: ahora,
    });
    repo.save.mockRejectedValueOnce(
      Object.assign(new Error('dup'), { code: '23505' }),
    );
    const r = await svc.upsertTopic(
      { ...base, message: 'm', relevance_key: 'k' },
      3,
      ahora,
    );
    expect(r).toMatchObject({ notify: false, push: false });
  });
});
