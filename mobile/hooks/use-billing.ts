import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import type {
  CategoriaFactura, CuentaCorriente, CuentaResumida, EmisionMasiva, EmisionMasivaDto, PagoFacturaDto,
  ResumenCuenta, SaldoCuenta,
} from '../../packages/shared/src';
import type { ThemeColors } from '../lib/theme';
import { formatMoney } from '../lib/currency';

export type {
  CategoriaFactura, CuentaCorriente, CuentaResumida, EmisionMasiva, EmisionMasivaDto, MovimientoCuenta,
  ResumenCuenta, SaldoCuenta,
} from '../../packages/shared/src';

export interface BillItem {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

/**
 * La factura como llega de `GET /billing`. Lo opcional es lo que sumó el
 * backend en dic-2026 (concepto, categoría, fecha y pago): un servidor anterior
 * no lo manda y la app tiene que seguir andando.
 */
export interface Bill {
  id: string;
  horse?: { id: string; name: string };
  horse_id?: string;
  owner_id?: string;
  establishment_id?: string;
  month: number;
  year: number;
  items: BillItem[];
  total: number;
  currency: 'ARS' | 'USD';
  /** Al enviarla queda `aprobada`; `enviada` solo en las anteriores a dic-2026. */
  status: 'borrador' | 'enviada' | 'aprobada' | 'disputada';
  dispute_reason: string | null;
  notes: string | null;
  concept?: string | null;
  category?: CategoriaFactura | null;
  /** Fecha de la factura (YYYY-MM-DD). */
  issue_date?: string | null;
  /** Fecha en que el establecimiento la marcó pagada. null = impaga. */
  paid_date?: string | null;
  payment_note?: string | null;
  batch_id?: string | null;
}

/* ─── Estado visible: Borrador / Enviada / Pagada / Observada ─── */

export type EstadoFactura = 'borrador' | 'enviada' | 'pagada' | 'observada';

type ConEstado = { status: string; paid_date?: string | null; pagada?: boolean };

/**
 * "Pagada" no es un estado del servidor: es `paid_date` distinto de null. Lo
 * que no es borrador ni observada cuenta como enviada (también las `aprobada`
 * de antes y cualquier estado que no se conozca).
 */
export function estadoFactura(b: ConEstado): EstadoFactura {
  if (b.status === 'borrador') return 'borrador';
  if (b.paid_date != null || b.pagada === true) return 'pagada';
  if (b.status === 'disputada') return 'observada';
  return 'enviada';
}

export const ETIQUETA_ESTADO: Record<EstadoFactura, string> = {
  borrador: 'Borrador',
  enviada: 'Enviada',
  pagada: 'Pagada',
  observada: 'Observada',
};

/** Colores del estado, del theme (claro y oscuro). */
export function colorEstado(e: EstadoFactura, c: ThemeColors): { text: string; bg: string } {
  if (e === 'observada') return { text: c.danger, bg: c.dangerSoft };
  if (e === 'pagada') return { text: c.success, bg: c.successSoft };
  if (e === 'borrador') return { text: c.textMuted, bg: c.surfaceAlt };
  return { text: c.text, bg: c.surfaceAlt };
}

/* ─── Categorías (las mismas del gasto) ─── */

export const CATEGORIAS: readonly { value: CategoriaFactura; label: string }[] = [
  { value: 'alimentacion', label: 'Alimentación' },
  { value: 'veterinario', label: 'Veterinario' },
  { value: 'herradero', label: 'Herradero' },
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
  { value: 'transporte', label: 'Transporte' },
  { value: 'otros', label: 'Otros' },
];

export const labelCategoria = (cat: string | null | undefined): string | undefined =>
  CATEGORIAS.find((x) => x.value === cat)?.label;

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
export const monthLabel = (m: number, y: number) => `${MONTHS[m - 1]} ${y}`;

/** Lo que se lee de la factura en una línea: el concepto o, si no hay, sus ítems. */
export function conceptoDe(b: Pick<Bill, 'concept' | 'items' | 'month' | 'year'>): string {
  if (b.concept?.trim()) return b.concept.trim();
  const items = b.items ?? [];
  if (items.length === 1) return items[0].description;
  if (items.length > 1) return `${items[0].description} y ${items.length - 1} más`;
  return monthLabel(b.month, b.year);
}

/* ─── Saldos ─── */

/** Lo que debe, moneda por moneda: "$15.100" o "$15.100 + US$200". '' si no debe. */
export function textoDebe(saldos: readonly SaldoCuenta[] | null | undefined): string {
  return (saldos ?? [])
    .filter((x) => x.debe > 0)
    .map((x) => formatMoney(x.debe, x.currency))
    .join(' + ');
}

/** "Al día" o "Debe $15.100". */
export function textoEstadoCuenta(r: ResumenCuenta | null | undefined): string {
  if (!r) return '';
  const debe = textoDebe(r.saldos);
  return debe ? `Debe ${debe}` : 'Al día';
}

/* ─── Compatibilidad con el servidor anterior ─── */

/**
 * El endpoint todavía no existe en el servidor (cuenta corriente, pago y cobro
 * a varios llegan con el próximo despliegue): se avisa en vez de fallar.
 */
export function noDisponible(err: unknown): boolean {
  const s = (err as { response?: { status?: number } } | null)?.response?.status;
  return s === 404 || s === 405;
}

export const AVISO_NO_DISPONIBLE = 'Todavía no está disponible. Llega con la próxima actualización.';

/** No se reintenta lo que no existe ni lo que el servidor rechazó por permisos. */
const reintentar = (intentos: number, err: unknown) => {
  const s = (err as { response?: { status?: number } } | null)?.response?.status;
  if (s && s >= 400 && s < 500) return false;
  return intentos < 2;
};

/** Todo lo que cambia cuando se toca una factura: la lista, las cuentas y el saldo de la ficha. */
function refrescar(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: ['bills'] });
  qc.invalidateQueries({ queryKey: ['cuenta-corriente'] });
  qc.invalidateQueries({ queryKey: ['cuentas-corrientes'] });
  qc.invalidateQueries({ queryKey: ['horses'] });
}

