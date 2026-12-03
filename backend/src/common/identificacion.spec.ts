import { readFileSync } from 'fs';
import { join } from 'path';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  validarMicrochip,
  validarRenspa,
  normalizarMicrochip,
} from './identificacion';
import { CreateHorseDto } from '../horses/dto/create-horse.dto';
import { UpdateHorseDto } from '../horses/dto/update-horse.dto';

describe('identificacion (espejo de packages/shared/src/identificacion.ts)', () => {
  it('es idéntico byte a byte al módulo compartido', () => {
    const backend = readFileSync(join(__dirname, 'identificacion.ts'), 'utf8');
    const shared = readFileSync(
      join(__dirname, '../../../packages/shared/src/identificacion.ts'),
      'utf8',
    );
    expect(backend).toBe(shared);
  });
});

describe('microchip ISO 11784/11785', () => {
  it('acepta 15 dígitos con código de país (Argentina 032)', () => {
    expect(validarMicrochip('032001234567890')).toEqual({
      ok: true,
      valor: '032001234567890',
      origen: 'pais',
      codigo: '032',
    });
  });

  it('acepta código de fabricante (900 a 998)', () => {
    const r = validarMicrochip('985112003456789');
    expect(r.ok && r.origen).toBe('fabricante');
  });

  it('normaliza espacios, puntos y guiones como los imprime la etiqueta', () => {
    expect(normalizarMicrochip('032 0012-3456.7890')).toBe('032001234567890');
    expect(validarMicrochip('032 001 234 567 890').ok).toBe(true);
  });

  it('rechaza largo distinto de 15, letras, 000 y chips de prueba 999', () => {
    expect(validarMicrochip('03200123456789')).toMatchObject({
      ok: false,
      error: expect.stringContaining('14'),
    });
    expect(validarMicrochip('0320012345678901').ok).toBe(false);
    expect(validarMicrochip('03200123456789A').ok).toBe(false);
    expect(validarMicrochip('000001234567890').ok).toBe(false);
    expect(validarMicrochip('999001234567890')).toMatchObject({
      ok: false,
      error: expect.stringContaining('prueba'),
    });
    expect(validarMicrochip('').ok).toBe(false);
  });
});

describe('RENSPA', () => {
  it('acepta el formato de SENASA y lo deja igual', () => {
    expect(validarRenspa('06.882.0.00395/00')).toEqual({
      ok: true,
      valor: '06.882.0.00395/00',
    });
  });

  it('acepta los 13 dígitos sin separadores, o con otros, y los formatea', () => {
    expect(validarRenspa('0688200039500')).toEqual({
      ok: true,
      valor: '06.882.0.00395/00',
    });
    expect(validarRenspa('06-882-0-00395/00')).toEqual({
      ok: true,
      valor: '06.882.0.00395/00',
    });
  });

  it('acepta sin la unidad productiva (11 dígitos)', () => {
    expect(validarRenspa('06.882.0.00395')).toEqual({
      ok: true,
      valor: '06.882.0.00395',
    });
  });

  it('rechaza letras y largos raros', () => {
    expect(validarRenspa('06.882.A.00395/00').ok).toBe(false);
    expect(validarRenspa('06.882.0.0039/00').ok).toBe(false);
  });
});

describe('DTOs del caballo', () => {
  const errores = async (
    cls: typeof CreateHorseDto | typeof UpdateHorseDto,
    body: object,
  ) => {
    const dto = plainToInstance(cls, body);
    return { dto, errs: await validate(dto) };
  };

  it('normaliza y valida microchip y RENSPA al crear', async () => {
    const { dto, errs } = await errores(CreateHorseDto, {
      name: 'Malbec',
      microchip: '032 001 234 567 890',
      renspa: '0688200039500',
    });
    expect(errs).toHaveLength(0);
    expect(dto.microchip).toBe('032001234567890');
    expect(dto.renspa).toBe('06.882.0.00395/00');
  });

  it('un microchip inválido devuelve el mensaje claro', async () => {
    const { errs } = await errores(CreateHorseDto, {
      name: 'Malbec',
      microchip: '12345',
    });
    expect(errs[0].constraints?.isMicrochip).toContain('15 dígitos');
  });

  it('al editar, vacío o null borran el dato', async () => {
    const { dto, errs } = await errores(UpdateHorseDto, {
      microchip: '',
      renspa: null,
    });
    expect(errs).toHaveLength(0);
    expect(dto.microchip).toBeNull();
    expect(dto.renspa).toBeNull();
  });
});
