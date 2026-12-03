import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';
import type { Horse, Event, Hoy, HoyFeedItem } from '../../packages/shared/src';

interface MedicalUpcoming {
  id: string;
  type: string;
  name: string;
  next_due: string;
  horse_id: string;
}

export interface DashboardData {
  role: 'admin' | 'propietario' | 'establecimiento' | 'veterinario';
  horses?: Horse[];
  recent_events?: Event[];
  monthly_spend?: number;
  monthly_events_count?: number;
  spend_by_horse?: { horse_id: string; horse_name: string; total: number }[];
  spend_by_category?: { category: string; total: number }[];
  recent_expenses?: Event[];
  stats?: { propietarios: number; establecimientos: number; caballos: number };
  // Veterinario
  total_horses?: number;
  total_salud_events?: number;
  recent_health_events?: Event[];
  upcoming_medical?: MedicalUpcoming[];
}

export function useDashboard() {
  return useQuery<DashboardData>({
    queryKey: ['dashboard'],
    queryFn: async () => (await api.get('/dashboard')).data,
  });
}

/**
 * Un ítem del feed de supervisión. Es el mismo tipo que manda `GET /dashboard/hoy`
 * en su bloque de Supervisión: una sola forma para que `FilaSupervision` sirva
 * en la pantalla completa y en el bloque de Hoy sin adaptadores.
 */
export type EncargadoFeedItem = HoyFeedItem;

/** Panel de supervisión del encargado: `GET /dashboard` cuando el rol es encargado. */
export interface EncargadoDashboard {
  horses_total: number;
  activity_today: number;
  alerts_count: number;
  feed: EncargadoFeedItem[];
}

export function useEncargadoDashboard(enabled = true) {
  return useQuery<EncargadoDashboard>({
    queryKey: ['dashboard', 'encargado'],
    queryFn: async () => (await api.get('/dashboard')).data,
    enabled,
  });
}

/**
 * Hoy: `GET /dashboard/hoy`, la primera pantalla de la familia de gestión
 * (docs/adr/0001). El backend arma los tres bloques por rol; el móvil solo
 * los dibuja. `staleTime` corto: es un estado del día y se abre muchas veces,
 * pero mostrar lo de hace un minuto al volver a la pestaña es preferible a un
 * parpadeo de esqueleto cada vez.
 */
export function useHoy(enabled = true) {
  return useQuery<Hoy>({
    queryKey: ['dashboard', 'hoy'],
    queryFn: async () => (await api.get('/dashboard/hoy')).data,
    enabled,
    staleTime: 30_000,
  });
}
