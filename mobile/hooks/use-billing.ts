import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';

export interface BillItem {
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface Bill {
  id: string;
  horse?: { id: string; name: string };
  month: number;
  year: number;
  items: BillItem[];
  total: number;
  currency: 'ARS' | 'USD';
  status: 'borrador' | 'enviada' | 'aprobada' | 'disputada';
  dispute_reason: string | null;
  notes: string | null;
}

export const STATUS_META: Record<string, { label: string; color: string; bg: string }> = {
  borrador:  { label: 'Borrador',  color: '#6C6C70', bg: 'rgba(118,118,128,0.12)' },
  enviada:   { label: 'Enviada',   color: '#007AFF', bg: 'rgba(0,122,255,0.12)' },
  aprobada:  { label: 'Aprobada',  color: '#248A3D', bg: 'rgba(52,199,89,0.14)' },
  disputada: { label: 'Disputada', color: '#D70015', bg: 'rgba(255,59,48,0.12)' },
};

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
export const monthLabel = (m: number, y: number) => `${MONTHS[m - 1]} ${y}`;

export function useBills() {
  return useQuery<Bill[]>({
    queryKey: ['bills'],
    queryFn: async () => (await api.get('/billing')).data,
  });
}

export function useCreateBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: {
      horse_id: string;
      owner_id: string;
      month: number;
      year: number;
      currency: 'ARS' | 'USD';
      items: Omit<BillItem, 'total'>[];
      notes?: string;
    }) => {
      const { data } = await api.post('/billing', dto);
      return data as Bill;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useSendBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/billing/${id}/send`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useApproveBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.patch(`/billing/${id}/approve`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}

export function useDisputeBill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/billing/${id}/dispute`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bills'] }),
  });
}
