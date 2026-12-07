import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  puedeUsarLibretaFoto,
  type EstadoIa, type LecturaLibretaFoto, type RegistroPropuesto,
} from '../../packages/shared/src/libreta-foto';
import type { MedicalRecord } from './use-medical';

export {
  nivelConfianza, mismoCaballo, TEXTO_CONFIANZA, BYTES_MAX_FOTO,
  type EstadoIa, type LecturaLibretaFoto, type PropuestaRegistro, type RegistroPropuesto, type NivelConfianza,
} from '../../packages/shared/src/libreta-foto';

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md). Si el backend no tiene la
 * función (sin clave de IA, o una versión vieja sin el endpoint), la consulta
 * devuelve `disponible: false` y la UI la esconde: nunca un error.
 */
export function useEstadoIa(enabled = true) {
  return useQuery<EstadoIa>({
    queryKey: ['ia-estado'],
    queryFn: async () => {
      try {
        return (await api.get('/ia/estado')).data as EstadoIa;
      } catch {
        return { disponible: false };
      }
    },
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** ¿Mostrar "Cargar desde foto" a este usuario? */
export function useLibretaFotoDisponible(): boolean {
  const { user } = useAuth();
  const permitido = puedeUsarLibretaFoto(user?.role);
  const { data } = useEstadoIa(permitido);
  return permitido && !!data?.disponible;
}

export interface FotoElegida {
  uri: string;
  mimeType: string;
}

function archivo(foto: FotoElegida) {
  const ext = foto.mimeType === 'image/png' ? 'png' : foto.mimeType === 'image/webp' ? 'webp' : 'jpg';
  return { uri: foto.uri, name: `libreta.${ext}`, type: foto.mimeType } as unknown as Blob;
}

/** Lee la foto y devuelve propuestas. No guarda nada. */
export function useLeerLibretaFoto(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    // La pantalla muestra su propio error (no el toast global).
    meta: { silencioso: true },
    mutationFn: async (foto: FotoElegida) => {
      const fd = new FormData();
      fd.append('file', archivo(foto));
      const { data } = await api.post(`/horses/${horseId}/medical/foto/leer`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120_000,
      });
      return data as LecturaLibretaFoto;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['ia-estado'] }),
  });
}

/** Crea los registros revisados, con la foto como documento del caballo. */
export function useConfirmarLibretaFoto(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    meta: { silencioso: true },
    mutationFn: async ({ foto, registros }: { foto: FotoElegida; registros: RegistroPropuesto[] }) => {
      const fd = new FormData();
      fd.append('file', archivo(foto));
      fd.append('registros', JSON.stringify(registros));
      const { data } = await api.post(`/horses/${horseId}/medical/foto/confirmar`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60_000,
      });
      return data as { registros: MedicalRecord[]; foto_guardada: boolean };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', horseId] });
      qc.invalidateQueries({ queryKey: ['horses'] });
    },
  });
}
