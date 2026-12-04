import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api, { getToken } from '../lib/api';
import { parcheDeCorreccion, type AuditoriaMedica } from '../../packages/shared/src/auditoria-medica';

export { lineasDeAuditoria, horaCorta, TITULO_ACCION_MEDICA, type AuditoriaMedica } from '../../packages/shared/src/auditoria-medica';

export interface MedicalRecord {
  id: string;
  horse_id: string;
  type: 'vacuna' | 'desparasitacion' | 'analisis' | 'tratamiento' | 'sanidad';
  name: string;
  date: string;
  next_due: string | null;
  brand: string | null;
  batch: string | null;
  notes: string | null;
  recorded_by: string | null;
  recorder?: { id: string; name: string; role: string; vet_license_number?: string | null } | null;
  /** Anulado: queda en el historial, tachado, y no cuenta para la libreta. */
  voided_at?: string | null;
  voided_by?: string | null;
  voider?: { id: string; name: string } | null;
  void_reason?: string | null;
}

/**
 * Quién puede anular (o corregir) un registro: quien lo cargó, el dueño del
 * caballo o un admin. Jinete y peón nunca. Misma regla que el backend
 * (`puedeModificarRegistro`).
 */
export function puedeAnularRegistro(
  user: { id: string; role: string } | null | undefined,
  horseOwnerId: string,
  rec: Pick<MedicalRecord, 'recorded_by' | 'voided_at'>,
): boolean {
  if (!user || rec.voided_at) return false;
  if (user.role === 'jinete' || user.role === 'peon') return false;
  return user.role === 'admin' || horseOwnerId === user.id || rec.recorded_by === user.id;
}

export interface CreateMedicalRecordDto {
  type: MedicalRecord['type'];
  name: string;
  date: string;
  next_due?: string;
  brand?: string;
  batch?: string;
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
    notes: rec.notes ?? undefined,
  };
}

export const MEDICAL_TYPE_LABELS: Record<string, string> = {
  vacuna: 'Vacuna',
  desparasitacion: 'Desparasitación',
  analisis: 'Análisis',
  tratamiento: 'Tratamiento',
  sanidad: 'Sanidad',
};

// Colores por tipo desde el theme (funcionan en claro y oscuro), no hex fijos.
export const makeMedicalTypeColors = (c: {
  successSoft: string; success: string; warningSoft: string; warning: string;
  infoSoft: string; info: string; dangerSoft: string; danger: string;
  surfaceAlt: string; textMuted: string;
}): Record<string, { bg: string; text: string }> => ({
  vacuna:          { bg: c.successSoft, text: c.success },
  desparasitacion: { bg: c.warningSoft, text: c.warning },
  analisis:        { bg: c.infoSoft,    text: c.info },
  tratamiento:     { bg: c.dangerSoft,  text: c.danger },
  sanidad:         { bg: c.surfaceAlt,  text: c.textMuted },
});

/**
 * La libreta (enfermedades, vigencias, semáforo) vive en `packages/shared` y
 * es la misma que usa el backend para el listado. Se reexporta desde acá para
 * que las pantallas sigan importando todo lo médico de un solo lugar.
 */
export {
  SANITARY_DISEASES, TIPOS_LIBRETA, healthStatusFromNextDue, resolverLibreta, resumenLibreta,
  type HealthStatus, type FilaLibreta, type ResumenSanitario,
} from '../../packages/shared/src/sanidad';

export function useMedicalRecords(horseId: string) {
  return useQuery<MedicalRecord[]>({
    queryKey: ['medical', horseId],
    queryFn: async () => (await api.get(`/horses/${horseId}/medical`)).data,
    enabled: !!horseId,
  });
}

export function useAddMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: CreateMedicalRecordDto) =>
      (await api.post(`/horses/${horseId}/medical`, dto)).data as MedicalRecord,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['medical', horseId] }),
  });
}

/** Anula un registro con motivo (no lo borra). */
export function useAnularMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) =>
      (await api.post(`/horses/${horseId}/medical/${id}/anular`, { motivo })).data as MedicalRecord,
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, id] });
      queryClient.invalidateQueries({ queryKey: ['horses'] });
    },
  });
}

/**
 * Corrige un registro (PATCH). Manda solo lo que cambió; el backend deja la
 * corrección en la auditoría con quién, cuándo y valor anterior → nuevo.
 */
export function useCorregirMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ original, form }: { original: MedicalRecord; form: CreateMedicalRecordDto }) => {
      const parche = parcheDeCorreccion(original, { ...form });
      if (Object.keys(parche).length === 0) return original;
      return (await api.patch(`/horses/${horseId}/medical/${original.id}`, parche)).data as MedicalRecord;
    },
    onSuccess: (_data, { original }) => {
      queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, original.id] });
      queryClient.invalidateQueries({ queryKey: ['horses'] });
    },
  });
}

/** Historial de cambios de un registro: alta, correcciones y anulación. */
export function useAuditoriaMedica(horseId: string, recordId: string | null | undefined) {
  return useQuery<AuditoriaMedica[]>({
    queryKey: ['medical-auditoria', horseId, recordId],
    queryFn: async () => (await api.get(`/horses/${horseId}/medical/${recordId}/auditoria`)).data,
    enabled: !!horseId && !!recordId,
  });
}

export function useDownloadMedicalPdf(horseId: string, horseName: string) {
  const [loading, setLoading] = useState(false);

  const download = async () => {
    setLoading(true);
    try {
      const baseUrl = (api.defaults.baseURL ?? '').replace(/\/$/, '');
      const token = await getToken();
      const url = `${baseUrl}/horses/${horseId}/medical/pdf`;
      const safeName = horseName.replace(/[^a-zA-Z0-9]/g, '_');
      const localUri = `${FileSystem.cacheDirectory}libreta-sanitaria-${safeName}.pdf`;

      const result = await FileSystem.downloadAsync(url, localUri, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (result.status === 200) {
        await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
      } else {
        throw new Error(`PDF download failed with status ${result.status}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return { download, loading };
}

export function useDownloadHealthCertificate(horseId: string, horseName: string) {
  const [loading, setLoading] = useState(false);

  const download = async () => {
    setLoading(true);
    try {
      const baseUrl = (api.defaults.baseURL ?? '').replace(/\/$/, '');
      const token = await getToken();
      const url = `${baseUrl}/horses/${horseId}/medical/health-certificate`;
      const safeName = horseName.replace(/[^a-zA-Z0-9]/g, '_');
      const localUri = `${FileSystem.cacheDirectory}certificado-sanitario-${safeName}.pdf`;

      const result = await FileSystem.downloadAsync(url, localUri, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (result.status === 200) {
        await Sharing.shareAsync(result.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
      } else {
        throw new Error(`Certificate download failed with status ${result.status}`);
      }
    } finally {
      setLoading(false);
    }
  };

  return { download, loading };
}
