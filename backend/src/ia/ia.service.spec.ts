import { HttpException, Logger } from '@nestjs/common';
import { IaService, inicioDelDia, limiteDiario, proveedorDesdeEntorno, BYTES_MAX_IMAGEN } from './ia.service';
import { ProveedorIaError, type PedidoVision, type ProveedorVision } from './proveedor-ia';
import { ProveedorAnthropic } from './proveedor-anthropic';
import { ProveedorOpenAI } from './proveedor-openai';

/**
 * Nada de esto llama a una API real: el proveedor es un doble y los dos
 * proveedores HTTP reciben un `fetch` falso.
 */

const respuestaValida = {
  es_documento_sanitario: true,
  caballo: 'Malbec',
  problema: '',
  registros: [{
    tipo: 'aie', nombre: 'AIE', fecha: '2026-11-20', vencimiento: '', veterinario: '', matricula: '',
    laboratorio: '', marca: '', serie: '', protocolo: '123', resultado: 'Negativo', observaciones: '', confianza: 0.92,
  }],
};

function proveedorFalso(respuesta: unknown | (() => Promise<unknown>) = respuestaValida) {
  const pedidos: PedidoVision[] = [];
  const p: ProveedorVision = {
    nombre: 'anthropic',
    leerJson: jest.fn((pedido: PedidoVision) => {
      pedidos.push(pedido);
      return typeof respuesta === 'function' ? (respuesta as () => Promise<unknown>)() : Promise.resolve(respuesta);
    }),
  };
  return { p, pedidos };
}

function repoUsos(usadasHoy = 0) {
  const filas: Record<string, unknown>[] = [];
  return {
    filas,
    count: jest.fn(() => Promise.resolve(usadasHoy)),
    create: jest.fn((x: Record<string, unknown>) => x),
    save: jest.fn((x: Record<string, unknown>) => { const f = { id: `u${filas.length}`, ...x }; filas.push(f); return Promise.resolve(f); }),
    update: jest.fn((id: string, cambio: Record<string, unknown>) => {
      Object.assign(filas.find((f) => f.id === id) ?? {}, cambio);
      return Promise.resolve();
    }),
  };
}

const foto = (bytes = 1000, mimetype = 'image/jpeg') => ({ buffer: Buffer.alloc(bytes, 7), mimetype, size: bytes });

describe('IaService', () => {
  it('sin proveedor: no está disponible y no cuenta nada', async () => {
    const usos = repoUsos();
    const svc = new IaService(usos as never, null);
    await expect(svc.estado('u1')).resolves.toEqual({ disponible: false });
    expect(usos.count).not.toHaveBeenCalled();
    await expect(svc.leerLibreta('u1', 'h1', foto())).rejects.toMatchObject({ status: 503 });
  });

  it('con proveedor: informa el límite y lo que le queda hoy', async () => {
    const svc = new IaService(repoUsos(5) as never, proveedorFalso().p);
    await expect(svc.estado('u1')).resolves.toEqual({ disponible: true, limite_diario: 20, restantes_hoy: 15 });
  });

  it('lee la foto, registra el uso (sin la imagen) y devuelve propuestas', async () => {
    const usos = repoUsos(3);
    const { p, pedidos } = proveedorFalso();
    const svc = new IaService(usos as never, p);
    const r = await svc.leerLibreta('u1', 'h1', foto());

    expect(r.propuestas).toHaveLength(1);
    expect(r.propuestas[0].registro.type).toBe('sanidad');
    expect(r.caballo_en_foto).toBe('Malbec');
    expect(r.restantes_hoy).toBe(16);
    expect(pedidos[0].imagen.mediaType).toBe('image/jpeg');
    expect(pedidos[0].imagen.base64).toBe(Buffer.alloc(1000, 7).toString('base64'));
    expect(usos.filas).toEqual([{ id: 'u0', user_id: 'u1', horse_id: 'h1', funcion: 'libreta_foto', proveedor: 'anthropic', ok: true }]);
    // El uso no guarda nada de la imagen ni de lo leído.
    expect(JSON.stringify(usos.filas)).not.toContain('Malbec');
  });

  it('cuenta los usos desde la medianoche de Argentina', async () => {
    const usos = repoUsos();
    await new IaService(usos as never, proveedorFalso().p).restantes('u1');
    const where = (usos.count.mock.calls[0] as unknown as [{ where: { created_at: { value: Date } } }])[0].where;
    expect(where.created_at.value.toISOString()).toBe(inicioDelDia().toISOString());
    expect(inicioDelDia('2026-12-07').toISOString()).toBe('2026-12-07T03:00:00.000Z');
  });

  it('con el límite diario alcanzado: 429 y NO llama al proveedor', async () => {
    const { p } = proveedorFalso();
    const usos = repoUsos(20);
    const svc = new IaService(usos as never, p);
    const err = await svc.leerLibreta('u1', 'h1', foto()).catch((e: HttpException) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
    expect(p.leerJson).not.toHaveBeenCalled();
    expect(usos.save).not.toHaveBeenCalled();
  });

  it('rechaza fotos pesadas o de otro formato antes de gastar', async () => {
    const { p } = proveedorFalso();
    const svc = new IaService(repoUsos() as never, p);
    await expect(svc.leerLibreta('u1', 'h1', foto(BYTES_MAX_IMAGEN + 1))).rejects.toMatchObject({ status: 413 });
    await expect(svc.leerLibreta('u1', 'h1', foto(100, 'image/heic'))).rejects.toMatchObject({ status: 400 });
    await expect(svc.leerLibreta('u1', 'h1', undefined)).rejects.toMatchObject({ status: 400 });
    expect(p.leerJson).not.toHaveBeenCalled();
  });

  it('si el proveedor falla: 503 con mensaje para la persona, el uso cuenta y el log no lleva datos', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const usos = repoUsos();
    const { p } = proveedorFalso(() => Promise.reject(new ProveedorIaError('El proveedor de IA respondió 529', 529)));
    const svc = new IaService(usos as never, p);
    await expect(svc.leerLibreta('u1', 'h1', foto())).rejects.toMatchObject({ status: 503 });
    expect(usos.filas[0].ok).toBe(false);
    const logueado = warn.mock.calls.map((c) => String(c[0])).join('\n');
    expect(logueado).toContain('529');
    expect(logueado).not.toContain(Buffer.alloc(1000, 7).toString('base64').slice(0, 40));
    warn.mockRestore();
  });

  it('si el proveedor devuelve algo sin forma de lectura: 503', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const svc = new IaService(repoUsos() as never, proveedorFalso({ hola: 'mundo' }).p);
    await expect(svc.leerLibreta('u1', 'h1', foto())).rejects.toMatchObject({ status: 503 });
    warn.mockRestore();
  });
});

