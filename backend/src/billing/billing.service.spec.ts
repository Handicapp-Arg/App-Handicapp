// expo-server-sdk es ESM y jest no lo transforma: el push no se usa en estas pruebas.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { NotFoundException } from '@nestjs/common';
import { BillingService } from './billing.service';
import { BillStatus } from './bill.entity';
import type { User } from '../auth/user.entity';

/**
 * El borrador es del establecimiento hasta que lo envía: el propietario veía
 * los borradores en su facturación y los sumaba como "Por aprobar".
 */
function servicio(bill?: Record<string, unknown>) {
  const wheres: { sql: string; params?: Record<string, unknown> }[] = [];
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['leftJoinAndSelect', 'orderBy', 'addOrderBy']) qb[m] = jest.fn(() => qb);
  qb.where = jest.fn((sql: string, params?: Record<string, unknown>) => {
    wheres.push({ sql, params });
    return qb;
  });
  qb.andWhere = qb.where;
  qb.getMany = jest.fn(() => Promise.resolve([]));
  const repo = {
    createQueryBuilder: jest.fn(() => qb),
    findOne: jest.fn(() => Promise.resolve(bill ?? null)),
  };
  const service = new BillingService(repo as never, {} as never, {} as never);
  return { service, wheres };
}

describe('BillingService: borradores', () => {
  it('el propietario no recibe borradores en el listado', async () => {
    const { service, wheres } = servicio();
    await service.findByUser({ id: 'p1', role: 'propietario' } as User);
    expect(wheres.some((w) => w.params?.borrador === BillStatus.DRAFT && w.sql.includes('!='))).toBe(true);
  });

  it('el establecimiento sí ve sus borradores', async () => {
    const { service, wheres } = servicio();
    await service.findByUser({ id: 'e1', role: 'establecimiento' } as User);
    expect(wheres.some((w) => w.params?.borrador)).toBe(false);
  });

  it('el propietario no puede abrir el PDF de un borrador', async () => {
    const { service } = servicio({ id: 'b1', establishment_id: 'e1', owner_id: 'p1', status: BillStatus.DRAFT });
    await expect(service.generatePdf('b1', { id: 'p1', role: 'propietario' } as User))
      .rejects.toBeInstanceOf(NotFoundException);
  });
});
