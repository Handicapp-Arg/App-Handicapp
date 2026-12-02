import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { useToast } from '@/lib/toast-context';
import { getErrorMessage } from '@/lib/errors';

export interface ServiceAppointment {
  id: string;
  horse_id: string;
  horse?: { id: string; name: string };
  type: string;
  title: string;
  scheduled_at: string;
  notes: string | null;
  /** Quién atiende (texto libre). Los turnos viejos lo traen en null. */
  professional?: string | null;
  /** Horas de anticipación del aviso. null = no avisar. */
  remind_hours_before?: number | null;
  completed: boolean;
  created_at: string;
}

/** Cuerpo que aceptan el alta y la edición (la edición, todo opcional). */
export type AppointmentInput = {
  horse_id: string;
  type: string;
  title: string;
  scheduled_at: string;
  notes?: string | null;
  professional?: string | null;
  remind_hours_before?: number | null;
};

/**
 * Opciones de aviso previo. Son las MISMAS que ofrece el móvil
 * (`mobile/hooks/use-agenda.ts`): si se agrega una acá hay que agregarla allá.
 * `horas: null` es "no avisar" explícito: el backend lo guarda como NULL y el
 * cron lo saltea. Vive en el hook, al lado del tipo, para que el alta y la
 * edición ofrezcan exactamente las mismas opciones.
 */
export const AVISOS: { label: string; horas: number | null }[] = [
  { label: '1 hora antes', horas: 1 },
  { label: '3 horas antes', horas: 3 },
  { label: 'El día anterior', horas: 24 },
  { label: 'No avisar', horas: null },
];

/** Default del backend: si el turno no trae nada, avisa el día anterior. */
export const AVISO_DEFAULT = 24;

const TYPE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  veterinario:    { label: 'Veterinario',    color: 'text-red-700',    bg: 'bg-red-50' },
  herrador:       { label: 'Herrador',       color: 'text-amber-700',  bg: 'bg-amber-50' },
  competencia:    { label: 'Competencia',    color: 'text-blue-700',   bg: 'bg-blue-50' },
  desparasitacion:{ label: 'Desparasitación',color: 'text-green-700',  bg: 'bg-green-50' },
  vacuna:         { label: 'Vacuna',         color: 'text-purple-700', bg: 'bg-purple-50' },
  entrenamiento:  { label: 'Entrenamiento',  color: 'text-yellow-700', bg: 'bg-yellow-50' },
  otro:           { label: 'Otro',           color: 'text-gray-700',   bg: 'bg-gray-100' },
};

export { TYPE_LABELS as APPOINTMENT_TYPES };

export function useAgenda(upcoming?: boolean) {
  return useQuery<ServiceAppointment[]>({
    queryKey: ['agenda', { upcoming }],
    queryFn: async () => {
      const url = upcoming ? '/agenda?upcoming=true' : '/agenda';
      return (await api.get(url)).data;
    },
  });
}

export function useAgendaByHorse(horseId: string) {
  return useQuery<ServiceAppointment[]>({
    queryKey: ['agenda', 'horse', horseId],
    queryFn: async () => (await api.get(`/agenda/horse/${horseId}`)).data,
    enabled: !!horseId,
  });
}

export function useCreateAppointment() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (dto: AppointmentInput) => {
      const { data } = await api.post('/agenda', dto);
      return data as ServiceAppointment;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agenda'] });
      toast.success('Turno agendado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

export function useUpdateAppointment() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async ({ id, ...dto }: Partial<AppointmentInput> & { id: string }) => {
      const { data } = await api.patch(`/agenda/${id}`, dto);
      return data as ServiceAppointment;
    },
    // Invalidar el prefijo alcanza: tumba las listas (`['agenda', {upcoming}]`)
    // y la del caballo (`['agenda', 'horse', id]`).
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agenda'] });
      toast.success('Turno actualizado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

export function useCompleteAppointment() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.patch(`/agenda/${id}/complete`);
      return data as ServiceAppointment;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agenda'] });
      toast.success('Turno completado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}

export function useDeleteAppointment() {
  const qc = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: async (id: string) => { await api.delete(`/agenda/${id}`); },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agenda'] });
      toast.success('Turno eliminado');
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  });
}
