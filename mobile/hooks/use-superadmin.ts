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

/* ───────────── Roles y permisos (mismos endpoints que la web) ───────────── */

export interface RolePermission { id?: string; role: string; resource: string; action: string }
export interface AppRole { id: string; name: string }

export function useAdminPermissions(enabled = true) {
  return useQuery<RolePermission[]>({
    queryKey: ['permissions'],
    queryFn: async () => (await api.get('/permissions')).data,
    enabled,
  });
}

export function useUpdateRolePermissions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { role: string; permissions: { resource: string; action: string }[] }) =>
      (await api.put('/permissions', dto)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['permissions'] }),
  });
}

export function useAdminRoles(enabled = true) {
  return useQuery<AppRole[]>({
    queryKey: ['roles'],
    queryFn: async () => (await api.get('/roles')).data,
    enabled,
  });
}

export function useCreateRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) => (await api.post('/roles', { name })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['roles'] }),
  });
}

export function useDeleteRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/roles/${id}`); },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['roles'] });
      qc.invalidateQueries({ queryKey: ['permissions'] });
    },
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
