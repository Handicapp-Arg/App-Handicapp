import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { rolVe } from '../lib/menu-rol';
import { diaISO } from '../lib/fechas';
import type {
  AccesoReproduccion, Ciclo, FichaReproduccion, NuevoControl, NuevoParto, NuevoPerfil, NuevoServicio,
  PerfilReproductivo, Plantel, ResumenReproduccion, Temporada, TipoPerfil,
} from '../../packages/shared/src';

/**
 * Módulo reproductivo del haras (docs/HARAS.md): todas las consultas de
 * `/reproduccion` con React Query. Todo cuelga de la clave `['reproduccion']`,
 * así cualquier alta refresca el plantel, las fichas y el Hoy de una vez.
 */

const RAIZ = ['reproduccion'] as const;

/** 403/404 no se reintentan: el usuario no ve ese caballo, y no lo va a ver. */
function reintentar(intento: number, err: unknown): boolean {
  const status = (err as { response?: { status?: number } }).response?.status;
  if (status === 403 || status === 404) return false;
  return intento < 2;
}

/** Lo que cambia cuando se carga algo del ciclo: la reproducción, la agenda (controles agendados) y Hoy. */
function invalidarCiclo(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: RAIZ });
  void qc.invalidateQueries({ queryKey: ['agenda'] });
  void qc.invalidateQueries({ queryKey: ['dashboard'] });
}

// ─── Acceso ──────────────────────────────────────────────────────────────────

const NADA: AccesoReproduccion = { ve: false, carga: false, gestiona: false, organizaciones: [] };

/**
 * `GET /reproduccion/acceso`: si el usuario ve la sección, si carga y qué
 * haras administra. Solo se pregunta para los roles que tienen la sección
 * (`lib/menu-rol`: establecimiento y veterinario). Propietario, encargado,
 * admin, jinete y peón no la ven: no se le pide nada a `/reproduccion/*`.
 */
export function useAccesoReproduccion() {
  const { user } = useAuth();
  const habilitado = !!user && rolVe(user.role, 'reproduccion');
  const q = useQuery<AccesoReproduccion>({
    queryKey: [...RAIZ, 'acceso', user?.id],
    queryFn: async () => (await api.get('/reproduccion/acceso')).data,
    enabled: habilitado,
    staleTime: 5 * 60_000,
    retry: reintentar,
  });
  return { ...q, acceso: habilitado ? (q.data ?? null) : NADA };
}

// ─── Lecturas ────────────────────────────────────────────────────────────────

/** El Hoy del haras: servicios de hoy, controles, partos próximos, nacimientos y la temporada. */
export function useResumenReproduccion(enabled = true, orgId?: string) {
  return useQuery<ResumenReproduccion>({
    queryKey: [...RAIZ, 'resumen', orgId ?? null],
    queryFn: async () => (await api.get('/reproduccion/resumen', { params: orgId ? { organization_id: orgId } : {} })).data,
    enabled,
    retry: reintentar,
  });
}

/** Padrillos, yeguas y receptoras visibles, con su estado. */
export function usePlantel(enabled = true, orgId?: string) {
  return useQuery<Plantel>({
    queryKey: [...RAIZ, 'plantel', orgId ?? null],
    queryFn: async () => (await api.get('/reproduccion/plantel', { params: orgId ? { organization_id: orgId } : {} })).data,
    enabled,
    retry: reintentar,
  });
}

/** Ficha reproductiva de un caballo (perfil, estado, ciclos, servicios del padrillo). */
export function useFichaReproduccion(horseId: string | undefined, enabled = true) {
  return useQuery<FichaReproduccion>({
    queryKey: [...RAIZ, 'ficha', horseId],
    queryFn: async () => (await api.get(`/reproduccion/caballos/${horseId}`)).data,
    enabled: !!horseId && enabled,
    retry: reintentar,
  });
}

/** ¿La ficha tiene algo reproductivo para mostrar? (perfil, ciclos o servicios como padrillo). */
export function tieneDatosReproductivos(f: FichaReproduccion | undefined | null): boolean {
  return !!f && (!!f.perfil || f.ciclos.length > 0 || f.servicios_padrillo.length > 0);
}

/** Servicios visibles. Sin fechas, los de la temporada vigente. */
export function useServicios(params: { desde?: string; hasta?: string; estado?: string; organization_id?: string } = {}, enabled = true) {
  return useQuery<{ temporada: Temporada; ciclos: Ciclo[] }>({
    queryKey: [...RAIZ, 'servicios', params],
    queryFn: async () => (await api.get('/reproduccion/servicios', { params })).data,
    enabled,
    retry: reintentar,
  });
}

