import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { useToast } from '@/lib/toast-context';
import {
  FORMATOS_EXPORT, type FormatoExport, type PaginaAuditoria,
} from '../../../packages/shared/src/auditoria';

export {
  tituloEvento, lineasEvento, quienEvento, eventoDestructivo, FORMATOS_EXPORT,
  type EventoAuditoria, type FormatoExport,
} from '../../../packages/shared/src/auditoria';

const POR_PAGINA = 50;

/** Registro de auditoría del caballo, de a 50 (propietarios y admin). */
export function useAuditoriaCaballo(horseId: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['auditoria', horseId],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      (await api.get<PaginaAuditoria>(`/horses/${horseId}/auditoria`, {
        params: { limit: POR_PAGINA, offset: pageParam },
      })).data,
    getNextPageParam: (ultima, paginas) => {
      const vistos = paginas.reduce((n, p) => n + p.eventos.length, 0);
      return vistos < ultima.total ? vistos : undefined;
    },
    enabled: !!horseId && enabled,
  });
}

/** Descarga la libreta en JSON o CSV (esquema para SENASA). */
export function useExportarLibreta(horseId: string, horseName: string) {
  const [cargando, setCargando] = useState<FormatoExport | null>(null);
  const toast = useToast();

  const exportar = async (formato: FormatoExport) => {
    const f = FORMATOS_EXPORT.find((x) => x.formato === formato)!;
    setCargando(formato);
    try {
      const res = await api.get(`/horses/${horseId}/libreta-sanitaria/exportacion`, {
        params: { formato },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(new Blob([res.data], { type: f.mime }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `libreta-sanitaria-${horseName.replace(/[^a-zA-Z0-9]/g, '_')}.${f.ext}`;
      a.click();
      // Revocar enseguida corta la descarga en Safari y Firefox.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch {
      toast.error('No se pudo exportar la libreta');
    } finally {
      setCargando(null);
    }
  };

  return { exportar, cargando };
}
