import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useToast } from '@/lib/toast-context';
import { getErrorMessage } from '@/lib/errors';
import { parcheDeCorreccion, soloCamposDelTipo, type AuditoriaMedica, type ResultadoAnalisis } from '../../../packages/shared/src/auditoria-medica';

export {
  lineasDeAuditoria, horaCorta, TITULO_ACCION_MEDICA, RESULTADOS_ANALISIS, ETIQUETA_RESULTADO,
  type AuditoriaMedica, type ResultadoAnalisis,
} from '../../../packages/shared/src/auditoria-medica';

export interface MedicalRecord {
  id: string;
  horse_id: string;
  type: 'vacuna' | 'desparasitacion' | 'analisis' | 'tratamiento' | 'sanidad';
  name: string;
  date: string;
  next_due: string | null;
  brand: string | null;
  batch: string | null;
  /** Solo análisis. Registros viejos vienen sin estos campos. */
  laboratory?: string | null;
  protocol_number?: string | null;
  result?: ResultadoAnalisis | null;
  notes: string | null;
  recorded_by: string | null;
  recorder?: { id: string; name: string; role: string; vet_license_number?: string | null } | null;
  /** Anulado: queda en el historial, tachado, y no cuenta para la libreta. */
  voided_at?: string | null;
  voided_by?: string | null;
  voider?: { id: string; name: string } | null;
  void_reason?: string | null;
  /** 'foto': lo leyó la app de una foto y lo confirmó quien lo cargó. */
  source?: 'manual' | 'foto';
  /** La foto del documento de donde salió (documentos del caballo). */
  document?: { id: string; name: string; url: string } | null;
}

/** `GET /horses/:horseId/medical/permisos`: lo que este usuario puede hacer con el historial médico. */
export interface PermisosMedicos {
  /** Puede cargar registros (a mano o por foto). */
  puede_cargar_medico: boolean;
  /** El caballo tiene al menos un veterinario asignado. */
  tiene_veterinario: boolean;
  /** Ids de los registros que puede corregir o anular. */
  editables: string[];
}

/**
 * Permisos médicos del caballo. La regla la resuelve el backend (admin, todo;
 * veterinario y establecimiento, lo suyo; propietario, solo sin veterinario
 * asignado; encargado, jinete y peón, nada). Si falla, no se ofrece nada.
 */
export function usePermisosMedicos(horseId: string) {
  return useQuery<PermisosMedicos>({
    queryKey: ['medical-permisos', horseId],
    queryFn: async () => (await api.get(`/horses/${horseId}/medical/permisos`)).data,
    enabled: !!horseId,
    retry: false,
  });
}

/** ¿Puede corregir o anular este registro? Solo los que el backend marcó como editables y siguen vigentes. */
export function puedeAnularRegistro(
  permisos: Pick<PermisosMedicos, 'editables'> | null | undefined,
  rec: Pick<MedicalRecord, 'id' | 'voided_at'>,
): boolean {
  if (!permisos || rec.voided_at) return false;
  return permisos.editables.includes(rec.id);
}

export interface CreateMedicalRecordDto {
  type: MedicalRecord['type'];
  name: string;
  date: string;
  next_due?: string;
  brand?: string;
  batch?: string;
  laboratory?: string;
  protocol_number?: string;
  result?: ResultadoAnalisis;
  notes?: string;
}

/** El formulario de carga, completado con un registro existente (para corregirlo). */
export function formDesdeRegistro(rec: MedicalRecord): CreateMedicalRecordDto {
  return {
    type: rec.type,
    name: rec.name,
    date: rec.date.slice(0, 10),
    next_due: rec.next_due?.slice(0, 10) ?? undefined,
    brand: rec.brand ?? undefined,
    batch: rec.batch ?? undefined,
    laboratory: rec.laboratory ?? undefined,
    protocol_number: rec.protocol_number ?? undefined,
    result: rec.result ?? undefined,
    notes: rec.notes ?? undefined,
  };
}

