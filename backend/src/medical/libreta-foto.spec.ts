import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MedicalService } from './medical.service';
import { MedicalRecord } from './medical-record.entity';
import { registrosConfirmados } from './libreta-foto.controller';
import { AuditEvent } from '../auditoria/audit-event.entity';
import { AuditoriaService } from '../auditoria/auditoria.service';
import type { User } from '../auth/user.entity';

/** Carga por foto: los registros confirmados entran por el alta normal, con origen 'foto'. */

const caballo = { id: 'h1', owner_id: 'dueno', establishment_id: null, organization_id: null };

function servicio(opts: { subidaFalla?: boolean; rolCaballo?: string | null } = {}) {
  const guardados: { entidad: unknown; valor: Record<string, unknown> }[] = [];
  const manager = {
    save: jest.fn((entidad: unknown, valor: Record<string, unknown>) => {
      const fila = { id: `r${guardados.length}`, ...valor };
      guardados.push({ entidad, valor: fila });
      return Promise.resolve(fila);
    }),
    insert: jest.fn((entidad: unknown, filas: Record<string, unknown>[]) => {
      for (const valor of filas) guardados.push({ entidad, valor });
      return Promise.resolve();
    }),
  };
  const recordRepository = {
    create: jest.fn((x: unknown) => x),
    manager: { transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)) },
  };
  const auditoria = new AuditoriaService({ manager: { insert: jest.fn() } } as never);
  const horseRepository = {
    findOne: jest.fn(() => Promise.resolve({ ...caballo })),
    manager: {
      // El caballo de estas pruebas no tiene veterinario asignado (regla del propietario).
      query: jest.fn((sql: string) =>
        Promise.resolve(
          sql.includes("role = 'vet'")
            ? []
            : [{ rol_caballo: 'rolCaballo' in opts ? opts.rolCaballo : 'vet', rol_org: null }],
        ),
      ),
    },
  };
  const documentos: Record<string, unknown>[] = [];
  const documentRepository = {
    create: jest.fn((x: Record<string, unknown>) => x),
    save: jest.fn((x: Record<string, unknown>) => { const d = { id: 'doc1', ...x }; documentos.push(d); return Promise.resolve(d); }),
  };
  const cloudinary = {
    upload: jest.fn(() => (opts.subidaFalla
      ? Promise.reject(new Error('sin cloudinary'))
      : Promise.resolve({ secure_url: 'https://res/foto.jpg', public_id: 'handicapp/documents/x' }))),
  };
  const svc = new MedicalService(
    recordRepository as never, auditoria, horseRepository as never, {} as never, {} as never,
    documentRepository as never, cloudinary as never,
  );
  return {
    svc, cloudinary, documentos,
    registros: () => guardados.filter((g) => g.entidad === MedicalRecord).map((g) => g.valor),
    auditorias: () => guardados.filter((g) => g.entidad === AuditEvent).map((g) => g.valor),
  };
}

const u = (id: string, role: string, extra: Partial<User> = {}) => ({ id, role, name: `Usuario ${id}`, ...extra }) as User;
const archivo = { buffer: Buffer.from('jpg'), mimetype: 'image/jpeg', size: 3, originalname: 'libreta.jpg' } as Express.Multer.File;
const dto = (x: Record<string, unknown> = {}) => ({ type: 'sanidad', name: 'AIE', date: '2026-11-20', ...x }) as never;

