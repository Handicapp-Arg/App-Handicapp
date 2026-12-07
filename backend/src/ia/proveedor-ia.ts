/**
 * Proveedor de IA con visión. Cada proveedor solo transporta: recibe la
 * imagen y las instrucciones, devuelve el JSON que contestó el modelo (sin
 * interpretar). Qué se acepta lo decide `lectura-libreta.ts`.
 *
 * NUNCA loguear la imagen ni la respuesta: son datos sanitarios y pueden
 * tener nombres y matrículas de personas.
 */
export interface ImagenParaLeer {
  /** JPEG, PNG o WEBP en base64, sin el prefijo `data:`. */
  base64: string;
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export interface PedidoVision {
  instrucciones: string;
  pedido: string;
  /** JSON Schema de la respuesta. */
  esquema: Record<string, unknown>;
  imagen: ImagenParaLeer;
}

export interface ProveedorVision {
  readonly nombre: 'anthropic' | 'openai';
  /** Devuelve el objeto JSON que contestó el modelo. */
  leerJson(p: PedidoVision): Promise<unknown>;
}

/** El proveedor falló (red, cuota, rechazo, respuesta cortada). El mensaje no lleva datos del usuario. */
export class ProveedorIaError extends Error {
  constructor(
    mensaje: string,
    readonly status?: number,
  ) {
    super(mensaje);
  }
}

/** Token de inyección: el proveedor elegido por las variables de entorno (o null). */
export const PROVEEDOR_IA = Symbol('PROVEEDOR_IA');

const TIEMPO_MAX_MS = 90_000;

/** POST JSON con tiempo máximo. Lanza `ProveedorIaError` sin incluir el cuerpo. */
export async function postJson(
  url: string,
  headers: Record<string, string>,
  body: unknown,
  fetchImpl: typeof fetch = fetch,
): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIEMPO_MAX_MS),
    });
  } catch {
    throw new ProveedorIaError('No se pudo conectar con el proveedor de IA');
  }
  if (!res.ok) {
    // El cuerpo del error puede repetir parte del pedido: no se lee ni se loguea.
    throw new ProveedorIaError(`El proveedor de IA respondió ${res.status}`, res.status);
  }
  try {
    return await res.json();
  } catch {
    throw new ProveedorIaError('El proveedor de IA devolvió una respuesta ilegible');
  }
}

/** Parsea el texto JSON que escribió el modelo. */
export function jsonDelTexto(texto: string | undefined | null): unknown {
  if (!texto) throw new ProveedorIaError('El proveedor de IA no devolvió texto');
  try {
    return JSON.parse(texto);
  } catch {
    throw new ProveedorIaError('El proveedor de IA no devolvió JSON');
  }
}
