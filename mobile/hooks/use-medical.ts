import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api, { getToken } from '../lib/api';
import { parcheDeCorreccion, soloCamposDelTipo, type AuditoriaMedica, type ResultadoAnalisis } from '../../packages/shared/src/auditoria-medica';

export {
  lineasDeAuditoria, horaCorta, TITULO_ACCION_MEDICA, RESULTADOS_ANALISIS, ETIQUETA_RESULTADO,
  type AuditoriaMedica, type ResultadoAnalisis,
} from '../../packages/shared/src/auditoria-medica';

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

/** Lo que hace falta del caballo para decidir los permisos sanitarios. */
export type CaballoParaPermisoMedico = {
  owner_id: string;
  /** Lo resuelve el backend; si viene, manda sobre el cálculo del cliente. */
  puede_cargar_medico?: boolean | null;
};

/**
 * LA regla de quién carga en el historial médico de un caballo (Agregar,
 * Certificar, Cargar desde foto). Fuente única en el móvil:
 *
 * - Si el servidor manda `puede_cargar_medico` en el caballo, se usa eso.
 * - Veterinario, establecimiento y admin: cargan.
 * - Propietario: solo si el caballo NO tiene veterinario asignado. Con un
 *   veterinario, la libreta la lleva él y el dueño la lee.
 * - Encargado, jinete y peón: solo lectura.
 *
 * `vetsAsignados` = cuántos veterinarios tiene el caballo (`useHorseVets`).
 * Sin ese dato todavía (cargando), el propietario queda en lectura.
 */
export function puedeCargarMedico(
  user: { id: string; role: string } | null | undefined,
  horse: CaballoParaPermisoMedico | null | undefined,
  vetsAsignados: number | null | undefined,
): boolean {
  if (!user || !horse) return false;
  if (typeof horse.puede_cargar_medico === 'boolean') return horse.puede_cargar_medico;
  switch (user.role) {
    case 'admin':
    case 'veterinario':
    case 'establecimiento':
      return true;
    case 'propietario':
      return vetsAsignados === 0;
    default:
      return false;
  }
}

/**
 * Quién puede corregir o anular un registro:
 * - Admin: cualquiera.
 * - Veterinario y establecimiento: solo lo que cargaron ellos.
 * - Propietario: si puede cargar (caballo sin veterinario), lo suyo y, siendo
 *   el dueño, cualquiera. Con veterinario asignado, nada.
 * - Encargado, jinete y peón: nunca.
 *
 * `puedeCargar` es el resultado de `puedeCargarMedico` para ese caballo.
 */
export function puedeAnularRegistro(
  user: { id: string; role: string } | null | undefined,
  horse: CaballoParaPermisoMedico,
  rec: Pick<MedicalRecord, 'recorded_by' | 'voided_at'>,
  puedeCargar: boolean,
): boolean {
  if (!user || rec.voided_at) return false;
  if (user.role === 'admin') return true;
  if (!puedeCargar) return false;
  if (user.role === 'veterinario' || user.role === 'establecimiento') return rec.recorded_by === user.id;
  if (user.role === 'propietario') return horse.owner_id === user.id || rec.recorded_by === user.id;
  return false;
}

/**
 * Permisos sanitarios del usuario sobre un caballo, listos para la pantalla.
 * `listo` avisa cuándo ya se puede confiar en `puedeCargar` (para no echar a
 * nadie de una pantalla mientras cargan los veterinarios del caballo).
 */
export function usePermisosMedicos(
  user: { id: string; role: string } | null | undefined,
  horse: CaballoParaPermisoMedico | null | undefined,
) {
  const horseId = (horse as { id?: string } | null | undefined)?.id ?? '';
  const delServidor = typeof horse?.puede_cargar_medico === 'boolean';
  // Solo el propietario depende de los veterinarios asignados.
  const hacenFaltaVets = !delServidor && user?.role === 'propietario';
  const { data: vets } = useQuery<{ id: string }[]>({
    queryKey: ['horses', horseId, 'vets'],
    queryFn: async () => (await api.get(`/horses/${horseId}/vets`)).data,
    enabled: !!horseId && hacenFaltaVets,
  });
  const puedeCargar = puedeCargarMedico(user, horse, vets ? vets.length : null);
  return {
    puedeCargar,
    listo: !!user && !!horse && (!hacenFaltaVets || !!vets),
    puedeModificar: (rec: Pick<MedicalRecord, 'recorded_by' | 'voided_at'>) =>
      !!horse && puedeAnularRegistro(user, horse, rec, puedeCargar),
  };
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

export const MEDICAL_TYPE_LABELS: Record<string, string> = {
  vacuna: 'Vacuna',
  desparasitacion: 'Desparasitación',
  analisis: 'Análisis',
  tratamiento: 'Tratamiento',
  sanidad: 'Sanidad',
};

/**
 * La libreta (enfermedades, vigencias, semáforo) vive en `packages/shared` y
 * es la misma que usa el backend para el listado. Se reexporta desde acá para
 * que las pantallas sigan importando todo lo médico de un solo lugar.
 */
export {
  SANITARY_DISEASES, healthStatusFromNextDue, resolverLibreta, resumenLibreta,
  type HealthStatus, type FilaLibreta, type ResumenSanitario,
} from '../../packages/shared/src/sanidad';

export function useMedicalRecords(horseId: string) {
  return useQuery<MedicalRecord[]>({
    queryKey: ['medical', horseId],
    queryFn: async () => (await api.get(`/horses/${horseId}/medical`)).data,
    enabled: !!horseId,
  });
}

/**
 * Tras cargar, corregir o anular: el historial del caballo y todo lo que
 * muestra el semáforo de la libreta (listado y ficha de caballos, Hoy). Sin
 * esto el aviso de "vencida" quedaba hasta recargar.
 */
function invalidarSanidad(queryClient: ReturnType<typeof useQueryClient>, horseId: string) {
  queryClient.invalidateQueries({ queryKey: ['medical', horseId] });
  queryClient.invalidateQueries({ queryKey: ['horses'] });
  queryClient.invalidateQueries({ queryKey: ['dashboard'] });
}

export function useAddMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (dto: CreateMedicalRecordDto) =>
      (await api.post(`/horses/${horseId}/medical`, soloCamposDelTipo(dto))).data as MedicalRecord,
    onSuccess: () => invalidarSanidad(queryClient, horseId),
  });
}

/** Anula un registro con motivo (no lo borra). */
export function useAnularMedicalRecord(horseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, motivo }: { id: string; motivo: string }) =>
      (await api.post(`/horses/${horseId}/medical/${id}/anular`, { motivo })).data as MedicalRecord,
    onSuccess: (_data, { id }) => {
      invalidarSanidad(queryClient, horseId);
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, id] });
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
      const parche = parcheDeCorreccion(original, soloCamposDelTipo({ ...form }));
      if (Object.keys(parche).length === 0) return original;
      return (await api.patch(`/horses/${horseId}/medical/${original.id}`, parche)).data as MedicalRecord;
    },
    onSuccess: (_data, { original }) => {
      invalidarSanidad(queryClient, horseId);
      queryClient.invalidateQueries({ queryKey: ['medical-auditoria', horseId, original.id] });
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
