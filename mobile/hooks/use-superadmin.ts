import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';

export interface SuperAdminMetrics {
  total_organizations: number;
  active_organizations: number;
  total_users: number;
  total_horses: number;
  mrr_ars: number;
  arr_ars: number;
  by_plan: Record<string, number>;
  new_orgs_30d: number;
  suspended_count: number;
  expired_count: number;
  avg_horses_per_org: number;
}

export type OrgPlan = 'free' | 'basic' | 'pro' | 'enterprise';
export type OrgStatus = 'active' | 'suspended' | 'trial';

export interface SuperAdminOrg {
  id: string;
  name: string;
  plan: OrgPlan;
  status: OrgStatus;
  plan_expires_at: string | null;
  horse_count: number;
  member_count: number;
  owner: { id: string; name: string; email: string } | null;
  created_at: string;
  monthly_revenue_ars: number;
}

export function useSuperAdminMetrics(enabled = true) {
  return useQuery<SuperAdminMetrics>({
    queryKey: ['superadmin', 'metrics'],
    queryFn: async () => (await api.get('/superadmin/metrics')).data,
    staleTime: 30_000,
    enabled,
  });
}

export function useSuperAdminOrgs(filters?: { search?: string; plan?: string }, enabled = true) {
  return useQuery<SuperAdminOrg[]>({
    queryKey: ['superadmin', 'orgs', filters],
    queryFn: async () => (await api.get('/superadmin/organizations', { params: filters })).data,
    enabled,
  });
}

export function useSetOrgStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrgStatus }) =>
      (await api.patch(`/superadmin/organizations/${id}/status`, { status })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

/* ───────────── Organizaciones: alta, plan y baja ───────────── */

export function useCreateOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { name: string; owner_email: string; plan: OrgPlan; months?: number; notes?: string }) =>
      (await api.post('/superadmin/organizations', dto)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

export function useSetOrgPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, plan, months }: { id: string; plan: OrgPlan; months?: number }) =>
      (await api.patch(`/superadmin/organizations/${id}/plan`, { plan, months })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

export function useDeleteOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/superadmin/organizations/${id}`); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

/* ───────────── Matrículas de veterinarios pendientes ───────────── */

export interface PendingLicense {
  id: string;
  name: string;
  email: string;
  vet_license_number: string | null;
  vet_province: string | null;
  vet_license_url: string | null;
}

export function usePendingLicenses(enabled = true) {
  return useQuery<PendingLicense[]>({
    queryKey: ['superadmin', 'licenses'],
    queryFn: async () => (await api.get('/superadmin/licenses')).data,
    enabled,
  });
}

export function useSetLicenseStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, status }: { userId: string; status: 'approved' | 'rejected' }) =>
      (await api.patch(`/superadmin/licenses/${userId}`, { status })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin', 'licenses'] }),
  });
}

/* ───────────── Catálogo de planes (edición) ─────────────
 * La lectura es `usePlanCatalog` de `hooks/use-plan` (misma queryKey). */

export interface PlanCatalogPatch {
  name?: string;
  price_ars?: number;
  horse_limit?: number | null;
  staff_limit?: number | null;
  features?: string[];
  active?: boolean;
}

export function useUpdatePlanCatalog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: PlanCatalogPatch & { id: string }) =>
      (await api.patch(`/plans/catalog/${id}`, dto)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['plan-catalog'] }),
  });
}

/* ───────────── Usuarios: listado y cambio de rol (mismos endpoints que la web) ───────────── */

export interface UsuarioAdmin {
  id: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
  vet_license_status: string;
  /** Caballerizas donde es dueño o miembro, con su rol adentro. */
  organizaciones: { id: string; name: string; org_type: string; rol_en_org: string }[];
}

export function useSuperAdminUsers(params: { search?: string; role?: string }, enabled = true) {
  return useQuery<{ total: number; usuarios: UsuarioAdmin[] }>({
    queryKey: ['superadmin', 'users', params],
    queryFn: async () => (await api.get('/superadmin/users', { params })).data,
    placeholderData: (prev) => prev,
    enabled,
  });
}

/** Cambia el rol de plataforma (queda en la auditoría y le cierra las sesiones). */
export function useSetUserRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) =>
      (await api.patch<UsuarioAdmin>(`/superadmin/users/${userId}/role`, { role })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

/* ───────────── Catálogos (razas y actividades) ─────────────
 * La lectura es `useCatalogItems` de `hooks/use-catalog` (misma queryKey). */

export function useCreateCatalogItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { type: 'breed' | 'activity'; name: string }) => (await api.post('/catalog-items', dto)).data,
    onSuccess: (_d, { type }) => qc.invalidateQueries({ queryKey: ['catalog-items', type] }),
  });
}

export function useDeleteCatalogItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/catalog-items/${id}`); },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog-items'] }),
  });
}
