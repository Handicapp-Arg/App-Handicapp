// expo-server-sdk es ESM y jest no lo transforma: el push no se usa en estas pruebas.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { AgendaService } from './agenda.service';
import type { User } from '../auth/user.entity';

/**
 * GET /agenda (findByUser) filtraba solo a propietario, establecimiento y
 * veterinario: jinete, peón y encargado no caían en ninguna rama y recibían los
 * turnos de todos los caballos de la plataforma.
 */
function servicioConQb() {
  const wheres: { sql: string; params?: Record<string, unknown> }[] = [];
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['leftJoin', 'addSelect', 'orderBy', 'innerJoin'])
    qb[m] = jest.fn(() => qb);
  qb.andWhere = jest.fn((sql: string, params?: Record<string, unknown>) => {
    wheres.push({ sql, params });
    return qb;
  });
  qb.where = qb.andWhere;
  qb.getMany = jest.fn(() => Promise.resolve([]));
  const repo = { createQueryBuilder: jest.fn(() => qb) };
  const service = new AgendaService(
    repo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  return { service, wheres };
}

describe('AgendaService.findByUser', () => {
  it.each([
    'jinete',
    'peon',
    'encargado',
    'veterinario',
    'propietario',
    'establecimiento',
  ])(
    'el rol %s siempre recibe un filtro por acceso al caballo',
    async (role) => {
      const { service, wheres } = servicioConQb();
      await service.findByUser({ id: 'u1', role } as User);
      const filtro = wheres.find((w) => w.params?.accUid === 'u1');
      expect(filtro).toBeDefined();
      expect(filtro!.sql).toContain('horse.owner_id = :accUid');
    },
  );

  it('jinete y peón ven solo caballos asignados, no los de la organización', async () => {
    for (const role of ['jinete', 'peon']) {
      const { service, wheres } = servicioConQb();
      await service.findByUser({ id: 'u1', role } as User);
      const filtro = wheres.find((w) => w.params?.accUid === 'u1')!;
      expect(filtro.sql).not.toContain('organization_members');
    }
  });

  it('el admin ve todo', async () => {
    const { service, wheres } = servicioConQb();
    await service.findByUser({ id: 'a', role: 'admin' } as User);
    expect(wheres.some((w) => w.sql === '(1 = 1)')).toBe(true);
  });
});
