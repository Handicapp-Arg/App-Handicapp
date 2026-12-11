import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useToast } from '@/lib/toast-context';
import { getErrorMessage } from '@/lib/errors';
import {
  facturaPagada,
  type Bill as BillBase,
  type BillItem,
  type CuentaCorriente,
  type CuentaResumida,
  type EmisionMasiva,
  type EmisionMasivaDto,
  type PagoFacturaDto,
} from '../../../packages/shared/src/billing';

export {
  CATEGORIAS_FACTURA, facturaPagada,
  type BillItem, type CategoriaFactura, type CuentaCorriente, type CuentaResumida, type EmisionMasiva,
  type EmisionMasivaDto, type MovimientoCuenta, type SaldoCuenta,
} from '../../../packages/shared/src/billing';

export interface Bill extends BillBase {
  horse?: { id: string; name: string };
}

/**
 * Estado que se muestra. Al enviarla la factura impacta directo (el
 * propietario ya no aprueba): `enviada` y `aprobada` son lo mismo para la
 * pantalla. "Pagada" sale de `paid_date`; "Observada" es `disputada`.
 */
export type EstadoFactura = 'borrador' | 'enviada' | 'pagada' | 'observada';

export function estadoFactura(b: Pick<Bill, 'status' | 'paid_date'>): EstadoFactura {
  if (b.status === 'borrador') return 'borrador';
  if (facturaPagada(b)) return 'pagada';
  if (b.status === 'disputada') return 'observada';
  return 'enviada';
}

export const ESTADO_FACTURA: Record<EstadoFactura, { label: string; texto: string }> = {
  borrador: { label: 'Borrador', texto: 'text-label-2' },
  enviada: { label: 'Enviada', texto: 'text-sys-orange-text' },
  pagada: { label: 'Pagada', texto: 'text-sys-green-text' },
  observada: { label: 'Observada', texto: 'text-sys-red-text' },
};

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
export function monthLabel(month: number, year: number) {
  return `${MONTHS[month - 1]} ${year}`;
}

/** Una factura cambia la lista, las cuentas corrientes, el Hoy y el saldo del dueño en la ficha. */
function useRefrescarFacturas() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['bills'] });
    qc.invalidateQueries({ queryKey: ['cuentas-corrientes'] });
    qc.invalidateQueries({ queryKey: ['cuenta-corriente'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['horses'] });
  };
}

export function useBills() {
  return useQuery<Bill[]>({
    queryKey: ['bills'],
    queryFn: async () => (await api.get('/billing')).data,
  });
}

export function useCreateBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async (dto: { horse_id: string; owner_id: string; month: number; year: number; items: Omit<BillItem, 'total'>[]; notes?: string; currency?: 'ARS' | 'USD' }) => {
      const { data } = await api.post('/billing', dto);
      return data as Bill;
    },
    onSuccess: () => {
      refrescar();
      toast.success('Factura creada');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** Emisión masiva: una factura por caballo, a nombre de su dueño y ya enviada. */
export function useEmitirVarias() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async (dto: EmisionMasivaDto) => (await api.post('/billing/bulk', dto)).data as EmisionMasiva,
    onSuccess: () => refrescar(),
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** Enviar: la factura queda emitida y suma a la cuenta del propietario, sin que él la apruebe. */
export function useSendBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.patch(`/billing/${id}/send`);
      return data as Bill;
    },
    onSuccess: () => {
      refrescar();
      toast.success('Factura enviada');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** El propietario observa una factura emitida e impaga. */
export function useDisputeBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      const { data } = await api.patch(`/billing/${id}/dispute`, { reason });
      return data as Bill;
    },
    onSuccess: () => {
      refrescar();
      toast.success('Observación enviada');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** El establecimiento da por resuelta una observación: vuelve a contar como deuda. */
export function useResolveBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async (id: string) => (await api.patch(`/billing/${id}/resolve`)).data as Bill,
    onSuccess: () => {
      refrescar();
      toast.success('Observación resuelta');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** Marca la factura pagada (o desmarca el pago con `paid: false`). */
export function usePayBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ id, ...dto }: { id: string } & PagoFacturaDto) =>
      (await api.patch(`/billing/${id}/pay`, dto)).data as Bill,
    onSuccess: (_data, v) => {
      refrescar();
      toast.success(v.paid === false ? 'Pago desmarcado' : 'Factura marcada como pagada');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

export function useDeleteBill() {
  const refrescar = useRefrescarFacturas();
  const toast = useToast();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/billing/${id}`); },
    onSuccess: () => {
      refrescar();
      toast.success('Factura eliminada');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/* ─── Cuenta corriente (calculada por el backend, solo lectura) ─── */

/** Establecimiento/admin: los propietarios facturados, con su saldo. */
export function useCuentasCorrientes(enabled = true) {
  return useQuery<CuentaResumida[]>({
    queryKey: ['cuentas-corrientes'],
    queryFn: async () => (await api.get('/billing/cuentas-corrientes')).data,
    enabled,
  });
}

/** Movimientos y saldo de un propietario (establecimiento/admin). */
export function useCuentaCorriente(ownerId: string | null) {
  return useQuery<CuentaCorriente>({
    queryKey: ['cuenta-corriente', ownerId],
    queryFn: async () => (await api.get(`/billing/cuenta-corriente/${ownerId}`)).data,
    enabled: !!ownerId,
  });
}
