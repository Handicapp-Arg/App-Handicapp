import type { EntityManager } from 'typeorm';
import { diaEnZona } from '../common/fechas';
import { BillStatus } from './bill.entity';

/**
 * Cuenta corriente de un propietario: se CALCULA a partir de las facturas, no
 * se guarda. Cada factura enviada es un movimiento "factura" (suma a lo que
 * debe) y, si el establecimiento la marcó pagada, también un movimiento "pago".
 *
 * Los borradores no existen para la cuenta. Una factura observada (disputada)
 * y sin pagar no se cuenta como deuda: va aparte, en `observado`, hasta que el
 * establecimiento la resuelve o la marca pagada.
 */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export interface FacturaCuenta {
  id: string;
  horse_id: string;
  horse?: { name?: string | null } | null;
  establishment_id: string;
  establishment?: { name?: string | null } | null;
  owner_id: string;
  month: number;
  year: number;
  items?: { description: string }[] | null;
  total: number | string;
  currency: 'ARS' | 'USD';
  status: BillStatus;
  concept?: string | null;
  category?: string | null;
  issue_date?: string | null;
  paid_date?: string | null;
  payment_note?: string | null;
  created_at: Date | string;
}

export interface MovimientoCuenta {
  /** Único en la lista: `<bill_id>:factura` o `<bill_id>:pago`. */
  id: string;
  bill_id: string;
  tipo: 'factura' | 'pago';
  /** YYYY-MM-DD. */
  fecha: string;
  concepto: string;
  category: string | null;
  horse_id: string;
  horse_name: string | null;
  establishment_id: string;
  establishment_name: string | null;
  /** Siempre positivo: una factura suma a la deuda, un pago la resta. */
  monto: number;
  currency: 'ARS' | 'USD';
  /** Estado de la factura de este movimiento. */
  status: BillStatus;
  pagada: boolean;
  observada: boolean;
}

export interface SaldoCuenta {
  currency: 'ARS' | 'USD';
  /** Todo lo facturado (enviado). */
  facturado: number;
  pagado: number;
  /** Observado por el propietario y sin pagar: no cuenta como deuda. */
  observado: number;
  /** Lo que debe hoy: facturado - pagado - observado. */
  debe: number;
}

export interface ResumenCuenta {
  /** No debe nada en ninguna moneda. */
  al_dia: boolean;
  saldos: SaldoCuenta[];
}

export interface CuentaCorriente extends ResumenCuenta {
  owner: { id: string; name: string | null; email: string | null; phone: string | null };
  movimientos: MovimientoCuenta[];
}

const redondear = (n: number) => Math.round(n * 100) / 100;

/** Fecha de la factura: la cargada o, en las anteriores, el día en que se creó (hora AR). */
export function fechaFactura(b: Pick<FacturaCuenta, 'issue_date' | 'created_at'>): string {
  return b.issue_date ?? diaEnZona(new Date(b.created_at));
}

export function conceptoFactura(b: Pick<FacturaCuenta, 'concept' | 'items' | 'month' | 'year'>): string {
  if (b.concept?.trim()) return b.concept.trim();
  const items = b.items ?? [];
  if (items.length === 1) return items[0].description;
  if (items.length > 1) return `${items[0].description} y ${items.length - 1} más`;
  return `Factura de ${MESES[b.month - 1] ?? ''} ${b.year}`.replace('  ', ' ');
}

/** Saldos y movimientos (los más nuevos primero) de un conjunto de facturas. */
export function armarCuenta(facturas: FacturaCuenta[]): ResumenCuenta & { movimientos: MovimientoCuenta[] } {
  const saldos = new Map<string, SaldoCuenta>();
  const movimientos: MovimientoCuenta[] = [];

  for (const b of facturas) {
    if (b.status === BillStatus.DRAFT) continue;
    const monto = Number(b.total) || 0;
    const pagada = b.paid_date != null;
    const observada = b.status === BillStatus.DISPUTED;

    let s = saldos.get(b.currency);
    if (!s) {
      s = { currency: b.currency, facturado: 0, pagado: 0, observado: 0, debe: 0 };
      saldos.set(b.currency, s);
    }
    s.facturado += monto;
    if (pagada) s.pagado += monto;
    else if (observada) s.observado += monto;

    const base = {
      bill_id: b.id,
      concepto: conceptoFactura(b),
      category: b.category ?? null,
      horse_id: b.horse_id,
      horse_name: b.horse?.name ?? null,
      establishment_id: b.establishment_id,
      establishment_name: b.establishment?.name ?? null,
      monto,
      currency: b.currency,
      status: b.status,
      pagada,
      observada,
    };
    movimientos.push({ ...base, id: `${b.id}:factura`, tipo: 'factura', fecha: fechaFactura(b) });
    if (pagada) movimientos.push({ ...base, id: `${b.id}:pago`, tipo: 'pago', fecha: b.paid_date as string });
  }

  const lista = [...saldos.values()]
    .map((s) => ({
      currency: s.currency,
      facturado: redondear(s.facturado),
      pagado: redondear(s.pagado),
      observado: redondear(s.observado),
      debe: redondear(s.facturado - s.pagado - s.observado),
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency));

  // Mismo día: primero el pago (es lo último que pasó).
  movimientos.sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || (a.tipo === b.tipo ? 0 : a.tipo === 'pago' ? -1 : 1),
  );

  return { al_dia: lista.every((s) => s.debe <= 0), saldos: lista, movimientos };
}

/**
 * Saldo resumido de un propietario, en una consulta (para la ficha del
 * caballo). `establishmentId` lo acota a lo que le facturó ese establecimiento.
 */
export async function saldoResumido(
  manager: EntityManager,
  ownerId: string,
  establishmentId: string | null,
): Promise<ResumenCuenta> {
  const filas: { currency: 'ARS' | 'USD'; facturado: string; pagado: string; observado: string }[] =
    await manager.query(
      `SELECT currency,
              COALESCE(SUM(total), 0)::text AS facturado,
              COALESCE(SUM(total) FILTER (WHERE paid_date IS NOT NULL), 0)::text AS pagado,
              COALESCE(SUM(total) FILTER (WHERE paid_date IS NULL AND status = 'disputada'), 0)::text AS observado
         FROM bills
        WHERE owner_id = $1
          AND status <> 'borrador'
          AND ($2::uuid IS NULL OR establishment_id = $2)
        GROUP BY currency
        ORDER BY currency`,
      [ownerId, establishmentId],
    );
  const saldos = filas.map((f) => {
    const facturado = Number(f.facturado);
    const pagado = Number(f.pagado);
    const observado = Number(f.observado);
    return {
      currency: f.currency,
      facturado: redondear(facturado),
      pagado: redondear(pagado),
      observado: redondear(observado),
      debe: redondear(facturado - pagado - observado),
    };
  });
  return { al_dia: saldos.every((s) => s.debe <= 0), saldos };
}
