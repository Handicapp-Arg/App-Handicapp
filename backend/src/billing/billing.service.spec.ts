// expo-server-sdk es ESM y jest no lo transforma: el push no se usa en estas pruebas.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { BillingService } from './billing.service';
import { BillStatus } from './bill.entity';
import { armarCuenta, conceptoFactura } from './cuenta-corriente';
import { diaEnZona } from '../common/fechas';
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

/** Servicio con una factura en memoria, avisos espiados y un `manager` configurable. */
function conFactura(bill: Record<string, unknown> | null, caballos: Record<string, unknown>[] = []) {
  const guardadas: Record<string, unknown>[] = [];
  const manager = {
    query: jest.fn((sql: string) => {
      if (sql.includes('FROM horses h')) return Promise.resolve(caballos);
      if (sql.includes('FROM users')) return Promise.resolve([{ id: 'p1', name: 'María', email: 'm@x.com', phone: '11' }]);
      return Promise.resolve([]);
    }),
    save: jest.fn((_e: unknown, filas: Record<string, unknown>[]) => {
      const out = filas.map((f, i) => ({ id: `b${i + 1}`, ...f }));
      guardadas.push(...out);
      return Promise.resolve(out);
    }),
  };
  const transaction = jest.fn((cb: (m: unknown) => unknown): unknown => cb(manager));
  Object.assign(manager, { transaction });
  const repo = {
    findOne: jest.fn(() => Promise.resolve(bill ? { ...bill } : null)),
    find: jest.fn((): Promise<Record<string, unknown>[]> => Promise.resolve([])),
    save: jest.fn((b: Record<string, unknown>) => Promise.resolve(b)),
    create: jest.fn((b: Record<string, unknown>) => b),
    manager,
  };
  const notifications = {
    createMany: jest.fn((ns: Record<string, unknown>[]) => Promise.resolve(ns.map((n, i) => ({ id: `n${i}`, ...n })))),
  };
  const gateway = { sendToUser: jest.fn() };
  const service = new BillingService(repo as never, notifications as never, gateway as never);
  return { service, repo, manager, notifications, gateway, guardadas };
}

const est = { id: 'e1', role: 'establecimiento', name: 'Haras' } as User;
const dueno = { id: 'p1', role: 'propietario', name: 'María' } as User;
const factura = (extra: Record<string, unknown> = {}) => ({
  id: 'b1', horse_id: 'h1', horse: { name: 'Malbec' }, establishment_id: 'e1', owner_id: 'p1',
  month: 12, year: 2026, items: [{ description: 'Pensión', quantity: 1, unit_price: 100, total: 100 }],
  total: 100, currency: 'ARS', status: BillStatus.DRAFT, paid_date: null, created_at: new Date('2026-12-01T15:00:00Z'),
  ...extra,
});

