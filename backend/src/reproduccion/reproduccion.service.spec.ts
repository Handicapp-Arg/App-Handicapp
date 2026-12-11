// expo-server-sdk es ESM y jest no lo transforma: el push no se usa en estas pruebas.
jest.mock('../push/push.service', () => ({ PushService: class {} }));

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ReproduccionService, type CicloVista } from './reproduccion.service';
import { avisosDelCiclo } from './reproduccion-avisos.service';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { HorseMovement } from '../horses/horse-movement.entity';
import { Pedigree } from '../pedigree/entities/pedigree.entity';
import { ServiceAppointment } from '../agenda/service-appointment.entity';
import { Organization } from '../organizations/organization.entity';
import { Foaling } from './entidades';
import { diaEnZona, sumarDiasISO } from '../common/fechas';
import type { User } from '../auth/user.entity';

const HOY = diaEnZona(new Date());

/** Repo falso: guarda lo que se le pasa y devuelve lo configurado. */
function repo(over: Record<string, jest.Mock> = {}) {
  const guardados: Record<string, unknown>[] = [];
  const r = {
    guardados,
    create: jest.fn((x: Record<string, unknown>) => ({ ...x })),
    save: jest.fn((x: Record<string, unknown> | Record<string, unknown>[]) => {
      const lista = Array.isArray(x) ? x : [x];
      lista.forEach((e, i) => {
        if (!e.id) e.id = `nuevo-${guardados.length + i}`;
        guardados.push(e);
      });
      return Promise.resolve(x);
    }),
    find: jest.fn(() => Promise.resolve([])),
    findOne: jest.fn((): Promise<unknown> => Promise.resolve(null)),
    update: jest.fn(() => Promise.resolve({ affected: 1 })),
    delete: jest.fn(() => Promise.resolve({ affected: 1 })),
    remove: jest.fn(() => Promise.resolve()),
    ...over,
  };
  return r;
}

const yegua = {
  id: 'y1', name: 'Bruma', owner_id: 'maria', establishment_id: 'haras-user',
  organization_id: 'org-haras', sex: 'hembra', breed_id: 'b1', registration_number: 'SB-1',
  deleted_at: null,
} as unknown as Horse;
const padrillo = {
  id: 'p1', name: 'Lord Pampa', owner_id: 'haras-user', establishment_id: 'haras-user',
  organization_id: 'org-haras', sex: 'macho', registration_number: 'SB-9', deleted_at: null,
} as unknown as Horse;

/**
 * Arma el servicio con un "mundo" chico: la yegua de María en el haras, su
 * padrillo, y un usuario cuyo rol en la organización y en el caballo se elige.
 */
function armar(o: { rol_caballo?: string | null; rol_org?: string | null } = {}) {
  const caballos = new Map<string, Horse>([[yegua.id, yegua], [padrillo.id, padrillo]]);
  const query = jest.fn((sql: string) => {
    if (sql.includes('SELECT status FROM organizations')) return Promise.resolve([{ status: 'active' }]);
    if (sql.includes('o.org_type') && sql.includes('CASE')) {
      return Promise.resolve([{ org_type: 'haras', rol: o.rol_org ?? null }]);
    }
    if (sql.includes('FROM organizations o') && sql.includes("org_type = 'haras'")) {
      return Promise.resolve(o.rol_org === 'admin' ? [{ id: 'org-haras', name: 'Haras' }] : []);
    }
    if (sql.includes('FROM horses h LEFT JOIN users')) {
      return Promise.resolve([...caballos.values()].map((h) => ({ ...h, owner_name: 'X' })));
    }
    if (sql.includes('LOWER(name)')) return Promise.resolve([]);
    return Promise.resolve([{ rol_caballo: o.rol_caballo ?? null, rol_org: o.rol_org ?? null }]);
  });

  const turnos = repo();
  const orgs = repo({ findOne: jest.fn(() => Promise.resolve({ id: 'org-haras', org_type: 'haras', owner_id: 'haras-user' })) });
  const porEntidad = new Map<unknown, ReturnType<typeof repo>>([
    [ServiceAppointment, turnos],
    [Organization, orgs],
  ]);
  const manager = { query, getRepository: (e: unknown) => porEntidad.get(e) ?? repo() };

  // Transacción: repos propios para ver qué se creó adentro.
  const tx = {
    horses: repo(), horseUsers: repo(), movimientos: repo(), pedigrees: repo(), partos: repo(),
  };
  const txPorEntidad = new Map<unknown, ReturnType<typeof repo>>([
    [Horse, tx.horses], [HorseUser, tx.horseUsers], [HorseMovement, tx.movimientos],
    [Pedigree, tx.pedigrees], [Foaling, tx.partos],
  ]);
  const txManager = { query, getRepository: (e: unknown) => txPorEntidad.get(e) ?? repo() };
  const dataSource = {
    manager,
    transaction: jest.fn((cb: (m: unknown) => Promise<unknown>) => cb(txManager)),
  };

  const horseRepo = repo({
    findOne: jest.fn(({ where }: { where: { id: string } }) => Promise.resolve(caballos.get(where.id) ?? null)),
  });
  const servicios = repo();
  const controles = repo();
  const partos = repo();
  const perfiles = repo();
  const notificaciones = { create: jest.fn((n: Record<string, unknown>) => Promise.resolve({ id: 'n', ...n })) };
  const gateway = { sendToUser: jest.fn(() => Promise.resolve()) };

  const service = new ReproduccionService(
    dataSource as never, perfiles as never, servicios as never, controles as never, partos as never,
    repo() as never, horseRepo as never, repo() as never, notificaciones as never, gateway as never,
  );
  return { service, servicios, controles, partos, perfiles, turnos, tx, notificaciones, caballos };
}

