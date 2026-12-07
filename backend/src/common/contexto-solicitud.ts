import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';
import type { PlataformaAuditada } from '../auditoria/audit-event.entity';

/**
 * Desde dónde llegó la solicitud en curso: IP, plataforma y navegador. La
 * guarda un middleware al entrar y la lee la auditoría al registrar un cambio,
 * sin pasarla de mano en mano por cada servicio.
 *
 * Fuera de una solicitud (procesos programados, migraciones) no hay contexto y
 * la auditoría registra la plataforma `sistema`.
 */
export interface ContextoSolicitud {
  ip: string | null;
  plataforma: PlataformaAuditada;
  userAgent: string | null;
}

const almacen = new AsyncLocalStorage<ContextoSolicitud>();

export function contextoActual(): ContextoSolicitud | undefined {
  return almacen.getStore();
}

/** Corre `fn` con un contexto dado (para tests y procesos internos). */
export function conContexto<T>(ctx: ContextoSolicitud, fn: () => T): T {
  return almacen.run(ctx, fn);
}

/** Encabezado que mandan las apps: `ios/1.4.0`, `web`. */
export const ENCABEZADO_CLIENTE = 'x-handicapp-cliente';

/**
 * Plataforma de la solicitud. Primero el encabezado propio de las apps; si no
 * vino (versiones viejas), se deduce del User-Agent: la app de iPhone sale por
 * CFNetwork/Darwin, Android por okhttp y la web por un navegador (Mozilla).
 */
export function plataformaDe(cliente: string | undefined, userAgent: string | undefined): PlataformaAuditada {
  const c = (cliente ?? '').toLowerCase();
  if (c.startsWith('ios')) return 'ios';
  if (c.startsWith('android')) return 'android';
  if (c.startsWith('web')) return 'web';
  const ua = userAgent ?? '';
  if (/CFNetwork|Darwin|Expo/i.test(ua)) return 'ios';
  if (/okhttp/i.test(ua)) return 'android';
  if (/Mozilla/i.test(ua)) return 'web';
  return 'api';
}

/** IPv4 mapeada en IPv6 (`::ffff:1.2.3.4`) → `1.2.3.4`. */
function ipLimpia(ip: string | undefined): string | null {
  if (!ip) return null;
  return ip.replace(/^::ffff:/, '').slice(0, 45);
}

export function middlewareContextoSolicitud(req: Request, _res: Response, next: NextFunction): void {
  const cliente = req.headers[ENCABEZADO_CLIENTE];
  const ua = req.headers['user-agent'];
  almacen.run(
    {
      // `req.ip` respeta `trust proxy` (main.ts): es la IP real detrás de nginx.
      ip: ipLimpia(req.ip),
      plataforma: plataformaDe(Array.isArray(cliente) ? cliente[0] : cliente, ua),
      userAgent: ua ? ua.slice(0, 300) : null,
    },
    next,
  );
}
