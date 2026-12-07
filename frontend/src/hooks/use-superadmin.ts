'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import type { OrgPlan } from './use-organizations';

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

export interface SuperAdminOrg {
  id: string;
  name: string;
  plan: OrgPlan;
  status: 'active' | 'suspended' | 'trial';
  plan_expires_at: string | null;
  horse_count: number;
  member_count: number;
  owner: { id: string; name: string; email: string } | null;
  created_at: string;
  monthly_revenue_ars: number;
}

export function useSuperAdminMetrics() {
  return useQuery<SuperAdminMetrics>({
    queryKey: ['superadmin', 'metrics'],
    queryFn: async () => (await api.get('/superadmin/metrics')).data,
    staleTime: 30_000,
  });
}

export function useSuperAdminOrgs(filters?: { search?: string; plan?: string; status?: string }) {
  return useQuery<SuperAdminOrg[]>({
    queryKey: ['superadmin', 'orgs', filters],
    queryFn: async () => (await api.get('/superadmin/organizations', { params: filters })).data,
  });
}

export function useCreateOrgManually() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { name: string; owner_email: string; plan: OrgPlan; months?: number; notes?: string; org_type?: 'caballeriza' | 'haras' }) =>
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

/** Optimistic toggle de status — la fila refleja el cambio antes del round-trip. */
export function useSetOrgStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'active' | 'suspended' | 'trial' }) =>
      (await api.patch(`/superadmin/organizations/${id}/status`, { status })).data,
    onMutate: async ({ id, status }) => {
      // Captura todas las queries de orgs (variadas por filtros) para hacer rollback.
      const queries = qc.getQueriesData<SuperAdminOrg[]>({ queryKey: ['superadmin', 'orgs'] });
      for (const [key, data] of queries) {
        if (!data) continue;
        qc.setQueryData<SuperAdminOrg[]>(
          key,
          data.map((o) => (o.id === id ? { ...o, status } : o)),
        );
      }
      return { snapshots: queries };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      for (const [key, data] of ctx.snapshots) {
        qc.setQueryData(key, data);
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

// ─── Matrículas de veterinarios ───

export interface VetLicense {
  id: string;
  name: string;
  email: string;
  vet_license_number: string | null;
  vet_province: string | null;
  vet_license_url: string | null;
}

export function useVetLicenses() {
  return useQuery<VetLicense[]>({
    queryKey: ['superadmin', 'licenses'],
    queryFn: async () => (await api.get('/superadmin/licenses')).data,
  });
}

// ─── Cruce asistido contra SENASA ───

/** El backend ya no lee el mail que devuelve SENASA: nombre, CUIT y provincia alcanzan. */
export interface SenasaMatch {
  name: string;
  cuit?: string;
  province?: string;
}

export interface SenasaConstancia {
  name: string;
  cuit?: string;
  dni?: string;
  province?: string;
  locality?: string;
}

export type SenasaConstanciaResult =
  | { available: true; found: boolean; matches: SenasaConstancia[]; query: string; source_url: string }
  | { available: false; manual_url: string; hint: string; query: string };

/** Constancia de acreditación por DNI (best-effort, a pedido). */
export function useSenasaConstancia(userId: string | null) {
  return useMutation({
    mutationFn: async (dni: string) =>
      (await api.get(`/superadmin/licenses/${userId}/senasa-constancia`, { params: { dni } })).data as SenasaConstanciaResult,
  });
}

export type SenasaCheckResult =
  | {
      available: true;
      found: boolean;
      matches: SenasaMatch[];
      truncated: boolean;
      query: string;
      source_url: string;
    }
  | { available: false; manual_url: string; hint: string; query: string };

/**
 * Consulta on-demand (enabled=false) el registro público de SENASA para un vet.
 * Es orientativo: nunca rompe el panel. Disparar con `refetch()`.
 */
export function useSenasaCheck(userId: string | null) {
  return useQuery<SenasaCheckResult>({
    queryKey: ['superadmin', 'senasa-check', userId],
    queryFn: async () => (await api.get(`/superadmin/licenses/${userId}/senasa-check`)).data,
    enabled: false,
    staleTime: 60_000,
    retry: false,
  });
}

export function useSetLicenseStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, status }: { userId: string; status: 'approved' | 'rejected' }) =>
      (await api.patch(`/superadmin/licenses/${userId}`, { status })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

/** Optimistic delete — la fila desaparece de la tabla mientras se confirma. */
export function useDeleteOrg() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/superadmin/organizations/${id}`);
    },
    onMutate: async (id) => {
      const queries = qc.getQueriesData<SuperAdminOrg[]>({ queryKey: ['superadmin', 'orgs'] });
      for (const [key, data] of queries) {
        if (!data) continue;
        qc.setQueryData<SuperAdminOrg[]>(key, data.filter((o) => o.id !== id));
      }
      return { snapshots: queries };
    },
    onError: (_err, _vars, ctx) => {
      if (!ctx) return;
      for (const [key, data] of ctx.snapshots) {
        qc.setQueryData(key, data);
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['superadmin'] }),
  });
}

/* ─── Usuarios: listado y cambio de rol ─── */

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

export function useSuperAdminUsers(params: { search?: string; role?: string }) {
  return useQuery<{ total: number; usuarios: UsuarioAdmin[] }>({
    queryKey: ['superadmin', 'users', params],
    queryFn: async () => (await api.get('/superadmin/users', { params })).data,
    placeholderData: (prev) => prev,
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
