import { cn } from '@/lib/cn';
import type { ReactNode } from 'react';

/**
 * Ancho del contenido: UNA sola fuente de verdad.
 *
 * El layout del panel envuelve cada pantalla en un <Container> con el ancho
 * que le toca según su tipo (ver `anchoDeRuta`). Las páginas NO ponen su propio
 * `max-w`/`mx-auto` en la raíz: así todo queda centrado igual y la barra de
 * arriba (avisos, avatar) se alinea con el borde del contenido.
 *
 * - wide (1200): tableros, grillas y calendarios (Hoy, Caballos, Agenda…).
 * - content (960): fichas y listas de lectura (ficha del caballo, Avisos, Perfil…).
 * - narrow (720): formularios de una sola columna.
 */
export type ContainerWidth = 'wide' | 'content' | 'narrow';

const WIDTHS: Record<ContainerWidth, string> = {
  wide: 'max-w-[1200px]',
  content: 'max-w-[960px]',
  narrow: 'max-w-[720px]',
};

/** Rutas que no son tablero/grilla. El resto del panel usa `wide`. */
const RUTAS_CONTENT = ['/caballos/', '/notificaciones', '/perfil', '/organizacion', '/facturacion', '/permisos', '/supervision'];
const RUTAS_NARROW = ['/notificaciones-config'];

export function anchoDeRuta(pathname: string | null): ContainerWidth {
  const p = pathname ?? '';
  if (RUTAS_NARROW.some((r) => p === r || p.startsWith(`${r}/`))) return 'narrow';
  if (RUTAS_CONTENT.some((r) => (r.endsWith('/') ? p.startsWith(r) : p === r || p.startsWith(`${r}/`)))) return 'content';
  return 'wide';
}

export function Container({
  width = 'content',
  className,
  children,
}: {
  width?: ContainerWidth;
  className?: string;
  children: ReactNode;
}) {
  return <div className={cn('mx-auto w-full', WIDTHS[width], className)}>{children}</div>;
}
