import type { ThemeColors } from '../../lib/theme';
import type { OrgPlan, OrgStatus, SuperAdminOrg } from '../../hooks/use-superadmin';

/** Nombres comerciales de los planes de organización (paridad con PLAN_LABELS). */
export const PLAN_ORG_LABEL: Record<OrgPlan, string> = {
  free: 'Gratis',
  basic: 'Stable Basic',
  pro: 'Stable Pro',
  enterprise: 'Enterprise',
};
export const PLANES_ORG: OrgPlan[] = ['free', 'basic', 'pro', 'enterprise'];

export const ESTADO_ORG_LABEL: Record<OrgStatus, string> = {
  active: 'Activa',
  trial: 'Prueba',
  suspended: 'Suspendida',
};

/** Color del punto de estado (sistema) y del texto (legible). */
export function colorEstadoOrg(c: ThemeColors, s: OrgStatus): { punto: string; texto: string } {
  if (s === 'active') return { punto: c.sys.green, texto: c.success };
  if (s === 'trial') return { punto: c.sys.orange, texto: c.warning };
  return { punto: c.sys.red, texto: c.danger };
}

export function orgVencida(o: SuperAdminOrg): boolean {
  return !!o.plan_expires_at && new Date(o.plan_expires_at) < new Date();
}

/** Rótulos de los destinatarios del catálogo de planes. */
export const ROL_PLAN_LABEL: Record<string, string> = {
  propietario: 'Propietario',
  veterinario: 'Veterinario',
  establecimiento: 'Establecimiento',
  haras: 'Haras',
};

export const FEATURE_LABEL: Record<string, string> = {
  whatsapp: 'WhatsApp',
  libreta_digital: 'Libreta digital',
  reportes: 'Reportes',
  reproductivo: 'Módulo reproductivo',
};
