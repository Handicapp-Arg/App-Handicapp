import {
  jsonDelTexto, postJson, ProveedorIaError,
  type PedidoVision, type ProveedorVision,
} from './proveedor-ia';

export const MODELO_ANTHROPIC_POR_DEFECTO = 'claude-sonnet-5-5';

interface RespuestaAnthropic {
  stop_reason?: string | null;
  content?: { type: string; text?: string }[];
}

/**
 * Anthropic Messages API por HTTP (sin SDK). Salida JSON estructurada con
 * `output_config.format` y esfuerzo bajo: es transcribir, no razonar.
 *
 * `fallbacks: "default"`: si el clasificador de seguridad rechaza el pedido
 * en el modelo principal, la API lo reintenta sola en un modelo de respaldo
 * dentro de la misma llamada (beta `server-side-fallback-2026-07-01`).
 */
export class ProveedorAnthropic implements ProveedorVision {
  readonly nombre = 'anthropic' as const;

  constructor(
    private readonly apiKey: string,
    private readonly modelo: string = MODELO_ANTHROPIC_POR_DEFECTO,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  /** El cuerpo del pedido (separado para testearlo sin red). */
  cuerpo(p: PedidoVision): Record<string, unknown> {
    return {
      model: this.modelo,
      max_tokens: 8000,
      fallbacks: 'default',
      output_config: {
        effort: 'low',
        format: { type: 'json_schema', schema: p.esquema },
      },
      system: p.instrucciones,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: p.imagen.mediaType, data: p.imagen.base64 } },
            { type: 'text', text: p.pedido },
          ],
        },
      ],
    };
  }

  async leerJson(p: PedidoVision): Promise<unknown> {
    const res = (await postJson(
      'https://api.anthropic.com/v1/messages',
      {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      this.cuerpo(p),
      this.fetchImpl,
    )) as RespuestaAnthropic;

    if (res.stop_reason === 'refusal') throw new ProveedorIaError('El proveedor de IA no quiso leer la imagen');
    if (res.stop_reason === 'max_tokens') throw new ProveedorIaError('La respuesta del proveedor de IA quedó cortada');
    const texto = (res.content ?? []).filter((b) => b.type === 'text').map((b) => b.text ?? '').join('');
    return jsonDelTexto(texto);
  }
}
