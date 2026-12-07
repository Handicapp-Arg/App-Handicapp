import { ForbiddenException, NotFoundException, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { AuditoriaService, armarEvento, diferencias } from './auditoria.service';
import { AuditoriaController } from './auditoria.controller';
import { AuditEvent } from './audit-event.entity';
import { conContexto, plataformaDe } from '../common/contexto-solicitud';
import { RegistroAuditoria1764800000000 } from '../migrations/1764800000000-RegistroAuditoria';

const vet = {
  id: 'vet1',
  name: 'Dra. Gómez',
  role: 'veterinario',
  vet_license_number: 'MP 1234',
  vet_province: 'Buenos Aires',
  vet_license_status: 'approved',
} as const;

const duenio = {
  id: 'd1',
  name: 'Ana',
  role: 'propietario',
  vet_license_number: 'no debería guardarse',
  vet_province: null,
  vet_license_status: 'none',
} as const;

describe('armarEvento', () => {
  it('guarda la foto del veterinario: rol, matrícula, provincia y estado', () => {
    const fila = armarEvento(vet as never, { entidad: 'certificado', accion: 'emision', horseId: 'h1' }, undefined);
    expect(fila).toMatchObject({
      actor_id: 'vet1',
      actor_name: 'Dra. Gómez',
      actor_role: 'veterinario',
      actor_vet_license: 'MP 1234',
      actor_vet_province: 'Buenos Aires',
      actor_vet_status: 'approved',
      horse_id: 'h1',
    });
  });

  it('la matrícula solo se guarda si quien actúa es veterinario', () => {
    const fila = armarEvento(duenio as never, { entidad: 'caballo', accion: 'identificacion' }, undefined);
    expect(fila.actor_vet_license).toBeNull();
    expect(fila.actor_vet_status).toBeNull();
  });

  it('toma IP y plataforma del contexto de la solicitud; sin contexto es el sistema', () => {
    const ctx = { ip: '200.1.2.3', plataforma: 'ios' as const, userAgent: 'HandicApp/1 CFNetwork' };
    expect(armarEvento(null, { entidad: 'caballo', accion: 'baja' }, ctx)).toMatchObject({
      ip: '200.1.2.3',
      platform: 'ios',
      user_agent: 'HandicApp/1 CFNetwork',
      actor_id: null,
    });
    expect(armarEvento(null, { entidad: 'caballo', accion: 'baja' }, undefined).platform).toBe('sistema');
  });
});

describe('diferencias', () => {
  it('solo lo que vino y cambió, con valor anterior y nuevo', () => {
    const antes = { microchip: '032001234567890', renspa: null as string | null, name: 'Malbec' };
    expect(
      diferencias(antes, { microchip: '032001234567891', renspa: null, name: undefined }, ['microchip', 'renspa', 'name']),
    ).toEqual({ microchip: { antes: '032001234567890', despues: '032001234567891' } });
  });

  it('borrar un dato (null) también es un cambio', () => {
    expect(diferencias<{ renspa: string | null }>({ renspa: '06.882.0.00395/00' }, { renspa: null }, ['renspa'])).toEqual({
      renspa: { antes: '06.882.0.00395/00', despues: null },
    });
  });
});

describe('plataformaDe', () => {
  it('prefiere el encabezado propio de las apps', () => {
    expect(plataformaDe('ios/1.4.0', 'Mozilla/5.0')).toBe('ios');
    expect(plataformaDe('web', undefined)).toBe('web');
  });

  it('sin encabezado (apps viejas) lo deduce del User-Agent', () => {
    expect(plataformaDe(undefined, 'HandicApp/12 CFNetwork/1490 Darwin/25.0')).toBe('ios');
    expect(plataformaDe(undefined, 'okhttp/4.9')).toBe('android');
    expect(plataformaDe(undefined, 'Mozilla/5.0 (Macintosh)')).toBe('web');
    expect(plataformaDe(undefined, 'curl/8.0')).toBe('api');
  });
});

describe('AuditoriaService', () => {
  function servicio(caballo: { owner_id: string; es_copropietario: boolean } | null) {
    const insertados: unknown[] = [];
    const qb = {
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn(() =>
        Promise.resolve([[{ id: 'e1', ip: '200.1.2.3', user_agent: 'x', action: 'alta' }], 1]),
      ),
    };
    const repo = {
      manager: {
        insert: jest.fn((_e: unknown, filas: unknown[]) => {
          insertados.push(...filas);
          return Promise.resolve();
        }),
        query: jest.fn(() => Promise.resolve(caballo ? [caballo] : [])),
      },
      createQueryBuilder: jest.fn(() => qb),
    };
    return { svc: new AuditoriaService(repo as never), repo, insertados, qb };
  }

  it('solo INSERTA (nunca save/update) y toma el contexto de la solicitud en curso', async () => {
    const { svc, repo, insertados } = servicio(null);
    await conContexto({ ip: '10.0.0.1', plataforma: 'web', userAgent: 'Mozilla' }, () =>
      svc.registrar(vet as never, { entidad: 'registro_sanitario', accion: 'alta', entidadId: 'r1' }),
    );
    expect(repo.manager.insert).toHaveBeenCalledWith(AuditEvent, expect.any(Array));
    expect(insertados[0]).toMatchObject({ ip: '10.0.0.1', platform: 'web', entity_id: 'r1' });
  });

  it('dentro de una transacción usa su manager', async () => {
    const { svc, repo } = servicio(null);
    const tx = { insert: jest.fn(() => Promise.resolve()) };
    await svc.registrar(vet as never, { entidad: 'caballo', accion: 'baja' }, tx as never);
    expect(tx.insert).toHaveBeenCalled();
    expect(repo.manager.insert).not.toHaveBeenCalled();
  });

  it('el propietario ve la auditoría de su caballo, sin IP ni navegador de otros', async () => {
    const { svc } = servicio({ owner_id: 'd1', es_copropietario: false });
    const r = await svc.deCaballo('h1', { id: 'd1', role: 'propietario' });
    expect(r.total).toBe(1);
    expect(r.eventos[0]).not.toHaveProperty('ip');
    expect(r.eventos[0]).not.toHaveProperty('user_agent');
  });

  it('un copropietario también la ve', async () => {
    const { svc } = servicio({ owner_id: 'otro', es_copropietario: true });
    await expect(svc.deCaballo('h1', { id: 'd2', role: 'propietario' })).resolves.toBeDefined();
  });

  it('el admin la ve completa, con IP', async () => {
    const { svc } = servicio({ owner_id: 'd1', es_copropietario: false });
    const r = await svc.deCaballo('h1', { id: 'adm', role: 'admin' });
    expect(r.eventos[0]).toHaveProperty('ip', '200.1.2.3');
  });

  it('el veterinario, la caballeriza o el equipo no la ven', async () => {
    for (const role of ['veterinario', 'establecimiento', 'encargado', 'jinete', 'peon']) {
      const { svc } = servicio({ owner_id: 'd1', es_copropietario: false });
      await expect(svc.deCaballo('h1', { id: 'x', role })).rejects.toBeInstanceOf(ForbiddenException);
    }
  });

  it('caballo inexistente: 404', async () => {
    const { svc } = servicio(null);
    await expect(svc.deCaballo('h1', { id: 'd1', role: 'propietario' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AuditoriaController: solo lectura', () => {
  it('no expone ninguna ruta que modifique o borre (tampoco para admin)', () => {
    const proto = AuditoriaController.prototype as unknown as Record<string, unknown>;
    const handlers = Object.getOwnPropertyNames(proto)
      .filter((k) => k !== 'constructor')
      .map((k) => proto[k])
      .filter((fn): fn is object => typeof fn === 'function' && Reflect.getMetadata(PATH_METADATA, fn as object) !== undefined);
    expect(handlers.length).toBeGreaterThan(0);
    for (const fn of handlers) {
      expect(Reflect.getMetadata(METHOD_METADATA, fn)).toBe(RequestMethod.GET);
    }
  });

  it('la consulta general es solo para el admin', () => {
    const ctrl = new AuditoriaController({ buscar: jest.fn() } as never);
    expect(() => ctrl.buscar({}, { id: 'd1', role: 'propietario' } as never)).toThrow(ForbiddenException);
  });
});

describe('Migración RegistroAuditoria', () => {
  async function sqlDe(fn: 'up' | 'down', tablas: string[] = ['medical_record_audits', 'horse_movements', 'users']) {
    const sql: string[] = [];
    const q = {
      query: jest.fn((s: string) => {
        sql.push(s.replace(/\s+/g, ' '));
        return Promise.resolve([]);
      }),
      hasTable: jest.fn((t: string) => Promise.resolve(t === 'audit_events' || tablas.includes(t))),
    };
    await new RegistroAuditoria1764800000000()[fn](q as never);
    return sql;
  }

  it('crea la tabla siempre (también en una base vacía) y la hace inmutable', async () => {
    const sql = await sqlDe('up', []);
    expect(sql.some((s) => s.includes('CREATE TABLE IF NOT EXISTS "audit_events"'))).toBe(true);
    expect(sql.some((s) => s.includes('BEFORE UPDATE OR DELETE ON "audit_events"'))).toBe(true);
    expect(sql.some((s) => s.includes('BEFORE TRUNCATE ON "audit_events"'))).toBe(true);
    // Sin tablas viejas, no hay nada que traspasar.
    expect(sql.some((s) => s.startsWith(' INSERT INTO'))).toBe(false);
  });

  it('traspasa la auditoría de la libreta y los movimientos sin duplicar', async () => {
    const sql = await sqlDe('up');
    const inserts = sql.filter((s) => s.includes('INSERT INTO "audit_events"'));
    expect(inserts).toHaveLength(2);
    for (const s of inserts) expect(s).toContain('ON CONFLICT ("id") DO NOTHING');
    expect(sql.some((s) => s.includes('BEFORE UPDATE OR DELETE ON "medical_record_audits"'))).toBe(true);
  });

  it('down quita los triggers pero NO borra los registros (se conservan 10 años)', async () => {
    const sql = await sqlDe('down');
    expect(sql.some((s) => s.includes('DROP TRIGGER'))).toBe(true);
    expect(sql.some((s) => /DROP TABLE/i.test(s))).toBe(false);
  });
});
