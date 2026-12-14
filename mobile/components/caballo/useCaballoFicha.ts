import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useHorse } from '../../hooks/use-horses';
import type { Horse } from '../../../packages/shared/src';

/**
 * El caballo de la ficha, sin esqueleto al abrirla desde la lista.
 *
 * Mientras llega `/horses/:id`, usa el caballo que ya trajo la lista
 * (`['horses']`): misma foto, mismo nombre, mismos permisos. Así la cabecera
 * aparece de entrada con la foto (ya cacheada por la tarjeta) y no hay salto
 * esqueleto → foto. Cuando llega el detalle completo, lo reemplaza.
 */
export function useCaballoFicha(id: string) {
  const q = useHorse(id);
  const qc = useQueryClient();
  const previo = useMemo(
    () => (q.data ? undefined : qc.getQueryData<Horse[]>(['horses'])?.find((h) => h.id === id)),
    [q.data, qc, id],
  );
  const horse: Horse | undefined = q.data ?? previo;
  return {
    horse,
    isLoading: q.isLoading && !previo,
    isError: q.isError && !horse,
    isRefetching: q.isRefetching,
    refetch: q.refetch,
  };
}
