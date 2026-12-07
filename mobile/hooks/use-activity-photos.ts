import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';

export interface ActivityPhoto {
  id: string;
  url: string;
  activity_type: string;
  caption: string | null;
  taken_at: string;
  photographer?: { id: string; name: string };
}

/**
 * Chips de filtro del álbum: Todas / Trabajo / Salud / Potrero.
 *
 * Son etiquetas de cliente y agrupan valores guardados; el valor que viaja al
 * backend sigue siendo el del enum. "Potrero" junta descanso, alimentación y
 * "otro" para que ninguna foto quede fuera de todos los filtros.
 */
export const PHOTO_FILTERS: { key: string; label: string; tipos: string[] | null }[] = [
  { key: 'todas',   label: 'Todas',   tipos: null },
  { key: 'trabajo', label: 'Trabajo', tipos: ['entrenamiento'] },
  { key: 'salud',   label: 'Salud',   tipos: ['veterinario'] },
  { key: 'potrero', label: 'Potrero', tipos: ['descanso', 'alimentacion', 'otro'] },
];

export function useActivityPhotos(horseId: string) {
  return useQuery<ActivityPhoto[]>({
    queryKey: ['activity-photos', horseId],
    queryFn: async () => (await api.get(`/horses/${horseId}/activity-photos`)).data,
    enabled: !!horseId,
  });
}

export function useUploadActivityPhoto(horseId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ uri, activity_type, caption }: { uri: string; activity_type: string; caption?: string }) => {
      const formData = new FormData();
      formData.append('photo', { uri, name: 'activity.jpg', type: 'image/jpeg' } as unknown as Blob);
      formData.append('activity_type', activity_type);
      if (caption) formData.append('caption', caption);
      const { data } = await api.post(`/horses/${horseId}/activity-photos`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data as ActivityPhoto;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['activity-photos', horseId] }),
  });
}