export function useMedicalRecords(horseId: string) {
  return useQuery<MedicalRecord[]>({
    queryKey: ['medical', horseId],
    queryFn: async () => {
      const { data } = await api.get(`/horses/${horseId}/medical`);
      return data;
    },
    enabled: !!horseId,
  });
}

export function useAddMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (dto: CreateMedicalRecordDto) => {
      const { data } = await api.post(`/horses/${horseId}/medical`, soloCamposDelTipo(dto));
      return data as MedicalRecord;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-permisos', horseId] });
      toast.success('Registro sanitario agregado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** Anula un registro con motivo (no lo borra). */
export function useAnularMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) => {
      const { data } = await api.post(`/horses/${horseId}/medical/${id}/anular`, { motivo });
      return data as MedicalRecord;
    },
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-permisos', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, id] });
      queryClient.invalidateQueries({ queryKey: ['horses'] });
      toast.success('Registro anulado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/**
 * Corrige un registro (PATCH). Manda solo lo que cambió; el backend deja la
 * corrección en la auditoría con quién, cuándo y valor anterior → nuevo.
 */
export function useCorregirMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ original, form }: { original: MedicalRecord; form: CreateMedicalRecordDto }) => {
      const parche = parcheDeCorreccion(original, soloCamposDelTipo({ ...form }));
      if (Object.keys(parche).length === 0) return original;
      const { data } = await api.patch(`/horses/${horseId}/medical/${original.id}`, parche);
      return data as MedicalRecord;
    },
    onSuccess: (_data, { original }) => {
      queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-permisos', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, original.id] });
      queryClient.invalidateQueries({ queryKey: ['horses'] });
      toast.success('Registro corregido');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

/** Historial de cambios de un registro: alta, correcciones y anulación. */
export function useAuditoriaMedica(horseId: string, recordId: string | null | undefined) {
  return useQuery<AuditoriaMedica[]>({
    queryKey: ['medical-auditoria', horseId, recordId],
    queryFn: async () => {
      const { data } = await api.get(`/horses/${horseId}/medical/${recordId}/auditoria`);
      return data;
    },
    enabled: !!horseId && !!recordId,
  });
}

export function useDownloadMedicalPdf(horseId: string, horseName: string) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const download = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/horses/${horseId}/medical/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      const safeName = horseName.replace(/[^a-zA-Z0-9]/g, '_');
      a.href = url;
      a.download = `libreta-sanitaria-${safeName}.pdf`;
      a.click();
      // Revocar enseguida corta la descarga en Safari y Firefox.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      // Un 403 (plan o matrícula) antes no mostraba nada.
      toast.error(await mensajeDeBlob(err, 'No se pudo descargar el PDF'));
    } finally {
      setLoading(false);
    }
  };

  return { download, loading };
}

export function useDownloadHealthCertificate(horseId: string, horseName: string) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  const download = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/horses/${horseId}/medical/health-certificate`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      const safeName = horseName.replace(/[^a-zA-Z0-9]/g, '_');
      a.href = url;
      a.download = `certificado-sanitario-${safeName}.pdf`;
      a.click();
      // Revocar enseguida corta la descarga en Safari y Firefox.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      // Un 403 (plan o matrícula) antes no mostraba nada.
      toast.error(await mensajeDeBlob(err, 'No se pudo descargar el PDF'));
    } finally {
      setLoading(false);
    }
  };

  return { download, loading };
}

/** Con `responseType: 'blob'` el error del servidor llega como Blob: se lee el mensaje. */
async function mensajeDeBlob(err: unknown, fallback: string): Promise<string> {
  const data = (err as { response?: { data?: unknown } })?.response?.data;
  if (data instanceof Blob) {
    try {
      const json = JSON.parse(await data.text()) as { message?: string | string[] };
      const m = Array.isArray(json.message) ? json.message[0] : json.message;
      if (m) return m;
    } catch { /* no era JSON */ }
  }
  return getErrorMessage(err, fallback);
}
