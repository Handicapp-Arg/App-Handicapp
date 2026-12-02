import { useQuery } from '@tanstack/react-query';
import api from '../lib/api';

/**
 * Establecimiento donde puede estar parado un caballo. No es un ítem de
 * catálogo: es un USUARIO con rol `establecimiento`, por eso vive en su propio
 * hook y no en `use-catalog.ts` ni en `use-horses.ts`.
 */
export interface Establecimiento {
  id: string;
  name: string;
}

export function useEstablecimientos() {
  return useQuery<Establecimiento[]>({
    queryKey: ['establecimientos'],
    queryFn: async () => (await api.get('/auth/users?role=establecimiento')).data,
  });
}