describe('BillingService: enviar impacta directo', () => {
  it('al enviarla queda aprobada, sin acción del propietario, y le avisa', async () => {
    const { service, notifications } = conFactura(factura());
    const b = await service.send('b1', est);
    expect(b.status).toBe(BillStatus.APPROVED);
    expect(b.sent_at).toBeInstanceOf(Date);
    expect(notifications.createMany).toHaveBeenCalledWith([expect.objectContaining({ recipient_id: 'p1', ref_id: 'b1' })]);
  });

  it('el propietario la puede observar después (aprobada → disputada), con motivo', async () => {
    const { service } = conFactura(factura({ status: BillStatus.APPROVED }));
    const b = await service.dispute('b1', ' No corresponde ', dueno);
    expect(b.status).toBe(BillStatus.DISPUTED);
    expect(b.dispute_reason).toBe('No corresponde');
    await expect(conFactura(factura({ status: BillStatus.APPROVED })).service.dispute('b1', '  ', dueno))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('no se observa un borrador ni una factura pagada', async () => {
    await expect(conFactura(factura()).service.dispute('b1', 'x', dueno)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      conFactura(factura({ status: BillStatus.APPROVED, paid_date: '2026-12-05' })).service.dispute('b1', 'x', dueno),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('aprobar (apps viejas) no rompe: una aprobada vuelve igual, una enviada vieja se aprueba', async () => {
    const ya = await conFactura(factura({ status: BillStatus.APPROVED })).service.approve('b1', dueno);
    expect(ya.status).toBe(BillStatus.APPROVED);
    const vieja = await conFactura(factura({ status: BillStatus.SENT })).service.approve('b1', dueno);
    expect(vieja.status).toBe(BillStatus.APPROVED);
  });

  it('el establecimiento resuelve una observación', async () => {
    const b = await conFactura(factura({ status: BillStatus.DISPUTED })).service.resolve('b1', est);
    expect(b.status).toBe(BillStatus.APPROVED);
    await expect(conFactura(factura({ status: BillStatus.DISPUTED })).service.resolve('b1', dueno))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('BillingService: pagos', () => {
  it('el establecimiento la marca pagada con fecha (hoy por defecto)', async () => {
    const b = await conFactura(factura({ status: BillStatus.APPROVED })).service.pay('b1', {}, est);
    expect(b.paid_date).toBe(diaEnZona(new Date()));
    expect(b.paid_by).toBe('e1');
    const conFecha = await conFactura(factura({ status: BillStatus.APPROVED }))
      .service.pay('b1', { paid_date: '2026-12-03', note: 'Transferencia' }, est);
    expect(conFecha).toMatchObject({ paid_date: '2026-12-03', payment_note: 'Transferencia' });
  });

  it('pagar una observada la da por resuelta; desmarcar el pago la deja impaga', async () => {
    const b = await conFactura(factura({ status: BillStatus.DISPUTED })).service.pay('b1', {}, est);
    expect(b.status).toBe(BillStatus.APPROVED);
    const sin = await conFactura(factura({ status: BillStatus.APPROVED, paid_date: '2026-12-03', paid_by: 'e1' }))
      .service.pay('b1', { paid: false }, est);
    expect(sin).toMatchObject({ paid_date: null, paid_by: null });
  });

  it('el propietario no marca pagos; un borrador no se paga; no hay pagos a futuro', async () => {
    await expect(conFactura(factura({ status: BillStatus.APPROVED })).service.pay('b1', {}, dueno))
      .rejects.toBeInstanceOf(ForbiddenException);
    await expect(conFactura(factura()).service.pay('b1', {}, est)).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      conFactura(factura({ status: BillStatus.APPROVED })).service.pay('b1', { paid_date: '2999-01-01' }, est),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('BillingService: emisión masiva', () => {
  const caballos = [
    { id: 'h1', name: 'Malbec', owner_id: 'p1' },
    { id: 'h2', name: 'Bruma', owner_id: 'p1' },
    { id: 'h3', name: 'Tordillo', owner_id: 'p2' },
    { id: 'h4', name: 'Padrillo propio', owner_id: 'e1' },
  ];
  const dto = { concept: 'Herrado', category: 'herradero' as const, amount: 15000, date: '2026-12-10', all_horses: true };

  it('una factura por caballo, a su dueño, ya enviada; los propios del establecimiento se omiten', async () => {
    const { service, guardadas, notifications } = conFactura(null, caballos);
    const r = await service.createBulk(dto, est);

    expect(r.creadas).toHaveLength(3);
    expect(r.total).toBe(45000);
    expect(r.omitidos).toEqual([expect.objectContaining({ horse_id: 'h4' })]);
    expect(guardadas.map((b) => [b.horse_id, b.owner_id])).toEqual([['h1', 'p1'], ['h2', 'p1'], ['h3', 'p2']]);
    for (const b of guardadas) {
      expect(b).toMatchObject({
        establishment_id: 'e1', status: BillStatus.APPROVED, total: 15000, currency: 'ARS',
        concept: 'Herrado', category: 'herradero', issue_date: '2026-12-10', month: 12, year: 2026,
        batch_id: r.batch_id,
      });
      expect(b.sent_at).toBeInstanceOf(Date);
    }
    // Un aviso por propietario, no por caballo.
    const avisos = notifications.createMany.mock.calls[0][0];
    expect(avisos.map((a) => a.recipient_id).sort()).toEqual(['p1', 'p2']);
  });

  it('con lista: si un caballo no es del establecimiento, no se emite ninguna', async () => {
    const { service, guardadas } = conFactura(null, [caballos[0]]);
    await expect(
      service.createBulk({ ...dto, all_horses: false, horse_ids: ['h1', 'ajeno'] }, est),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(guardadas).toHaveLength(0);
  });

  it('pide caballos o "todos"; y solo factura el establecimiento o el admin', async () => {
    await expect(conFactura(null, caballos).service.createBulk({ ...dto, all_horses: false }, est))
      .rejects.toBeInstanceOf(BadRequestException);
    for (const role of ['propietario', 'veterinario', 'encargado', 'jinete', 'peon']) {
      await expect(conFactura(null, caballos).service.createBulk(dto, { id: 'x', role } as User))
        .rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});

describe('cuenta corriente', () => {
  const bills = [
    factura({ id: 'b1', status: BillStatus.APPROVED, total: '100.00', issue_date: '2026-12-01' }),
    factura({ id: 'b2', status: BillStatus.APPROVED, total: '250.50', issue_date: '2026-11-01', paid_date: '2026-11-10' }),
    factura({ id: 'b3', status: BillStatus.DISPUTED, total: 40, issue_date: '2026-12-02' }),
    factura({ id: 'b4', status: BillStatus.SENT, total: 60, issue_date: '2026-10-01' }),
    factura({ id: 'b5', status: BillStatus.DRAFT, total: 999 }),
    factura({ id: 'b6', status: BillStatus.APPROVED, total: 30, currency: 'USD', issue_date: '2026-12-03' }),
  ];

  it('saldo por moneda: debe = facturado - pagado - observado; los borradores no existen', () => {
    const c = armarCuenta(bills as never);
    expect(c.saldos).toEqual([
      { currency: 'ARS', facturado: 450.5, pagado: 250.5, observado: 40, debe: 160 },
      { currency: 'USD', facturado: 30, pagado: 0, observado: 0, debe: 30 },
    ]);
    expect(c.al_dia).toBe(false);
  });

  it('movimientos: una factura por emisión y un pago por factura pagada, del más nuevo al más viejo', () => {
    const c = armarCuenta(bills as never);
    expect(c.movimientos.map((m) => m.id)).toEqual([
      'b6:factura', 'b3:factura', 'b1:factura', 'b2:pago', 'b2:factura', 'b4:factura',
    ]);
    expect(c.movimientos.find((m) => m.id === 'b2:pago')).toMatchObject({
      tipo: 'pago', fecha: '2026-11-10', monto: 250.5, pagada: true, horse_name: 'Malbec',
    });
    expect(c.movimientos.find((m) => m.id === 'b3:factura')).toMatchObject({ observada: true, pagada: false });
  });

  it('todo pagado (o sin facturas) = al día', () => {
    expect(armarCuenta([]).al_dia).toBe(true);
    expect(armarCuenta([factura({ status: BillStatus.APPROVED, paid_date: '2026-12-02' })] as never))
      .toMatchObject({ al_dia: true, saldos: [{ currency: 'ARS', facturado: 100, pagado: 100, observado: 0, debe: 0 }] });
  });

  it('concepto: el cargado, o el que sale de los ítems', () => {
    expect(conceptoFactura({ concept: ' Herrado ', items: [], month: 1, year: 2026 })).toBe('Herrado');
    expect(conceptoFactura({ concept: null, items: [{ description: 'Pensión' }, { description: 'Vet' }], month: 1, year: 2026 }))
      .toBe('Pensión y 1 más');
    expect(conceptoFactura({ concept: null, items: [], month: 3, year: 2026 })).toBe('Factura de marzo 2026');
  });

  it('el propietario ve solo la suya; veterinario, encargado, jinete y peón, ninguna', async () => {
    const { service } = conFactura(null);
    await expect(service.cuentaCorriente('otro', dueno)).rejects.toBeInstanceOf(ForbiddenException);
    for (const role of ['veterinario', 'encargado', 'jinete', 'peon']) {
      const u = { id: 'x', role } as User;
      await expect(service.cuentaCorriente('p1', u)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.cuentasCorrientes(u)).rejects.toBeInstanceOf(ForbiddenException);
      // El listado de facturas les llega vacío.
      await expect(servicio().service.findByUser(u)).resolves.toEqual([]);
    }
  });

  it('el establecimiento ve la de un propietario con él: solo sus facturas, con contacto y saldo', async () => {
    const { service, repo } = conFactura(null);
    repo.find.mockResolvedValue([bills[0], bills[1]]);
    const c = await service.cuentaCorriente('p1', est);
    expect(repo.find.mock.calls[0]).toEqual([expect.objectContaining({
      where: expect.objectContaining({ owner_id: 'p1', establishment_id: 'e1' }),
    })]);
    expect(c.owner).toEqual({ id: 'p1', name: 'María', email: 'm@x.com', phone: '11' });
    expect(c.saldos).toEqual([{ currency: 'ARS', facturado: 350.5, pagado: 250.5, observado: 0, debe: 100 }]);
    expect(c.al_dia).toBe(false);
  });

  it('sin facturas y sin caballos de ese propietario en el establecimiento: 403', async () => {
    const { service } = conFactura(null, []);
    await expect(service.cuentaCorriente('p9', est)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
