'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import type {
  AccesoReproduccion,
  Ciclo,
  FichaReproduccion,
  NuevoControl,
  NuevoParto,
  NuevoPerfil,
  NuevoServicio,
  PerfilReproductivo,
  Plantel,
  ResumenReproduccion,
  Temporada,
  TipoPerfil,
} from '../../../packages/shared/src/reproduccion';

/**
 * Módulo reproductivo del haras (docs/HARAS.md): cliente de `/reproduccion`.
 * Todas las claves cuelgan de ['reproduccion'], así cada carga refresca el
 * plantel, la ficha, el resumen del Hoy y el acceso de una vez.
 */

const RAIZ = ['reproduccion'] as const;

/**
 * Lo que el usuario puede hacer: menú lateral, pestaña de la ficha y acciones
 * de carga. Solo quien gestiona un haras y el veterinario; el resto recibe
 * `ve: false` (y 403 en cualquier otro endpoint de `/reproduccion`).
 */
export function useAccesoReproduccion(enabled = true) {
  return useQuery<AccesoReproduccion>({
    queryKey: [...RAIZ, 'acceso'],
    queryFn: async () => (await api.get('/reproduccion/acceso')).data,
    enabled,
    staleTime: 60_000,
  });
}

export function useResumenReproduccion(orgId?: string | null, enabled = true) {
  return useQuery<ResumenReproduccion>({
    queryKey: [...RAIZ, 'resumen', orgId ?? null],
    queryFn: async () => (await api.get('/reproduccion/resumen', { params: orgId ? { organization_id: orgId } : {} })).data,
    enabled,
  });
}

export function usePlantel(orgId?: string | null, enabled = true) {
  return useQuery<Plantel>({
    queryKey: [...RAIZ, 'plantel', orgId ?? null],
    queryFn: async () => (await api.get('/reproduccion/plantel', { params: orgId ? { organization_id: orgId } : {} })).data,
    enabled,
  });
}

/**
 * Ficha reproductiva de un caballo. Se pide solo si `/reproduccion/acceso`
 * dice que el usuario ve el módulo (`enabled`). Un 403 igual no es un error
 * para la pantalla: la pestaña simplemente no aparece.
 */
export function useFichaReproduccion(horseId: string | null | undefined, enabled = true) {
  return useQuery<FichaReproduccion | null>({
    queryKey: [...RAIZ, 'ficha', horseId],
    queryFn: async () => {
      try {
        return (await api.get(`/reproduccion/caballos/${horseId}`)).data;
      } catch (err) {
        const status = (err as { response?: { status?: number } }).response?.status;
        if (status === 403 || status === 404) return null;
        throw err;
      }
    },
    enabled: !!horseId && enabled,
    retry: false,
  });
}

/**
 * Servicios visibles (por defecto, los de la temporada). La respuesta trae la
 * temporada además de los ciclos (el tipo compartido todavía no la describe).
 */
export function useServicios(filtro: { desde?: string; hasta?: string; estado?: string; organization_id?: string } = {}, enabled = true) {
  return useQuery<{ temporada: Temporada; ciclos: Ciclo[] }>({
    queryKey: [...RAIZ, 'servicios', filtro],
    queryFn: async () => (await api.get('/reproduccion/servicios', { params: filtro })).data,
    enabled,
  });
}

export function useCiclo(id: string | null) {
  return useQuery<Ciclo>({
    queryKey: [...RAIZ, 'servicio', id],
    queryFn: async () => (await api.get(`/reproduccion/servicios/${id}`)).data,
    enabled: !!id,
  });
}

/** Refresca todo lo reproductivo y lo que toca de rebote (agenda, avisos, caballos). */
function useRefrescar() {
  const qc = useQueryClient();
  return (extra: readonly (readonly unknown[])[] = []) => {
    qc.invalidateQueries({ queryKey: RAIZ });
    qc.invalidateQueries({ queryKey: ['agenda'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    for (const k of extra) qc.invalidateQueries({ queryKey: k });
  };
}

// ─── Servicios, controles y partos ──────────────────────────────────────────

export function useCrearServicio() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (dto: NuevoServicio) => (await api.post('/reproduccion/servicios', dto)).data as Ciclo,
    onSuccess: () => refrescar(),
  });
}

export function useBorrarServicio() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/servicios/${id}`); },
    onSuccess: () => refrescar(),
  });
}

export function useCrearControl() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ serviceId, dto }: { serviceId: string; dto: NuevoControl }) =>
      (await api.post(`/reproduccion/servicios/${serviceId}/controles`, dto)).data as Ciclo,
    onSuccess: () => refrescar(),
  });
}

export function useBorrarControl() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/reproduccion/controles/${id}`)).data as Ciclo,
    onSuccess: () => refrescar(),
  });
}

/** Parto: si nació vivo, el backend crea el potrillo (aparece en Caballos con su pedigrí). */
export function useCrearParto() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ serviceId, dto }: { serviceId: string; dto: NuevoParto }) =>
      (await api.post(`/reproduccion/servicios/${serviceId}/parto`, dto)).data as Ciclo,
    onSuccess: () => refrescar([['horses'], ['pedigree'], ['pedigree-tree']]),
  });
}

export function useBorrarParto() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/reproduccion/partos/${id}`)).data as Ciclo,
    onSuccess: () => refrescar(),
  });
}

/** Certificar (veterinario con matrícula aprobada): servicio, control o parto. */
export function useCertificar() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ tipo, id }: { tipo: 'servicio' | 'control' | 'parto'; id: string }) => {
      const ruta = tipo === 'servicio' ? 'servicios' : tipo === 'control' ? 'controles' : 'partos';
      return (await api.post(`/reproduccion/${ruta}/${id}/certificar`)).data as Ciclo;
    },
    onSuccess: () => refrescar(),
  });
}

// ─── Plantel ────────────────────────────────────────────────────────────────

export function useGuardarPerfil() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (dto: NuevoPerfil) => (await api.post('/reproduccion/plantel', dto)).data as PerfilReproductivo,
    onSuccess: () => refrescar(),
  });
}

export function useActualizarPerfil() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async ({ id, dto }: { id: string; dto: Partial<Omit<NuevoPerfil, 'horse_id'>> & { kind?: TipoPerfil } }) =>
      (await api.patch(`/reproduccion/plantel/${id}`, dto)).data as PerfilReproductivo,
    onSuccess: () => refrescar(),
  });
}

export function useQuitarPerfil() {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/plantel/${id}`); },
    onSuccess: () => refrescar(),
  });
}

// ─── Temporadas ─────────────────────────────────────────────────────────────

export interface TemporadaCargada {
  id: string;
  organization_id: string;
  name: string;
  start_date: string;
  end_date: string;
}

export function useTemporadas(orgId: string | null | undefined) {
  return useQuery<{ vigente: Temporada; cargadas: TemporadaCargada[] }>({
    queryKey: [...RAIZ, 'temporadas', orgId],
    queryFn: async () => (await api.get(`/reproduccion/organizaciones/${orgId}/temporadas`)).data,
    enabled: !!orgId,
  });
}

export function useGuardarTemporada(orgId: string | null | undefined) {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (dto: { name: string; start_date: string; end_date: string }) =>
      (await api.put(`/reproduccion/organizaciones/${orgId}/temporadas`, dto)).data as TemporadaCargada,
    onSuccess: () => refrescar(),
  });
}

export function useBorrarTemporada(orgId: string | null | undefined) {
  const refrescar = useRefrescar();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/organizaciones/${orgId}/temporadas/${id}`); },
    onSuccess: () => refrescar(),
  });
}