describe('proveedorDesdeEntorno', () => {
  it('sin claves no hay proveedor', () => {
    expect(proveedorDesdeEntorno({})).toBeNull();
  });
  it('Anthropic por defecto; OpenAI si es la única clave o si se pide', () => {
    expect(proveedorDesdeEntorno({ ANTHROPIC_API_KEY: 'a' })?.nombre).toBe('anthropic');
    expect(proveedorDesdeEntorno({ OPENAI_API_KEY: 'o' })?.nombre).toBe('openai');
    expect(proveedorDesdeEntorno({ ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o', IA_PROVEEDOR: 'openai' })?.nombre).toBe('openai');
  });
  it('pedir un proveedor sin su clave o "ninguno" la apaga', () => {
    expect(proveedorDesdeEntorno({ OPENAI_API_KEY: 'o', IA_PROVEEDOR: 'anthropic' })).toBeNull();
    expect(proveedorDesdeEntorno({ ANTHROPIC_API_KEY: 'a', IA_PROVEEDOR: 'ninguno' })).toBeNull();
  });
  it('límite diario configurable, 20 por defecto', () => {
    expect(limiteDiario({})).toBe(20);
    expect(limiteDiario({ IA_LIMITE_DIARIO: '5' })).toBe(5);
    expect(limiteDiario({ IA_LIMITE_DIARIO: 'x' })).toBe(20);
  });
});

const pedido: PedidoVision = {
  instrucciones: 'instr',
  pedido: 'leé',
  esquema: { type: 'object' },
  imagen: { base64: 'QUJD', mediaType: 'image/png' },
};

function fetchFalso(status: number, body: unknown) {
  return jest.fn((_url: string, _init: RequestInit) =>
    Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response),
  );
}

describe('ProveedorAnthropic (sin red)', () => {
  it('arma el pedido de Messages con imagen base64 y salida JSON, y lee el texto', async () => {
    const f = fetchFalso(200, { stop_reason: 'end_turn', content: [{ type: 'thinking' }, { type: 'text', text: '{"ok":true}' }] });
    const p = new ProveedorAnthropic('sk-test', undefined, f as unknown as typeof fetch);
    await expect(p.leerJson(pedido)).resolves.toEqual({ ok: true });

    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-test');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('claude-sonnet-5-5');
    expect(body.output_config.format).toEqual({ type: 'json_schema', schema: { type: 'object' } });
    expect(body.messages[0].content[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } });
  });

  it('rechazo, respuesta cortada o error HTTP son ProveedorIaError', async () => {
    const con = (s: number, b: unknown) => new ProveedorAnthropic('k', undefined, fetchFalso(s, b) as unknown as typeof fetch);
    await expect(con(200, { stop_reason: 'refusal', content: [] }).leerJson(pedido)).rejects.toBeInstanceOf(ProveedorIaError);
    await expect(con(200, { stop_reason: 'max_tokens', content: [] }).leerJson(pedido)).rejects.toBeInstanceOf(ProveedorIaError);
    await expect(con(401, {}).leerJson(pedido)).rejects.toMatchObject({ status: 401 });
    await expect(con(200, { content: [{ type: 'text', text: 'no es json' }] }).leerJson(pedido)).rejects.toBeInstanceOf(ProveedorIaError);
  });
});

describe('ProveedorOpenAI (sin red)', () => {
  it('arma el pedido con data URL y json_schema estricto', async () => {
    const f = fetchFalso(200, { choices: [{ finish_reason: 'stop', message: { content: '{"ok":1}' } }] });
    const p = new ProveedorOpenAI('sk-o', 'gpt-x', f as unknown as typeof fetch);
    await expect(p.leerJson(pedido)).resolves.toEqual({ ok: 1 });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('gpt-x');
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[1].content[0].image_url.url).toBe('data:image/png;base64,QUJD');
  });
});
