import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { MedicalRecord } from './medical-record.entity';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { assertAccesoCaballo } from '../common/acceso-caballo';
import { rolExportaLibreta } from '../common/permisos';
import type { User } from '../auth/user.entity';
import {
  libretaCsv,
  libretaExport,
  type EquinoEntrada,
  type FotoAlta,
  type LibretaExport,
} from './libreta-export';

export type FormatoExport = 'json' | 'csv';

/** Tope de caballos por exportación de una caballeriza (una consulta por lote). */
const MAX_CABALLOS_ORG = 2000;

/**
 * Arma la exportación de la libreta de un caballo o de una caballeriza entera
 * y deja constancia en la auditoría (quién exportó qué y en qué formato).
 */
@Injectable()
export class LibretaExportService {
  constructor(
    @InjectRepository(Horse) private readonly horses: Repository<Horse>,
    @InjectRepository(HorseUser) private readonly horseUsers: Repository<HorseUser>,
    @InjectRepository(MedicalRecord) private readonly records: Repository<MedicalRecord>,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Un caballo: quien tiene acceso a la ficha completa. Jinete y peón no:
   * trabajan con el caballo pero no ven la ficha ni datos de los titulares.
   */
  async deCaballo(horseId: string, user: User, formato: FormatoExport) {
    if (!rolExportaLibreta(user.role)) {
      throw new ForbiddenException('No podés exportar la libreta sanitaria');
    }
    const horse = await this.horses.findOne({
      where: { id: horseId },
      relations: ['owner', 'establishment', 'breed'],
    });
    if (!horse) throw new NotFoundException('Caballo no encontrado');
    await assertAccesoCaballo(this.horses.manager, horse, user);

    const doc = libretaExport(await this.entradas([horse]), user);
    await this.auditoria.registrar(user, {
      entidad: 'libreta',
      accion: 'exportacion',
      horseId: horse.id,
      organizationId: horse.organization_id,
      cambios: { formato: { antes: null, despues: formato } },
    });
    return this.salida(doc, formato, `libreta-sanitaria-${nombreArchivo(horse.name)}`);
  }

  /** Toda la caballeriza: lo valida el guard (admin de la organización). */
  async deOrganizacion(orgId: string, user: User, formato: FormatoExport) {
    const org: { name: string }[] = await this.horses.query(`SELECT name FROM organizations WHERE id = $1`, [orgId]);
    if (!org[0]) throw new NotFoundException('Caballeriza no encontrada');
    const horses = await this.horses.find({
      where: { organization_id: orgId },
      relations: ['owner', 'establishment', 'breed'],
      order: { name: 'ASC' },
      take: MAX_CABALLOS_ORG,
    });
    const doc = libretaExport(await this.entradas(horses), user);
    await this.auditoria.registrar(user, {
      entidad: 'libreta',
      accion: 'exportacion',
      entidadId: orgId,
      organizationId: orgId,
      cambios: { formato: { antes: null, despues: formato }, caballos: { antes: null, despues: horses.length } },
    });
    return this.salida(doc, formato, `libreta-sanitaria-${nombreArchivo(org[0].name)}`);
  }

  private salida(doc: LibretaExport, formato: FormatoExport, base: string) {
    return formato === 'csv'
      ? { contenido: libretaCsv(doc), tipo: 'text/csv; charset=utf-8', archivo: `${base}.csv` }
      : { contenido: JSON.stringify(doc, null, 2), tipo: 'application/json; charset=utf-8', archivo: `${base}.json` };
  }

  /** Todo lo que hace falta para exportar estos caballos, en pocas consultas. */
  private async entradas(horses: Horse[]): Promise<EquinoEntrada[]> {
    if (horses.length === 0) return [];
    const ids = horses.map((h) => h.id);
    const orgIds = [...new Set(horses.map((h) => h.organization_id).filter((x): x is string => !!x))];

    const [registros, duenios, orgs] = await Promise.all([
      this.records.find({ where: { horse_id: In(ids) }, order: { date: 'DESC' } }),
      this.horseUsers.find({ where: { horse_id: In(ids), role: 'owner' }, relations: ['user'] }),
      orgIds.length
        ? (this.horses.query(
            `SELECT o.id, o.name, o.renspa, u.cuit AS titular_cuit
               FROM organizations o LEFT JOIN users u ON u.id = o.owner_id
              WHERE o.id = ANY($1)`,
            [orgIds],
          ) as Promise<{ id: string; name: string; renspa: string | null; titular_cuit: string | null }[]>)
        : Promise.resolve([]),
    ]);
    const altas = await this.auditoria.altasDe('registro_sanitario', registros.map((r) => r.id));
    const fotoAlta = new Map<string, FotoAlta>(altas.map((a) => [a.entity_id as string, a]));

    return horses.map((horse) => ({
      horse,
      caballeriza: orgs.find((o) => o.id === horse.organization_id) ?? null,
      copropietarios: duenios
        .filter((d) => d.horse_id === horse.id)
        .map((d) => ({
          id: d.user_id,
          nombre: d.user?.name ?? '',
          porcentaje: d.percentage != null ? Number(d.percentage) : null,
        })),
      registros: registros.filter((r) => r.horse_id === horse.id),
      altas: fotoAlta,
    }));
  }
}

function nombreArchivo(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 60) || 'export';
}