describe('crearDesdeFoto', () => {
  it('crea todos los registros con origen foto, la foto como documento y la auditoría lo dice', async () => {
    const s = servicio();
    const r = await s.svc.crearDesdeFoto('h1', [dto(), dto({ type: 'vacuna', name: 'Influenza', date: '2026-10-01' })], u('dueno', 'propietario'), archivo);

    expect(r.foto_guardada).toBe(true);
    expect(s.cloudinary.upload).toHaveBeenCalledWith(archivo, 'handicapp/documents', { maxLado: 2000 });
    expect(s.documentos[0]).toMatchObject({ horse_id: 'h1', file_type: 'image', url: 'https://res/foto.jpg' });
    expect(s.registros()).toHaveLength(2);
    for (const reg of s.registros()) {
      expect(reg).toMatchObject({ source: 'foto', document_id: 'doc1', recorded_by: 'dueno' });
    }
    // El alta normal sigue calculando el vencimiento (AIE: 60 días).
    expect(s.registros()[0].next_due).toBe('2027-01-19');

    const auds = s.auditorias();
    expect(auds).toHaveLength(2);
    expect(auds[0]).toMatchObject({ entity_type: 'registro_sanitario', action: 'alta', actor_id: 'dueno' });
    expect(auds[0].changes).toMatchObject({ origen: { antes: null, despues: 'foto' }, documento: { antes: null, despues: 'doc1' } });
    expect(String(auds[0].detail)).toMatch(/foto/);
  });

  it('un propietario que confirma NO firma como veterinario', async () => {
    const s = servicio();
    await s.svc.crearDesdeFoto('h1', [dto({ notes: 'Veterinario según el documento: Juan Pérez (mat. 123)' })], u('dueno', 'propietario'), archivo);
    expect(s.auditorias()[0]).toMatchObject({ actor_role: 'propietario', actor_vet_license: null, actor_vet_status: null });
  });

  it('un veterinario con matrícula aprobada que confirma queda como firmante, con su matrícula', async () => {
    const s = servicio();
    const vet = u('vet', 'veterinario', { vet_license_number: 'MP 999', vet_province: 'Buenos Aires', vet_license_status: 'approved' });
    await s.svc.crearDesdeFoto('h1', [dto()], vet, archivo);
    expect(s.registros()[0].recorded_by).toBe('vet');
    expect(s.auditorias()[0]).toMatchObject({ actor_role: 'veterinario', actor_vet_license: 'MP 999', actor_vet_status: 'approved' });
  });

  it('un veterinario con matrícula pendiente queda con su estado pendiente (no verificado)', async () => {
    const s = servicio();
    await s.svc.crearDesdeFoto('h1', [dto()], u('vet', 'veterinario', { vet_license_status: 'pending', vet_license_number: '1' }), archivo);
    expect(s.auditorias()[0]).toMatchObject({ actor_vet_status: 'pending' });
  });

  it('si no se puede guardar la foto, los registros se cargan igual sin adjunto', async () => {
    const s = servicio({ subidaFalla: true });
    const r = await s.svc.crearDesdeFoto('h1', [dto()], u('dueno', 'propietario'), archivo);
    expect(r.foto_guardada).toBe(false);
    expect(s.registros()[0]).toMatchObject({ source: 'foto', document_id: null });
    expect(s.auditorias()[0].changes).not.toHaveProperty('documento');
  });

  it('jinete y peón no pueden cargar por foto', async () => {
    for (const rol of ['jinete', 'peon']) {
      const s = servicio();
      await expect(s.svc.crearDesdeFoto('h1', [dto()], u('j', rol), archivo)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(s.svc.assertPuedeCargarPorFoto('h1', u('j', rol))).rejects.toBeInstanceOf(ForbiddenException);
      expect(s.cloudinary.upload).not.toHaveBeenCalled();
    }
  });

  it('sin acceso al caballo, tampoco', async () => {
    const s = servicio({ rolCaballo: null });
    await expect(s.svc.crearDesdeFoto('h1', [dto()], u('otro', 'propietario'), archivo)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('el alta a mano queda como manual y sin origen en la auditoría', async () => {
    const s = servicio();
    await s.svc.create('h1', dto(), u('dueno', 'propietario'));
    expect(s.registros()[0].source).toBeUndefined(); // default de la columna: 'manual'
    expect(s.auditorias()[0].changes).not.toHaveProperty('origen');
  });
});

describe('registrosConfirmados', () => {
  it('acepta la lista como JSON (multipart) y valida cada registro como un alta normal', () => {
    const r = registrosConfirmados(JSON.stringify([{ type: 'vacuna', name: ' Influenza ', date: '2026-11-01', extra: 'x' }]));
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe('Influenza');
  });

  it('rechaza lista vacía, JSON roto, más de 30 o un registro sin fecha', () => {
    expect(() => registrosConfirmados('[]')).toThrow(BadRequestException);
    expect(() => registrosConfirmados('{roto')).toThrow(BadRequestException);
    expect(() => registrosConfirmados(Array.from({ length: 31 }, () => ({ type: 'vacuna', name: 'x', date: '2026-01-01' })))).toThrow(BadRequestException);
    expect(() => registrosConfirmados([{ type: 'vacuna', name: 'x', date: '' }])).toThrow(/Registro 1/);
    expect(() => registrosConfirmados([{ type: 'magia', name: 'x', date: '2026-01-01' }])).toThrow(BadRequestException);
  });
});
