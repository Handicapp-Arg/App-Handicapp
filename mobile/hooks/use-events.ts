import { useState, useCallback, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../lib/api';
import type { Event } from '../../packages/shared/src';
import { Wheat, Syringe, Hammer, Activity, Truck, Package, type LucideIcon } from 'lucide-react-native';

/**
 * Categorías de gasto que ofrece el alta de evento, desde los dos lados
 * (`eventos/nuevo` y `caballos/[id]/evento-nuevo`). Antes cada pantalla tenía
 * su copia "espejo" y había que acordarse de tocar las dos.
 *
 * Son seis y no siete para que la grilla de tres cierre en dos filas parejas;
 * "Mantenimiento" se sacó porque se superponía con "Otros". El valor sigue
 * existiendo en el backend, así que los gastos viejos se siguen viendo con su
 * nombre en Finanzas.
 */
export const EXPENSE_CATEGORIES: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'alimentacion',  label: 'Alimento',      Icon: Wheat },
  { value: 'veterinario',   label: 'Veterinario',   Icon: Syringe },
  { value: 'herradero',     label: 'Herradero',     Icon: Hammer },
  { value: 'entrenamiento', label: 'Entrenamiento', Icon: Activity },
  { value: 'transporte',    label: 'Transporte',    Icon: Truck },
  { value: 'otros',         label: 'Otros',         Icon: Package },
];

const PAGE_SIZE = 20;

interface EventsPage {
  data: Event[];
  total: number;
  page: number;
  limit: number;
}

export function useAllEvents(params?: { type?: string; horse_id?: string }) {
  const [page, setPage] = useState(1);
  const [allItems, setAllItems] = useState<Event[]>([]);
  const qc = useQueryClient();

  const buildUrl = (p: number) => {
    const qs = new URLSearchParams();
    if (params?.type) qs.set('type', params.type);
    if (params?.horse_id) qs.set('horse_id', params.horse_id);
    qs.set('page', String(p));
    qs.set('limit', String(PAGE_SIZE));
    return '/events/all?' + qs.toString();
  };

  const query = useQuery<EventsPage>({
    queryKey: ['events', 'all', params, page],
    queryFn: async () => {
      const { data } = await api.get(buildUrl(page));
      return data;
    },
    staleTime: 15_000,
  });

  /**
   * Acumular páginas en un efecto para no llamar setState durante el render.
   *
   * La página 1 REEMPLAZA en lugar de sumar. Antes solo sumaba, así que al
   * cambiar de filtro los eventos del filtro anterior seguían en la lista y
   * parecía que el filtro no hacía nada: los nuevos se agregaban abajo, fuera
   * de la pantalla. Funcionaba solo si quien usa el hook se acordaba de
   * remontar el componente entero, que es una trampa esperando a la próxima
   * pantalla que lo use.
   */
  useEffect(() => {
    if (!query.data) return;
    const pagina = query.data.data;
    setAllItems((prev) => {
      if (page === 1) return pagina;
      const existentes = new Set(prev.map((e) => e.id));
      const nuevos = pagina.filter((e) => !existentes.has(e.id));
      return nuevos.length > 0 ? [...prev, ...nuevos] : prev;
    });
  }, [query.data, page]);

  // Cambió el filtro: se vuelve a la primera página, sin depender de que el
  // componente se remonte. NO se vacía la lista acá: la página 1 del filtro
  // nuevo la reemplaza al llegar (efecto de arriba). Vaciarla dejaba la
  // pantalla en "Sin eventos" cuando el dato nuevo ya estaba en caché (mismo
  // objeto → el efecto de arriba no vuelve a correr), y también al volver a
  // la pantalla con datos guardados: este efecto corre al montar.
  const filtro = JSON.stringify(params ?? {});
  const filtroPrevio = useRef(filtro);
  useEffect(() => {
    if (filtroPrevio.current === filtro) return;
    filtroPrevio.current = filtro;
    setPage(1);
  }, [filtro]);

  const hasMore = query.data ? allItems.length < query.data.total : true;

  const loadMore = useCallback(() => {
    if (!query.isFetching && hasMore) setPage((p) => p + 1);
  }, [query.isFetching, hasMore]);

  const reset = useCallback(() => {
    setPage(1);
    setAllItems([]);
  }, []);

  return {
    events: allItems,
    // Página 1 sin dato todavía = filtro nuevo cargando: esqueleto, no la lista
    // del filtro anterior.
    isLoading: query.isLoading && (allItems.length === 0 || page === 1),
    isError: query.isError,
    isFetchingMore: query.isFetching && allItems.length > 0,
    hasMore,
    loadMore,
    reset,
    // Tirar para refrescar: vuelve a la página 1 y la pide de nuevo SIN vaciar
    // la lista (antes se vaciaba y, si el servidor devolvía lo mismo, quedaba
    // el estado vacío en pantalla). La página 1 reemplaza lo acumulado.
    refetch: () => {
      setPage(1);
      return qc.invalidateQueries({ queryKey: ['events', 'all'] });
    },
    total: query.data?.total ?? 0,
  };
}

export function useEventsByHorse(horseId: string) {
  return useQuery<Event[]>({
    queryKey: ['events', horseId],
    queryFn: async () => (await api.get(`/events/horse/${horseId}`)).data,
    enabled: !!horseId,
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      type: string; description: string; date: string; horse_id: string;
      /** "HH:MM". Opcional en el backend, pero el formulario la manda siempre. */
      event_time?: string;
      amount?: string; expense_category?: string; currency?: string; photoUris?: string[];
    }) => {
      const { photoUris, ...fields } = payload;
      if (photoUris && photoUris.length > 0) {
        const formData = new FormData();
        Object.entries(fields).forEach(([k, v]) => { if (v !== undefined) formData.append(k, v as string); });
        photoUris.forEach((uri, i) => {
          const ext = uri.split('.').pop()?.toLowerCase() ?? 'jpg';
          const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
          formData.append('photos', { uri, name: `photo_${i}.${ext}`, type: mime } as unknown as Blob);
        });
        const { data } = await api.post('/events', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        return data as Event;
      }
      const { data } = await api.post('/events', fields);
      return data as Event;
    },
    onSuccess: () => {
      // Un evento aparece en Eventos, en la actividad de Inicio y en la ficha.
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['horse'] });
      void qc.invalidateQueries({ queryKey: ['activity-photos'] });
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/events/${id}`),
    onSuccess: () => {
      // Un evento aparece en Eventos, en la actividad de Inicio y en la ficha.
      void qc.invalidateQueries({ queryKey: ['events'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['horse'] });
      void qc.invalidateQueries({ queryKey: ['activity-photos'] });
    },
  });
}