/* ─── Facturas ─── */

export function useBills() {
  return useQuery<Bill[]>({
    queryKey: ['bills'],
    queryFn: async () => (await api.get('/billing')).data,
  });
}

export interface CrearFacturaDto {
  horse_id: string;
  owner_id: string;
  month: number;
  year: number;
  currency: 'ARS' | 'USD';
  items: Omit<BillItem, 'total'>[];
  notes?: string;
  concept?: string;
  category?: CategoriaFactura;
  /** Fecha de la factura (YYYY-MM-DD). */
  date?: string;
  /** true = se crea ya enviada. */
  send?: boolean;
}

export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: CrearFacturaDto) => {
      const { data } = await api.post('/billing', dto);
      let bill = data as Bill;
      // Un servidor anterior ignora `send` y devuelve el borrador: se envía aparte.
      if (dto.send && bill.status === 'borrador') {
        bill = (await api.patch(`/billing/${bill.id}/send`)).data as Bill;
      }
      return bill;
    },
    onSuccess: () => refrescar(qc),
  });
}

export function useSendBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/billing/${id}/send`),
    onSuccess: () => refrescar(qc),
  });
}

/** El propietario observa una factura que le enviaron (no aprueba: impacta directo). */
export function useDisputeBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/billing/${id}/dispute`, { reason }),
    onSuccess: () => refrescar(qc),
  });
}

/** El establecimiento marca la factura pagada (o desmarca el pago con `paid: false`). */
export function usePayBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: PagoFacturaDto & { id: string }) =>
      (await api.patch(`/billing/${id}/pay`, dto)).data as Bill,
    onSuccess: () => refrescar(qc),
  });
}

/** El establecimiento da por resuelta una observación: la factura vuelve a contar. */
export function useResolveBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.patch(`/billing/${id}/resolve`)).data as Bill,
    onSuccess: () => refrescar(qc),
  });
}

/** Cobro a varios: una factura por caballo, ya enviada. */
export function useBulkBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: EmisionMasivaDto) => (await api.post('/billing/bulk', dto)).data as EmisionMasiva,
    onSuccess: () => refrescar(qc),
  });
}

/* ─── Cuenta corriente (calculada en el servidor, solo lectura) ─── */

/**
 * La cuenta de un propietario. Sin `ownerId` es la propia (propietario); con
 * `ownerId`, la de ese propietario con el establecimiento (o completa, admin).
 */
export function useCuentaCorriente(ownerId?: string | null, enabled = true) {
  return useQuery<CuentaCorriente>({
    queryKey: ['cuenta-corriente', ownerId ?? 'propia'],
    queryFn: async () =>
      (await api.get(ownerId ? `/billing/cuenta-corriente/${ownerId}` : '/billing/cuenta-corriente')).data,
    enabled,
    retry: reintentar,
  });
}

/** Establecimiento/admin: los propietarios facturados con su saldo (los que más deben, primero). */
export function useCuentasCorrientes(enabled = true) {
  return useQuery<CuentaResumida[]>({
    queryKey: ['cuentas-corrientes'],
    queryFn: async () => (await api.get('/billing/cuentas-corrientes')).data,
    enabled,
    retry: reintentar,
  });
}
