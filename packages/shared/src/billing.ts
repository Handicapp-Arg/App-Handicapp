import type { EventCurrency } from './event';

/**
 * Al enviarla, la factura queda `aprobada` (impacta directo, sin que el
 * propietario la apruebe); él puede observarla después (`disputada`).
 * `enviada` solo queda en facturas anteriores a dic-2026 y cuenta como aprobada.
 * "Pagada" no es un estado: es `paid_date` distinto de null.
 */
export type BillStatus = 'borrador' | 'enviada' | 'aprobada' | 'disputada';

export const CATEGORIAS_FACTURA = [
  'alimentacion', 'veterinario', 'herradero', 'entrenamiento', 'mantenimiento', 'transporte', 'otros',
] as const;
export type CategoriaFactura = (typeof CATEGORIAS_FACTURA)[number];

export interface BillItem {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface Bill {
  id: string;
  horse_id: string;
  establishment_id: string;
  owner_id: string;
  month: number;
  year: number;
  items: BillItem[];
  total: number;
  currency: EventCurrency;
  status: BillStatus;
  dispute_reason: string | null;
  notes: string | null;
  /** Concepto en una línea (lo traen las emisiones masivas). */
  concept?: string | null;
  category?: CategoriaFactura | null;
  /** Fecha de la factura (YYYY-MM-DD). null en las anteriores a dic-2026. */
  issue_date?: string | null;
  sent_at?: string | null;
  /** Fecha en que el establecimiento la marcó pagada. null = impaga. */
  paid_date?: string | null;
  paid_by?: string | null;
  payment_note?: string | null;
  /** Emisión masiva a la que pertenece. */
  batch_id?: string | null;
  created_at: string;
  updated_at: string;
}

export function facturaPagada(b: Pick<Bill, 'paid_date'>): boolean {
  return b.paid_date != null;
}

/** Cuerpo de `POST /billing/bulk`. */
export interface EmisionMasivaDto {
  concept: string;
  category?: CategoriaFactura;
  /** Monto POR CABALLO. */
  amount: number;
  /** YYYY-MM-DD. */
  date: string;
  currency?: EventCurrency;
  /** Caballos a facturar (se ignora con `all_horses: true`). */
  horse_ids?: string[];
  /** Todos los caballos del establecimiento con dueño distinto de él. */
  all_horses?: boolean;
  notes?: string;
  /** Solo admin. */
  establishment_id?: string;
}

/** Respuesta de `POST /billing/bulk`. */
export interface EmisionMasiva {
  batch_id: string;
  creadas: Bill[];
  omitidos: { horse_id: string; horse_name: string; motivo: string }[];
  total: number;
  currency: EventCurrency;
}

/** Cuerpo de `PATCH /billing/:id/pay`. */
export interface PagoFacturaDto {
  /** false = desmarcar el pago. Por defecto true. */
  paid?: boolean;
  /** YYYY-MM-DD. Por defecto, hoy. */
  paid_date?: string;
  note?: string;
}

/* ─── Cuenta corriente del propietario (calculada, solo lectura) ─── */

export interface SaldoCuenta {
  currency: EventCurrency;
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

export interface ContactoPropietario {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
}

export interface MovimientoCuenta {
  /** `<bill_id>:factura` o `<bill_id>:pago`. */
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
  /** Siempre positivo: la factura suma a la deuda, el pago la resta. */
  monto: number;
  currency: EventCurrency;
  status: BillStatus;
  pagada: boolean;
  observada: boolean;
}

/** `GET /billing/cuenta-corriente` (propio) y `GET /billing/cuenta-corriente/:ownerId`. */
export interface CuentaCorriente extends ResumenCuenta {
  owner: ContactoPropietario;
  /** Del más nuevo al más viejo. */
  movimientos: MovimientoCuenta[];
}

/** Una fila de `GET /billing/cuentas-corrientes`. */
export interface CuentaResumida extends ResumenCuenta {
  owner: ContactoPropietario;
  facturas: number;
}
