/**
 * El mensaje que mandó el backend (NestJS: `message` texto o lista), o el de
 * respaldo si no hay respuesta (sin señal, timeout).
 */
export function mensajeDelServidor(err: unknown, respaldo: string): string {
  const m = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
  if (Array.isArray(m) && typeof m[0] === 'string') return m[0];
  if (typeof m === 'string' && m.trim()) return m;
  return respaldo;
}
