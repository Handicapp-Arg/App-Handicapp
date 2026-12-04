import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';

export type PlanFeature = 'whatsapp' | 'libreta_digital' | 'reportes' | 'reproductivo';
export type PlanRoleTarget = 'propietario' | 'veterinario' | 'establecimiento' | 'haras';

export interface PlanStatus {
  plan: string;
  plan_expires_at: string | null;
  horse_count: number;
  horse_limit: number | null;
  is_limited: boolean;
  label: string;
  features: string[];
  price_ars: number;
  /**
   * Interruptor COBROS_ACTIVOS del backend. Apagado (v1) no hay planes a la
   * vista: ni Mi plan, ni precios, ni límites, ni checkout.
   */
  cobros_activos: boolean;
}

export interface Plan {
  id: string;
  role_target: PlanRoleTarget;
  tier_key: string;
  name: string;
  tier: number;
  price_ars: number;
  horse_limit: number | null;
  staff_limit: number | null;
  features: string[];
  active: boolean;
}

export function usePlanStatus() {
  return useQuery<PlanStatus>({
    queryKey: ['plan-status'],
    queryFn: async () => (await api.get('/plans/status')).data,
    staleTime: 60_000,
  });
}

/**
 * ¿Se muestra algo de planes y cobros? Solo si el backend lo prendió. Mientras
 * carga (o si falla) devuelve false: ante la duda, no se ve nada de planes.
 */
export function useCobrosActivos(): boolean {
  const { data } = usePlanStatus();
  return data?.cobros_activos === true;
}

export function usePlanCatalog() {
  return useQuery<Plan[]>({
    queryKey: ['plan-catalog'],
    queryFn: async () => (await api.get('/plans/catalog')).data,
    staleTime: 5 * 60_000,
  });
}

export interface UpdatePlanBody {
  name?: string;
  price_ars?: number;
  horse_limit?: number | null;
  staff_limit?: number | null;
  features?: string[];
  active?: boolean;
}

export function useUpdatePlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: UpdatePlanBody & { id: string }) =>
      (await api.patch('/plans/catalog/' + id, body)).data as Plan,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['plan-catalog'] });
      queryClient.invalidateQueries({ queryKey: ['plan-status'] });
    },
  });
}

export interface SubscribeResult {
  init_point: string;
  preapproval_id: string;
}

/**
 * Inicia una suscripción de MercadoPago para el plan indicado.
 * En onSuccess NO invalidamos nada: el caller redirige el navegador a `init_point`.
 */
export function useSubscribe() {
  return useMutation<SubscribeResult, unknown, { plan_id: string }>({
    mutationFn: async ({ plan_id }) =>
      (await api.post('/payments/subscribe', { plan_id })).data,
  });
}
