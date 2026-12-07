import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import api, { CLIENTE, getToken } from '../lib/api';
import {
  FORMATOS_EXPORT, type FormatoExport, type PaginaAuditoria,
} from '../../packages/shared/src/auditoria';

export {
  tituloEvento, lineasEvento, quienEvento, eventoDestructivo, FORMATOS_EXPORT,
  type EventoAuditoria, type FormatoExport,
} from '../../packages/shared/src/auditoria';

const POR_PAGINA = 50;

/**
 * Registro de auditoría del caballo, de a 50. Lo ven sus propietarios y el
 * admin (el backend responde 403 al resto).
 */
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

/**
 * Exporta la libreta en JSON o CSV (esquema para SENASA) y abre la hoja de
 * compartir de iOS: mail, Archivos, AirDrop.
 */
export function useExportarLibreta(horseId: string, horseName: string) {
  const [cargando, setCargando] = useState<FormatoExport | null>(null);

  const exportar = async (formato: FormatoExport) => {
    const f = FORMATOS_EXPORT.find((x) => x.formato === formato)!;
    setCargando(formato);
    try {
      const baseUrl = (api.defaults.baseURL ?? '').replace(/\/$/, '');
      const token = await getToken();
      const safeName = horseName.replace(/[^a-zA-Z0-9]/g, '_');
      const destino = `${FileSystem.cacheDirectory}libreta-sanitaria-${safeName}.${f.ext}`;
      const r = await FileSystem.downloadAsync(
        `${baseUrl}/horses/${horseId}/libreta-sanitaria/exportacion?formato=${formato}`,
        destino,
        { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'X-HandicApp-Cliente': CLIENTE } },
      );
      if (r.status !== 200) throw new Error(`Exportación falló (${r.status})`);
      await Sharing.shareAsync(r.uri, { mimeType: f.mime });
    } finally {
      setCargando(null);
    }
  };

  return { exportar, cargando };
}