/**
 * Servicios de los últimos ~14 meses (una gestación dura 11): de acá salen
 * los ciclos abiertos para cargar un control o un parto, aunque el servicio
 * haya sido en la temporada pasada.
 */
export function useServiciosRecientes(enabled = true) {
  const d = new Date();
  d.setDate(d.getDate() - 430);
  return useServicios({ desde: diaISO(d) }, enabled);
}

/** Un ciclo completo. */
export function useServicio(id: string | undefined) {
  return useQuery<Ciclo>({
    queryKey: [...RAIZ, 'servicio', id],
    queryFn: async () => (await api.get(`/reproduccion/servicios/${id}`)).data,
    enabled: !!id,
    retry: reintentar,
  });
}

/** Temporadas cargadas del haras y la vigente. */
export function useTemporadas(orgId: string | undefined) {
  return useQuery<{ vigente: Temporada; cargadas: { id: string; name: string; start_date: string; end_date: string }[] }>({
    queryKey: [...RAIZ, 'temporadas', orgId],
    queryFn: async () => (await api.get(`/reproduccion/organizaciones/${orgId}/temporadas`)).data,
    enabled: !!orgId,
    retry: reintentar,
  });
}

// ─── Servicios, controles y partos ───────────────────────────────────────────

export function useCrearServicio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: NuevoServicio) => (await api.post('/reproduccion/servicios', dto)).data as Ciclo,
    onSuccess: () => invalidarCiclo(qc),
  });
}

export function useActualizarServicio(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: Partial<Omit<NuevoServicio, 'mare_id'>>) =>
      (await api.patch(`/reproduccion/servicios/${id}`, dto)).data as Ciclo,
    onSuccess: () => invalidarCiclo(qc),
  });
}

export function useBorrarServicio() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/servicios/${id}`); },
    onSuccess: () => invalidarCiclo(qc),
  });
}

export function useCrearControl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ servicioId, ...dto }: NuevoControl & { servicioId: string }) =>
      (await api.post(`/reproduccion/servicios/${servicioId}/controles`, dto)).data as Ciclo,
    onSuccess: () => invalidarCiclo(qc),
  });
}

export function useBorrarControl() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/reproduccion/controles/${id}`)).data as Ciclo,
    onSuccess: () => invalidarCiclo(qc),
  });
}

/**
 * Parto. Si nació vivo el backend crea el potrillo (un caballo más, con
 * madre y padre en el pedigrí): se refrescan también Caballos y el pedigrí.
 */
export function useCrearParto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ servicioId, ...dto }: NuevoParto & { servicioId: string }) =>
      (await api.post(`/reproduccion/servicios/${servicioId}/parto`, dto)).data as Ciclo,
    onSuccess: () => {
      invalidarCiclo(qc);
      void qc.invalidateQueries({ queryKey: ['horses'] });
      void qc.invalidateQueries({ queryKey: ['pedigree'] });
      void qc.invalidateQueries({ queryKey: ['pedigree-tree'] });
      void qc.invalidateQueries({ queryKey: ['plan-status'] });
    },
  });
}

export function useBorrarParto() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await api.delete(`/reproduccion/partos/${id}`)).data as Ciclo,
    onSuccess: () => invalidarCiclo(qc),
  });
}

export type TipoCertificable = 'servicio' | 'control' | 'parto';

const RUTA_CERTIFICAR: Record<TipoCertificable, string> = {
  servicio: 'servicios',
  control: 'controles',
  parto: 'partos',
};

/** Certificar un servicio, control o parto (veterinario con matrícula aprobada). */
export function useCertificar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ tipo, id }: { tipo: TipoCertificable; id: string }) =>
      (await api.post(`/reproduccion/${RUTA_CERTIFICAR[tipo]}/${id}/certificar`)).data as Ciclo,
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}

// ─── Plantel ─────────────────────────────────────────────────────────────────

export function useAgregarAlPlantel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: NuevoPerfil) => (await api.post('/reproduccion/plantel', dto)).data as PerfilReproductivo,
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}

export function useActualizarPerfil() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }: Partial<Omit<NuevoPerfil, 'horse_id'>> & { id: string; kind?: TipoPerfil }) =>
      (await api.patch(`/reproduccion/plantel/${id}`, dto)).data as PerfilReproductivo,
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}

export function useQuitarDelPlantel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/plantel/${id}`); },
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}

// ─── Temporadas ──────────────────────────────────────────────────────────────

export function useGuardarTemporada(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (dto: { name: string; start_date: string; end_date: string }) =>
      (await api.put(`/reproduccion/organizaciones/${orgId}/temporadas`, dto)).data,
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}

export function useBorrarTemporada(orgId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/reproduccion/organizaciones/${orgId}/temporadas/${id}`); },
    onSuccess: () => void qc.invalidateQueries({ queryKey: RAIZ }),
  });
}