const establecimiento = { id: 'haras-user', role: 'establecimiento', name: 'Haras' } as User;
const maria = { id: 'maria', role: 'propietario', name: 'María' } as User;
const vet = { id: 'vet', role: 'veterinario', name: 'Dr. Pablo', vet_license_status: 'approved' } as User;

describe('ReproduccionService.crearServicio', () => {
  const dto = { mare_id: 'y1', stallion_id: 'p1', service_date: sumarDiasISO(HOY, -2), type: 'monta_natural' as const };

  it('la dueña de la yegua (solo lectura) no puede cargar un servicio', async () => {
    const { service } = armar({ rol_caballo: 'owner', rol_org: 'owner_role' });
    await expect(service.crearServicio(dto, maria)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('un servicio en el futuro se rechaza', async () => {
    const { service } = armar({ rol_org: 'admin' });
    await expect(
      service.crearServicio({ ...dto, service_date: sumarDiasISO(HOY, 1) }, establecimiento),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('transferencia embrionaria sin receptora se rechaza', async () => {
    const { service } = armar({ rol_org: 'admin' });
    await expect(
      service.crearServicio({ ...dto, type: 'transferencia_embrionaria' }, establecimiento),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('el haras carga: queda el servicio, la yegua en el plantel, 3 controles en agenda y aviso a la dueña', async () => {
    const { service, servicios, perfiles, turnos, notificaciones } = armar({ rol_org: 'admin' });
    servicios.findOne.mockImplementation(() => Promise.resolve(servicios.guardados[0] ?? null));
    await service.crearServicio(dto, establecimiento);

    expect(servicios.guardados[0]).toMatchObject({ mare_id: 'y1', stallion_id: 'p1', organization_id: 'org-haras', created_by: 'haras-user' });
    expect(perfiles.guardados.map((p) => p.kind).sort()).toEqual(['padrillo', 'yegua']);
    expect(turnos.guardados.map((t) => t.title)).toEqual([
      'Control de preñez · día 15', 'Control de preñez · día 28', 'Control de preñez · día 45',
    ]);
    expect(notificaciones.create).toHaveBeenCalledTimes(1);
    expect(notificaciones.create.mock.calls[0][0]).toMatchObject({ recipient_id: 'maria', type: 'reproduccion' });
  });

  it('lo que carga un veterinario con matrícula aprobada queda certificado y a su nombre', async () => {
    const { service, servicios } = armar({ rol_caballo: 'vet', rol_org: 'vet' });
    servicios.findOne.mockImplementation(() => Promise.resolve(servicios.guardados[0] ?? null));
    await service.crearServicio({ ...dto, stallion_id: undefined, stallion_name: 'Padrillo de afuera' }, vet);
    expect(servicios.guardados[0]).toMatchObject({ vet_id: 'vet', vet_name: 'Dr. Pablo', certified_by: 'vet', stallion_name: 'Padrillo de afuera' });
  });
});

describe('ReproduccionService.crearParto', () => {
  const servicio = {
    id: 's1', mare_id: 'y1', stallion_id: 'p1', stallion_name: null, organization_id: 'org-haras',
    service_date: sumarDiasISO(HOY, -340), type: 'monta_natural', recipient_mare_id: null,
    agenda: [], created_by: 'haras-user', status: 'preñada',
  };

  it('nacimiento vivo: crea el potrillo de la dueña de la yegua, con madre y padre en el pedigrí', async () => {
    const { service, servicios, partos, tx, notificaciones } = armar({ rol_org: 'admin' });
    servicios.findOne.mockResolvedValue(servicio as never);
    await service.crearParto('s1', { foaling_date: HOY, result: 'vivo', sex: 'hembra', color: 'Zaino' }, establecimiento);

    const foal = tx.horses.guardados[0];
    expect(foal).toMatchObject({
      name: 'Potranca de Bruma', owner_id: 'maria', organization_id: 'org-haras',
      birth_date: HOY, sex: 'hembra', color: 'Zaino', breed_id: 'b1',
    });
    expect(tx.horseUsers.guardados).toEqual(
      expect.arrayContaining([expect.objectContaining({ user_id: 'maria', role: 'owner', percentage: 100 })]),
    );
    expect(tx.pedigrees.guardados[0]).toMatchObject({
      horse_id: foal.id, dam_id: 'y1', dam_name: 'Bruma', sire_id: 'p1', sire_name: 'Lord Pampa',
    });
    expect(tx.partos.guardados[0]).toMatchObject({ service_id: 's1', result: 'vivo', foal_id: foal.id });
    // La dueña recibe el aviso del nacimiento, con el potrillo enlazado.
    expect(notificaciones.create.mock.calls[0][0]).toMatchObject({ recipient_id: 'maria', horse_id: foal.id });
    expect(partos.findOne).toHaveBeenCalled();
  });

  it('aborto: no crea caballo', async () => {
    const { service, servicios, tx } = armar({ rol_org: 'admin' });
    servicios.findOne.mockResolvedValue(servicio as never);
    await service.crearParto('s1', { foaling_date: HOY, result: 'aborto' }, establecimiento);
    expect(tx.horses.guardados).toHaveLength(0);
    expect(tx.pedigrees.guardados).toHaveLength(0);
    expect(tx.partos.guardados[0]).toMatchObject({ result: 'aborto', foal_id: null, sex: null });
  });

  it('la dueña (solo lectura) no puede registrar el parto', async () => {
    const { service, servicios } = armar({ rol_caballo: 'owner', rol_org: 'owner_role' });
    servicios.findOne.mockResolvedValue(servicio as never);
    await expect(
      service.crearParto('s1', { foaling_date: HOY, result: 'vivo' }, maria),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('no se registra un segundo parto del mismo servicio', async () => {
    const { service, servicios, partos } = armar({ rol_org: 'admin' });
    servicios.findOne.mockResolvedValue(servicio as never);
    partos.findOne.mockResolvedValue({ id: 'f1' } as never);
    await expect(
      service.crearParto('s1', { foaling_date: HOY, result: 'vivo' }, establecimiento),
    ).rejects.toThrow('ya tiene un parto');
  });
});

describe('ReproduccionService.acceso', () => {
  it('jinete y peón no ven reproducción', async () => {
    const { service } = armar();
    for (const role of ['jinete', 'peon']) {
      await expect(service.acceso({ id: 'x', role } as User)).resolves.toMatchObject({ ve: false, carga: false });
    }
  });

  it('el dueño de un haras la ve y la gestiona', async () => {
    const { service } = armar({ rol_org: 'admin' });
    await expect(service.acceso(establecimiento)).resolves.toMatchObject({ ve: true, carga: true, gestiona: true });
  });

  it('el propietario no la ve, aunque su yegua tenga datos reproductivos', async () => {
    const { service } = armar({ rol_caballo: 'owner', rol_org: 'owner_role' });
    await expect(service.acceso(maria)).resolves.toEqual({ ve: false, carga: false, gestiona: false, organizaciones: [] });
  });

  it('el establecimiento y el encargado que no son de un haras no la ven', async () => {
    // `armar` sin rol de gestión: no administra ningún haras.
    const { service } = armar();
    for (const role of ['establecimiento', 'encargado']) {
      await expect(service.acceso({ id: 'x', role } as User)).resolves.toMatchObject({ ve: false, carga: false, gestiona: false });
    }
  });

  it('plantel, servicios y resumen: 403 para quien no gestiona un haras ni es veterinario', async () => {
    const { service } = armar({ rol_caballo: 'owner' });
    for (const u of [maria, { id: 'x', role: 'establecimiento' } as User, { id: 'e', role: 'encargado' } as User]) {
      await expect(service.plantel(u)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.listarServicios(u)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.resumen(u)).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});

describe('avisosDelCiclo', () => {
  const base = {
    id: 's1', type: 'monta_natural', recipient: null,
    mare: { id: 'y1', name: 'Bruma' }, service_date: '2026-10-01',
    fecha_probable_parto: '2027-09-06', ventana_parto: { desde: '2027-08-17', hasta: '2027-09-26' },
  } as unknown as CicloVista;

  it('control que toca hoy', () => {
    const a = avisosDelCiclo({ ...base, status: 'servida', dias_para_parto: 300, proximo_control: { clave: 'c15', titulo: 'Primer control (14-16 días)', desde: '2026-10-15', vencido: false } } as CicloVista, '2026-10-15');
    expect(a).toEqual([expect.objectContaining({ tema: 'repro_control:s1', relevancia: 'c15:hoy' })]);
  });

  it('parto a 30 y a 7 días: dos escalones del mismo tema', () => {
    const preñada = { ...base, status: 'preñada', proximo_control: null } as unknown as CicloVista;
    expect(avisosDelCiclo({ ...preñada, dias_para_parto: 45 }, '2027-07-23')).toEqual([]);
    expect(avisosDelCiclo({ ...preñada, dias_para_parto: 25 }, '2027-08-12')[0]).toMatchObject({ tema: 'repro_parto:s1', relevancia: '30' });
    expect(avisosDelCiclo({ ...preñada, dias_para_parto: 5 }, '2027-09-01')[0]).toMatchObject({ relevancia: '7' });
  });
});
