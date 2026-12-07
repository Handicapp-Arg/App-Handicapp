import {
  jsonDelTexto, postJson, ProveedorIaError,
  type PedidoVision, type ProveedorVision,
} from './proveedor-ia';

export const MODELO_OPENAI_POR_DEFECTO = 'gpt-5-mini';

interface RespuestaOpenAI {
  choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
}

/**
 * Alternativa: OpenAI Chat Completions por HTTP (sin SDK), con
 * `response_format: json_schema` estricto. Se usa con `IA_PROVEEDOR=openai`.
 */
export class ProveedorOpenAI implements ProveedorVision {
  readonly nombre = 'openai' as const;

  constructor(
    private readonly apiKey: string,
    private readonly modelo: string = MODELO_OPENAI_POR_DEFECTO,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  cuerpo(p: PedidoVision): Record<string, unknown> {
    return {
      model: this.modelo,
      max_completion_tokens: 8000,
      response_format: {
        type: 'json_schema',
        json_schema: { name: 'lectura_libreta', strict: true, schema: p.esquema },
      },
      messages: [
        { role: 'system', content: p.instrucciones },
        {
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: `data:${p.imagen.mediaType};base64,${p.imagen.base64}` } },
            { type: 'text', text: p.pedido },
          ],
        },
      ],
    };
  }

  async leerJson(p: PedidoVision): Promise<unknown> {
    const res = (await postJson(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${this.apiKey}` },
      this.cuerpo(p),
      this.fetchImpl,
    )) as RespuestaOpenAI;
    const choice = res.choices?.[0];
    if (choice?.message?.refusal) throw new ProveedorIaError('El proveedor de IA no quiso leer la imagen');
    if (choice?.finish_reason === 'length') throw new ProveedorIaError('La respuesta del proveedor de IA quedó cortada');
    return jsonDelTexto(choice?.message?.content);
  }
}
