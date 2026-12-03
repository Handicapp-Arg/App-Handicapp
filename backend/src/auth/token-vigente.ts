/**
 * ¿Sigue valiendo un access token emitido en `iat` (segundos, como lo pone el
 * JWT) para un usuario cuyas sesiones se cortaron en `tokensValidAfter`?
 *
 * Se compara al segundo porque `iat` no tiene más precisión: los tokens que se
 * emiten en el mismo segundo del corte (el par nuevo que devuelve el cambio de
 * contraseña) siguen valiendo.
 */
export function tokenVigente(
  iat: number | undefined,
  tokensValidAfter: Date | null | undefined,
): boolean {
  if (!tokensValidAfter) return true;
  if (typeof iat !== 'number') return false;
  return iat >= Math.floor(tokensValidAfter.getTime() / 1000);
}
