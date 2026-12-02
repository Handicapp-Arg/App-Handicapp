import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import type { NotificationItem } from '../../../packages/shared/src/notification';

export function useNotifications() {
  return useQuery<NotificationItem[]>({
    queryKey: ['notifications'],
    queryFn: async () => {
      const { data } = await api.get('/notifications');
      return data;
    },
  });
}

export function useUnreadCount() {
  return useQuery<{ count: number }>({
    queryKey: ['notifications', 'unread-count'],
    queryFn: async () => {
      const { data } = await api.get('/notifications/unread-count');
      return data;
    },
    refetchInterval: 30_000,
  });
}

export function useMarkAsRead() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id?: string) => {
      await api.patch('/notifications/read', id ? { id } : {});
    },
    onSuccess: () => {
      // Invalida la lista y el contador ('notifications', 'unread-count') a la vez:
      // el número baja solo acá, nunca por abrir la página.
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

/** Borrar un aviso: sale de la lista y el contador se recalcula. */
export function useRemoveNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/notifications/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}
