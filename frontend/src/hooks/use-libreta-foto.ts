import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import {
  puedeUsarLibretaFoto, LADO_MAX_FOTO, BYTES_MAX_FOTO,
  type EstadoIa, type LecturaLibretaFoto, type RegistroPropuesto,
} from '../../../packages/shared/src/libreta-foto';
import type { MedicalRecord } from './use-medical';

export {
  nivelConfianza, mismoCaballo, TEXTO_CONFIANZA,
  type PropuestaRegistro, type RegistroPropuesto, type LecturaLibretaFoto, type NivelConfianza,
} from '../../../packages/shared/src/libreta-foto';

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md). Sin clave de IA en el backend,
 * o con un backend viejo sin el endpoint, la función no está y la UI no la
 * muestra: nunca un error.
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

export function useLibretaFotoDisponible(): boolean {
  const { user } = useAuth();
  const permitido = puedeUsarLibretaFoto(user?.role);
  const { data } = useEstadoIa(permitido);
  return permitido && !!data?.disponible;
}

/**
 * Achica la foto en el navegador antes de subirla: lado mayor 1600 px y JPEG.
 * Una foto de celular de 4-8 MB queda en unos cientos de KB.
 */
export async function reducirFoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    if (file.size > BYTES_MAX_FOTO) throw new Error('La foto pesa demasiado.');
    return file;
  }
  const escala = Math.min(1, LADO_MAX_FOTO / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext('2d');
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.82));
  if (!blob) return file;
  return blob;
}

export function useLeerLibretaFoto(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (foto: Blob) => {
      const fd = new FormData();
      fd.append('file', foto, 'libreta.jpg');
      const { data } = await api.post(`/horses/${horseId}/medical/foto/leer`, fd, { timeout: 120_000 });
      return data as LecturaLibretaFoto;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['ia-estado'] }),
  });
}

export function useConfirmarLibretaFoto(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ foto, registros }: { foto: Blob; registros: RegistroPropuesto[] }) => {
      const fd = new FormData();
      fd.append('file', foto, 'libreta.jpg');
      fd.append('registros', JSON.stringify(registros));
      const { data } = await api.post(`/horses/${horseId}/medical/foto/confirmar`, fd, { timeout: 60_000 });
      return data as { registros: MedicalRecord[]; foto_guardada: boolean };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', horseId] });
      qc.invalidateQueries({ queryKey: ['medical-permisos', horseId] });
      qc.invalidateQueries({ queryKey: ['horses'] });
      qc.invalidateQueries({ queryKey: ['horses', horseId, 'documents'] });
    },
  });
}
