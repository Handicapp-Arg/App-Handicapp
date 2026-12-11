import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, IsNull, Repository } from 'typeorm';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { HorseUser } from '../horses/horse-user.entity';
import { HorseMovement } from '../horses/horse-movement.entity';
import { Pedigree } from '../pedigree/entities/pedigree.entity';
import { AppointmentType, ServiceAppointment } from '../agenda/service-appointment.entity';
import { Organization } from '../organizations/organization.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/notification.entity';
import { assertAccesoCaballo, condicionAccesoCaballo } from '../common/acceso-caballo';
import { puedeFirmar } from '../common/permisos';
import { diaEnZona, diasEntre, sumarDiasISO } from '../common/fechas';
import {
  BreedingSeason,
  Foaling,
  PregnancyCheck,
  ReproductiveProfile,
  ReproductiveService,
} from './entidades';
import {
  ActualizarPerfilDto,
  ActualizarServicioDto,
  ControlDto,
  PartoDto,
  PerfilDto,
  ServicioDto,
  TemporadaDto,
} from './dto';
import {
  AVISOS_PARTO_DIAS,
  CONTROLES_SUGERIDOS,
  ESTADOS_ABIERTOS,
  controlesSugeridos,
  diasPostServicio,
  estadoServicio,
  estadoYegua,
  fechaProbableParto,
  proximoControl,
  resumenTemporada,
  temporadaVigente,
  ventanaParto,
  type ControlSugerido,
  type EstadoServicio,
  type EstadoYegua,
  type ResumenTemporada,
  type Temporada,
} from './ciclo';
import {
  assertRolVeReproduccion,
  nivelReproduccion,
  puedeCargar,
  puedeModificar,
  type NivelReproduccion,
} from './permisos';

// ─── Lo que devuelve la API. Espeja `packages/shared/src/reproduccion.ts`. ───

export interface CaballoMini {
  id: string;
  name: string;
  image_url: string | null;
  sex: string | null;
  owner_id: string;
  owner_name: string | null;
  organization_id: string | null;
}

export interface ControlVista {
  id: string;
  check_date: string;
  dias_post_servicio: number;
  result: string;
  embryos: number | null;
  heartbeat: boolean | null;
  vet_name: string | null;
  notes: string | null;
  certificado: boolean;
  created_by: string;
}

export interface PartoVista {
  id: string;
  foaling_date: string;
  result: string;
  sex: string | null;
  color: string | null;
  notes: string | null;
  certificado: boolean;
  foal: { id: string; name: string } | null;
}

export interface CicloVista {
  id: string;
  organization_id: string | null;
  mare: CaballoMini;
  /** Padrillo: de la app (`id`) o de afuera (solo nombre). */
  stallion: { id: string | null; name: string };
  recipient: CaballoMini | null;
  service_date: string;
  type: string;
  vet_name: string | null;
  notes: string | null;
  status: EstadoServicio;
  certificado: boolean;
  created_by: string;
  dias_post_servicio: number;
  fecha_probable_parto: string;
  ventana_parto: { desde: string; hasta: string };
  /** Días que faltan a la fecha probable (negativo si ya pasó). */
  dias_para_parto: number;
  controles: ControlVista[];
  controles_sugeridos: ControlSugerido[];
  proximo_control: ControlSugerido | null;
  parto: PartoVista | null;
  puede_modificar: boolean;
}

export interface PerfilVista {
  id: string;
  horse: CaballoMini;
  organization_id: string | null;
  kind: string;
  available_for_service: boolean;
  service_price: number | null;
  service_currency: string | null;
  notes: string | null;
  /** Yegua/receptora: estado calculado. Null para padrillos. */
  estado: EstadoYegua | null;
  /** Yegua/receptora: el ciclo que define el estado (resumido). */
  ciclo_actual: Pick<CicloVista, 'id' | 'service_date' | 'status' | 'fecha_probable_parto' | 'dias_para_parto' | 'proximo_control' | 'dias_post_servicio'> | null;
  /** Padrillo: servicios en la temporada vigente. */
  servicios_temporada: number;
}

export interface Plantel {
  nivel: { gestiona: boolean; carga: boolean };
  temporada: Temporada;
  padrillos: PerfilVista[];
  yeguas: PerfilVista[];
  receptoras: PerfilVista[];
}

export interface FichaReproduccion {
  horse: CaballoMini;
  nivel: NivelReproduccion;
  perfil: Omit<PerfilVista, 'horse'> | null;
  estado: EstadoYegua | null;
  temporada: Temporada;
  /** Ciclos como yegua (servida o receptora), del más nuevo al más viejo. */
  ciclos: CicloVista[];
  /** Si es padrillo: sus servicios de la temporada vigente. */
  servicios_padrillo: CicloVista[];
}

export interface ResumenReproduccion {
  temporada: Temporada;
  resumen: ResumenTemporada;
  servicios_hoy: CicloVista[];
  controles: { ciclo: CicloVista; control: ControlSugerido; cuando: 'vencido' | 'hoy' | 'proximo' }[];
  proximas_a_parir: CicloVista[];
  ultimos_nacimientos: CicloVista[];
}

export interface AccesoReproduccion {
  ve: boolean;
  carga: boolean;
  gestiona: boolean;
  organizaciones: { id: string; name: string }[];
}

const TIPO_TEXTO: Record<string, string> = {
  monta_natural: 'monta natural',
  ia_fresco: 'inseminación con semen fresco',
  ia_refrigerado: 'inseminación con semen refrigerado',
  ia_congelado: 'inseminación con semen congelado',
  transferencia_embrionaria: 'transferencia embrionaria',
};

const RESULTADO_TEXTO: Record<string, string> = {
  preñada: 'preñada',
  vacia: 'vacía',
  dudosa: 'dudosa',
  reabsorcion: 'reabsorción',
};

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function diaCorto(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MES[m - 1] ?? ''}`.trim();
}

/** 10:00 en Argentina (UTC-3) del día dado: hora razonable para un turno sugerido. */
function turnoDelDia(dia: string): Date {
  return new Date(`${dia}T13:00:00.000Z`);
}

@Injectable()
export class ReproduccionService {
  private readonly logger = new Logger(ReproduccionService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(ReproductiveProfile)
    private readonly perfilRepo: Repository<ReproductiveProfile>,
    @InjectRepository(ReproductiveService)
    private readonly servicioRepo: Repository<ReproductiveService>,
    @InjectRepository(PregnancyCheck)
    private readonly controlRepo: Repository<PregnancyCheck>,
    @InjectRepository(Foaling)
    private readonly partoRepo: Repository<Foaling>,
    @InjectRepository(BreedingSeason)
    private readonly temporadaRepo: Repository<BreedingSeason>,
    @InjectRepository(Horse)
    private readonly horseRepo: Repository<Horse>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {}

  private get manager(): EntityManager {
    return this.dataSource.manager;
  }

  private hoy(): string {
    return diaEnZona(new Date());
  }

  // ─── Acceso ────────────────────────────────────────────────────────────────

  /** Haras que el usuario administra (dueño o admin/staff/encargado). */
  async harasQueGestiona(user: User): Promise<{ id: string; name: string }[]> {
    if (user.role === 'veterinario' || user.role === 'jinete' || user.role === 'peon') return [];
    if (user.role === 'admin') {
      return this.manager.query(
        `SELECT id, name FROM organizations WHERE org_type = 'haras' AND status <> 'suspended' ORDER BY name`,
      );
    }
    return this.manager.query(
      `SELECT o.id, o.name FROM organizations o
        WHERE o.org_type = 'haras' AND o.status <> 'suspended'
          AND (o.owner_id = $1 OR EXISTS (
                SELECT 1 FROM organization_members om
                 WHERE om.organization_id = o.id AND om.user_id = $1
                   AND om.role_in_org IN ('admin', 'staff', 'encargado')))
        ORDER BY o.name`,
      [user.id],
    );
  }

  /**
   * Qué puede hacer el usuario con la reproducción en general: si ve la
   * sección, si carga y qué haras administra. El menú y el "+" preguntan acá.
   */
  async acceso(user: User): Promise<AccesoReproduccion> {
    const nada = { ve: false, carga: false, gestiona: false, organizaciones: [] };
    if (user.role === 'jinete' || user.role === 'peon') return nada;
    const organizaciones = await this.harasQueGestiona(user);
    const gestiona = organizaciones.length > 0;
    if (gestiona || user.role === 'admin') {
      return { ve: true, carga: true, gestiona, organizaciones };
    }
    // El módulo es del haras y del veterinario: el propietario, y el
    // establecimiento o encargado de una caballeriza que no es haras, no lo ven.
    if (user.role !== 'veterinario') return nada;
    // Veterinario: ve la sección si tiene algún caballo asignado con datos
    // reproductivos (perfil o servicio).
    const acc = condicionAccesoCaballo('h', user);
    const hay = await this.horseRepo
      .createQueryBuilder('h')
      .where('h.deleted_at IS NULL')
      .andWhere(acc.sql, acc.params)
      .andWhere(
        `(EXISTS (SELECT 1 FROM reproductive_profiles rp WHERE rp.horse_id = h.id)
          OR EXISTS (SELECT 1 FROM reproductive_services rs WHERE rs.mare_id = h.id OR rs.recipient_mare_id = h.id))`,
      )
      .getCount();
    const ve = hay > 0;
    return { ve, carga: ve && user.role === 'veterinario', gestiona: false, organizaciones: [] };
  }

  private async caballo(id: string): Promise<Horse> {
    const h = await this.horseRepo.findOne({ where: { id, deleted_at: IsNull() } });
    if (!h) throw new NotFoundException('Caballo no encontrado');
    return h;
  }

  // ─── Temporada ─────────────────────────────────────────────────────────────

  private async temporadasDe(orgIds: string[]): Promise<BreedingSeason[]> {
    if (!orgIds.length) return [];
    return this.temporadaRepo.find({ where: { organization_id: In(orgIds) } });
  }

  async temporadaDeOrg(orgId: string | null, dia = this.hoy()): Promise<Temporada> {
    const cargadas = orgId ? await this.temporadasDe([orgId]) : [];
    return temporadaVigente(cargadas, dia);
  }

  async listarTemporadas(orgId: string, user: User) {
    await this.assertGestionaOrg(orgId, user);
    const cargadas = await this.temporadaRepo.find({
      where: { organization_id: orgId },
      order: { start_date: 'DESC' },
    });
    return { vigente: temporadaVigente(cargadas, this.hoy()), cargadas };
  }

  async guardarTemporada(orgId: string, dto: TemporadaDto, user: User): Promise<BreedingSeason> {
    await this.assertGestionaOrg(orgId, user);
    if (dto.end_date <= dto.start_date) {
      throw new BadRequestException('La temporada tiene que terminar después de empezar');
    }
    if (diasEntre(dto.start_date, dto.end_date) > 366) {
      throw new BadRequestException('Una temporada no puede durar más de un año');
    }
    const pisa = await this.temporadaRepo
      .createQueryBuilder('t')
      .where('t.organization_id = :orgId', { orgId })
      .andWhere('t.start_date <= :fin AND t.end_date >= :ini', { ini: dto.start_date, fin: dto.end_date })
      .getMany();
    // Se reemplaza la que se superpone (editar = volver a guardar las fechas).
    if (pisa.length) await this.temporadaRepo.remove(pisa);
    return this.temporadaRepo.save(
      this.temporadaRepo.create({ organization_id: orgId, name: dto.name, start_date: dto.start_date, end_date: dto.end_date }),
    );
  }

  async borrarTemporada(orgId: string, id: string, user: User): Promise<void> {
    await this.assertGestionaOrg(orgId, user);
    const r = await this.temporadaRepo.delete({ id, organization_id: orgId });
    if (!r.affected) throw new NotFoundException('Temporada no encontrada');
  }

  private async assertGestionaOrg(orgId: string, user: User): Promise<void> {
    const orgs = await this.harasQueGestiona(user);
    if (!orgs.some((o) => o.id === orgId)) {
      throw new ForbiddenException('Solo quien administra el haras puede hacer esto');
    }
  }

  // ─── Plantel ───────────────────────────────────────────────────────────────

  async guardarPerfil(dto: PerfilDto, user: User): Promise<PerfilVista> {
    const horse = await this.caballo(dto.horse_id);
    const nivel = await nivelReproduccion(this.manager, horse, user);
    if (nivel !== 'gestion') {
      throw new ForbiddenException('Solo el haras arma su plantel reproductivo');
    }
    this.assertSexoCompatible(horse, dto.kind);

    let perfil = await this.perfilRepo.findOne({ where: { horse_id: horse.id } });
    if (!perfil) perfil = this.perfilRepo.create({ horse_id: horse.id, created_by: user.id });
    perfil.organization_id = horse.organization_id;
    perfil.kind = dto.kind;
    perfil.available_for_service = dto.available_for_service ?? perfil.available_for_service ?? true;
    perfil.service_price = dto.kind === 'padrillo' && dto.service_price != null ? String(dto.service_price) : null;
    perfil.service_currency = perfil.service_price != null ? (dto.service_currency ?? 'USD') : null;
    perfil.notes = dto.notes ?? null;
    const saved = await this.perfilRepo.save(perfil);
    return (await this.vistasPerfiles([saved]))[0];
  }

  async actualizarPerfil(id: string, dto: ActualizarPerfilDto, user: User): Promise<PerfilVista> {
    const perfil = await this.perfilRepo.findOne({ where: { id } });
    if (!perfil) throw new NotFoundException('No está en el plantel');
    const horse = await this.caballo(perfil.horse_id);
    const nivel = await nivelReproduccion(this.manager, horse, user);
    if (nivel !== 'gestion') throw new ForbiddenException('Solo el haras edita su plantel');
    if (dto.kind) {
      this.assertSexoCompatible(horse, dto.kind);
      perfil.kind = dto.kind;
    }
    if (dto.available_for_service !== undefined) perfil.available_for_service = dto.available_for_service;
    if (dto.service_price !== undefined) {
      perfil.service_price = dto.service_price == null ? null : String(dto.service_price);
    }
    if (dto.service_currency !== undefined) perfil.service_currency = dto.service_currency;
    if (perfil.kind !== 'padrillo' || perfil.service_price == null) {
      perfil.service_price = null;
      perfil.service_currency = null;
    } else if (!perfil.service_currency) {
      perfil.service_currency = 'USD';
    }
    if (dto.notes !== undefined) perfil.notes = dto.notes;
    const saved = await this.perfilRepo.save(perfil);
    return (await this.vistasPerfiles([saved]))[0];
  }

  async quitarPerfil(id: string, user: User): Promise<void> {
    const perfil = await this.perfilRepo.findOne({ where: { id } });
    if (!perfil) throw new NotFoundException('No está en el plantel');
    const horse = await this.caballo(perfil.horse_id);
    const nivel = await nivelReproduccion(this.manager, horse, user);
    if (nivel !== 'gestion') throw new ForbiddenException('Solo el haras edita su plantel');
    // Los servicios quedan: son historia de la yegua, no del plantel.
    await this.perfilRepo.remove(perfil);
  }

  private assertSexoCompatible(horse: Horse, kind: string): void {
    if (kind === 'padrillo' && horse.sex === 'hembra') {
      throw new BadRequestException(`${horse.name} es hembra: no puede ser padrillo`);
    }
    if (kind === 'padrillo' && horse.sex === 'castrado') {
      throw new BadRequestException(`${horse.name} está castrado: no puede ser padrillo`);
    }
    if (kind !== 'padrillo' && horse.sex && horse.sex !== 'hembra') {
      throw new BadRequestException(`${horse.name} es macho: no puede ser ${kind === 'yegua' ? 'yegua madre' : 'receptora'}`);
    }
  }

  /**
   * Los haras que el usuario gestiona; 403 si no ve el módulo (ni gestiona un
   * haras ni es veterinario o admin). Es la puerta de los listados.
   */
  private async harasDeQuienVe(user: User): Promise<{ id: string; name: string }[]> {
    assertRolVeReproduccion(user, true); // jinete y peón, sin consultar nada
    const harasOrgs = await this.harasQueGestiona(user);
    assertRolVeReproduccion(user, harasOrgs.length > 0);
    return harasOrgs;
  }

  /** El plantel que el usuario ve, agrupado. `orgId` filtra un haras. */
  async plantel(user: User, orgId?: string): Promise<Plantel> {
    const harasOrgs = await this.harasDeQuienVe(user);
    const acc = condicionAccesoCaballo('h', user);
    const qb = this.perfilRepo
      .createQueryBuilder('p')
      .innerJoin('p.horse', 'h')
      .where('h.deleted_at IS NULL')
      .andWhere(acc.sql, acc.params);
    if (orgId) qb.andWhere('h.organization_id = :orgId', { orgId });
    const perfiles = await qb.getMany();
    const vistas = await this.vistasPerfiles(perfiles);
    const orgTemporada = orgId ?? harasOrgs[0]?.id ?? null;
    const porNombre = (a: PerfilVista, b: PerfilVista) => a.horse.name.localeCompare(b.horse.name, 'es');
    return {
      nivel: {
        gestiona: harasOrgs.length > 0 && (!orgId || harasOrgs.some((o) => o.id === orgId)),
        carga: harasOrgs.length > 0 || user.role === 'veterinario' || user.role === 'admin',
      },
      temporada: await this.temporadaDeOrg(orgTemporada),
      padrillos: vistas.filter((v) => v.kind === 'padrillo').sort(porNombre),
      yeguas: vistas.filter((v) => v.kind === 'yegua').sort(porNombre),
      receptoras: vistas.filter((v) => v.kind === 'receptora').sort(porNombre),
    };
  }

  private async vistasPerfiles(perfiles: ReproductiveProfile[]): Promise<PerfilVista[]> {
    if (!perfiles.length) return [];
    const horseIds = perfiles.map((p) => p.horse_id);
    const caballos = await this.caballosMini(horseIds);
    const hoy = this.hoy();

    // Último ciclo como gestante de cada yegua/receptora.
    const hembras = perfiles.filter((p) => p.kind !== 'padrillo').map((p) => p.horse_id);
    const ultimos = await this.ultimosCiclosComoGestante(hembras);

    // Servicios de la temporada de cada padrillo (temporada de su haras).
    const padrillos = perfiles.filter((p) => p.kind === 'padrillo');
    const cuentaPadrillo = new Map<string, number>();
    for (const p of padrillos) {
      const t = await this.temporadaDeOrg(p.organization_id, hoy);
      cuentaPadrillo.set(
        p.horse_id,
        await this.servicioRepo
          .createQueryBuilder('s')
          .where('s.stallion_id = :id', { id: p.horse_id })
          .andWhere('s.service_date BETWEEN :d AND :h', { d: t.desde, h: t.hasta })
          .getCount(),
      );
    }

    return perfiles
      .filter((p) => caballos.has(p.horse_id))
      .map((p) => {
        const ciclo = ultimos.get(p.horse_id) ?? null;
        return {
          id: p.id,
          horse: caballos.get(p.horse_id)!,
          organization_id: p.organization_id,
          kind: p.kind,
          available_for_service: p.available_for_service,
          service_price: p.service_price == null ? null : Number(p.service_price),
          service_currency: p.service_currency,
          notes: p.notes,
          estado: p.kind === 'padrillo' ? null : estadoYegua(ciclo ? { service_date: ciclo.service_date, status: ciclo.status, foaling_date: ciclo.parto?.foaling_date ?? null } : null, hoy),
          ciclo_actual: ciclo
            ? {
                id: ciclo.id,
                service_date: ciclo.service_date,
                status: ciclo.status,
                fecha_probable_parto: ciclo.fecha_probable_parto,
                dias_para_parto: ciclo.dias_para_parto,
                proximo_control: ciclo.proximo_control,
                dias_post_servicio: ciclo.dias_post_servicio,
              }
            : null,
          servicios_temporada: cuentaPadrillo.get(p.horse_id) ?? 0,
        };
      });
  }

  /**
   * El último ciclo de cada yegua como GESTANTE: la servida, salvo en una
   * transferencia embrionaria, donde gesta la receptora.
   */
  private async ultimosCiclosComoGestante(horseIds: string[]): Promise<Map<string, CicloVista>> {
    const res = new Map<string, CicloVista>();
    if (!horseIds.length) return res;
    const servicios = await this.servicioRepo
      .createQueryBuilder('s')
      .where(
        `((s.type <> 'transferencia_embrionaria' AND s.mare_id IN (:...ids))
          OR (s.type = 'transferencia_embrionaria' AND s.recipient_mare_id IN (:...ids)))`,
        { ids: horseIds },
      )
      .orderBy('s.service_date', 'DESC')
      .addOrderBy('s.created_at', 'DESC')
      .getMany();
    const elegidos: ReproductiveService[] = [];
    const vistos = new Set<string>();
    for (const s of servicios) {
      const gestante = s.type === 'transferencia_embrionaria' ? s.recipient_mare_id! : s.mare_id;
      if (vistos.has(gestante)) continue;
      vistos.add(gestante);
      elegidos.push(s);
    }
    const vistas = await this.vistasCiclos(elegidos, null);
    for (const v of vistas) {
      const gestante = v.type === 'transferencia_embrionaria' ? v.recipient!.id : v.mare.id;
      res.set(gestante, v);
    }
    return res;
  }

  private async caballosMini(ids: string[]): Promise<Map<string, CaballoMini>> {
    const res = new Map<string, CaballoMini>();
    const unicos = [...new Set(ids.filter(Boolean))];
    if (!unicos.length) return res;
    const filas: CaballoMini[] = await this.manager.query(
      `SELECT h.id, h.name, h.image_url, h.sex::text AS sex, h.owner_id, u.name AS owner_name, h.organization_id
         FROM horses h LEFT JOIN users u ON u.id = h.owner_id
        WHERE h.id = ANY($1::uuid[]) AND h.deleted_at IS NULL`,
      [unicos],
    );
    for (const f of filas) res.set(f.id, f);
    return res;
  }

  // ─── Vista de ciclos ───────────────────────────────────────────────────────

  /**
   * Arma la vista completa de varios servicios (controles, parto, potrillo,
   * fechas calculadas) con cuatro consultas en total. `user` decide
   * `puede_modificar`; null = no se calcula (false).
   */
  private async vistasCiclos(
    servicios: ReproductiveService[],
    user: User | null,
    niveles?: Map<string, NivelReproduccion>,
  ): Promise<CicloVista[]> {
    if (!servicios.length) return [];
    const ids = servicios.map((s) => s.id);
    const [controles, partos, caballos] = await Promise.all([
      this.controlRepo.find({ where: { service_id: In(ids) }, order: { check_date: 'ASC', created_at: 'ASC' } }),
      this.partoRepo.find({ where: { service_id: In(ids) }, relations: ['foal'] }),
      this.caballosMini(
        servicios.flatMap((s) => [s.mare_id, s.recipient_mare_id, s.stallion_id].filter((x): x is string => !!x)),
      ),
    ]);
    const hoy = this.hoy();
    const ctrlPor = new Map<string, PregnancyCheck[]>();
    for (const c of controles) {
      const l = ctrlPor.get(c.service_id);
      if (l) l.push(c);
      else ctrlPor.set(c.service_id, [c]);
    }
    const partoPor = new Map(partos.map((p) => [p.service_id, p]));

    const out: CicloVista[] = [];
    for (const s of servicios) {
      const mare = caballos.get(s.mare_id);
      if (!mare) continue;
      const cs = ctrlPor.get(s.id) ?? [];
      const parto = partoPor.get(s.id) ?? null;
      const status = estadoServicio(cs, parto);
      const sugeridos = controlesSugeridos(s.service_date, cs, status, hoy);
      const stallion = s.stallion_id ? caballos.get(s.stallion_id) : null;
      const fpp = fechaProbableParto(s.service_date);
      const nivel = niveles?.get(s.mare_id);
      out.push({
        id: s.id,
        organization_id: s.organization_id,
        mare,
        stallion: { id: s.stallion_id, name: stallion?.name ?? s.stallion_name ?? 'Padrillo sin nombre' },
        recipient: s.recipient_mare_id ? (caballos.get(s.recipient_mare_id) ?? null) : null,
        service_date: s.service_date,
        type: s.type,
        vet_name: s.vet_name,
        notes: s.notes,
        status,
        certificado: !!s.certified_at,
        created_by: s.created_by,
        dias_post_servicio: diasPostServicio(s.service_date, parto?.foaling_date ?? hoy),
        fecha_probable_parto: fpp,
        ventana_parto: ventanaParto(s.service_date),
        dias_para_parto: diasEntre(hoy, fpp),
        controles: cs.map((c) => ({
          id: c.id,
          check_date: c.check_date,
          dias_post_servicio: diasPostServicio(s.service_date, c.check_date),
          result: c.result,
          embryos: c.embryos,
          heartbeat: c.heartbeat,
          vet_name: c.vet_name,
          notes: c.notes,
          certificado: !!c.certified_at,
          created_by: c.created_by,
        })),
        controles_sugeridos: sugeridos,
        proximo_control: proximoControl(sugeridos),
        parto: parto
          ? {
              id: parto.id,
              foaling_date: parto.foaling_date,
              result: parto.result,
              sex: parto.sex,
              color: parto.color,
              notes: parto.notes,
              certificado: !!parto.certified_at,
              foal: parto.foal && !parto.foal.deleted_at ? { id: parto.foal.id, name: parto.foal.name } : null,
            }
          : null,
        puede_modificar: !!user && !!nivel && puedeModificar(nivel, s, user),
      });
    }
    return out;
  }

  // ─── Ficha del caballo ─────────────────────────────────────────────────────

  async ficha(horseId: string, user: User): Promise<FichaReproduccion> {
    const horse = await this.caballo(horseId);
    const nivel = await nivelReproduccion(this.manager, horse, user);
    const perfil = await this.perfilRepo.findOne({ where: { horse_id: horseId } });
    const [vistaPerfil] = perfil ? await this.vistasPerfiles([perfil]) : [];
    const temporada = await this.temporadaDeOrg(perfil?.organization_id ?? horse.organization_id);

    const servicios = await this.servicioRepo.find({
      where: [{ mare_id: horseId }, { recipient_mare_id: horseId }],
      order: { service_date: 'DESC', created_at: 'DESC' },
    });
    const niveles = new Map<string, NivelReproduccion>([[horseId, nivel]]);
    for (const s of servicios) {
      if (niveles.has(s.mare_id)) continue;
      // Receptora: el ciclo es de otra yegua (la donante); su nivel manda.
      const n = await this.nivelSilencioso(s.mare_id, user);
      if (n) niveles.set(s.mare_id, n);
    }
    const ciclos = await this.vistasCiclos(servicios, user, niveles);

    let serviciosPadrillo: CicloVista[] = [];
    if (perfil?.kind === 'padrillo' || horse.sex === 'macho') {
      const comoPadrillo = await this.servicioRepo
        .createQueryBuilder('s')
        .innerJoin('s.mare', 'h')
        .where('s.stallion_id = :id', { id: horseId })
        .andWhere('s.service_date BETWEEN :d AND :hs', { d: temporada.desde, hs: temporada.hasta })
        .orderBy('s.service_date', 'DESC')
        .getMany();
      // De las yeguas ajenas solo se muestra lo que el usuario puede ver.
      const visibles: ReproductiveService[] = [];
      for (const s of comoPadrillo) {
        const n = await this.nivelSilencioso(s.mare_id, user);
        if (n) {
          niveles.set(s.mare_id, n);
          visibles.push(s);
        }
      }
      serviciosPadrillo = await this.vistasCiclos(visibles, user, niveles);
    }

    const { horse: caballoVista, ...restoPerfil } = vistaPerfil ?? ({} as PerfilVista);
    return {
      horse: caballoVista ?? (await this.caballosMini([horseId])).get(horseId)!,
      nivel,
      perfil: vistaPerfil ? restoPerfil : null,
      estado: vistaPerfil?.estado ?? (servicios.length ? estadoYegua(this.ultimoGestante(ciclos, horseId), this.hoy()) : null),
      temporada,
      ciclos,
      servicios_padrillo: serviciosPadrillo,
    };
  }

  private ultimoGestante(ciclos: CicloVista[], horseId: string) {
    const c = ciclos.find((x) => (x.type === 'transferencia_embrionaria' ? x.recipient?.id : x.mare.id) === horseId);
    return c ? { service_date: c.service_date, status: c.status, foaling_date: c.parto?.foaling_date ?? null } : null;
  }

  /** El nivel sobre un caballo, o null si no lo ve (sin tirar 403). */
  private async nivelSilencioso(horseId: string, user: User): Promise<NivelReproduccion | null> {
    try {
      const h = await this.caballo(horseId);
      return await nivelReproduccion(this.manager, h, user);
    } catch {
      return null;
    }
  }

  // ─── Servicios ─────────────────────────────────────────────────────────────

  /** Servicios que el usuario ve. Por defecto, los de la temporada vigente. */
  async listarServicios(
    user: User,
    q: { desde?: string; hasta?: string; estado?: string; organization_id?: string } = {},
  ): Promise<{ temporada: Temporada; ciclos: CicloVista[] }> {
    const harasOrgs = await this.harasDeQuienVe(user);
    const temporada = await this.temporadaDeOrg(q.organization_id ?? harasOrgs[0]?.id ?? null);
    const desde = q.desde ?? temporada.desde;
    const hasta = q.hasta ?? temporada.hasta;
    const servicios = await this.serviciosVisibles(user, (qb) => {
      qb.andWhere('s.service_date BETWEEN :d AND :hs', { d: desde, hs: hasta });
      if (q.organization_id) qb.andWhere('s.organization_id = :org', { org: q.organization_id });
    });
    let ciclos = await this.vistasCiclos(servicios, user, await this.nivelesDe(servicios, user, harasOrgs));
    if (q.estado) ciclos = ciclos.filter((c) => c.status === q.estado);
    return { temporada, ciclos };
  }

  /** Servicios cuya yegua (o receptora) el usuario ve, con un filtro extra. */
  private async serviciosVisibles(
    user: User,
    extra?: (qb: ReturnType<Repository<ReproductiveService>['createQueryBuilder']>) => void,
  ): Promise<ReproductiveService[]> {
    const acc = condicionAccesoCaballo('h', user);
    const qb = this.servicioRepo
      .createQueryBuilder('s')
      .innerJoin('s.mare', 'h')
      .where('h.deleted_at IS NULL')
      .andWhere(acc.sql, acc.params)
      .orderBy('s.service_date', 'DESC')
      .addOrderBy('s.created_at', 'DESC');
    extra?.(qb);
    return qb.getMany();
  }

  /**
   * Niveles por yegua sin una consulta por fila: gestión si la yegua está en
   * un haras que el usuario administra; si no, carga (veterinario) o lectura.
   */
  private async nivelesDe(
    servicios: ReproductiveService[],
    user: User,
    harasOrgs: { id: string }[],
  ): Promise<Map<string, NivelReproduccion>> {
    const res = new Map<string, NivelReproduccion>();
    if (!servicios.length) return res;
    const orgs = new Set(harasOrgs.map((o) => o.id));
    const caballos = await this.caballosMini(servicios.map((s) => s.mare_id));
    for (const [id, c] of caballos) {
      if (user.role === 'admin' || (c.organization_id && orgs.has(c.organization_id))) res.set(id, 'gestion');
      else res.set(id, user.role === 'veterinario' ? 'carga' : 'lectura');
    }
    return res;
  }

  async verServicio(id: string, user: User): Promise<CicloVista> {
    const s = await this.servicioRepo.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Servicio no encontrado');
    const nivel = await nivelReproduccion(this.manager, await this.caballo(s.mare_id), user);
    const [v] = await this.vistasCiclos([s], user, new Map([[s.mare_id, nivel]]));
    return v;
  }

  private async cargarServicio(id: string, user: User) {
    const s = await this.servicioRepo.findOne({ where: { id } });
    if (!s) throw new NotFoundException('Servicio no encontrado');
    const mare = await this.caballo(s.mare_id);
    const nivel = await nivelReproduccion(this.manager, mare, user);
    return { s, mare, nivel };
  }

  async crearServicio(dto: ServicioDto, user: User): Promise<CicloVista> {
    const mare = await this.caballo(dto.mare_id);
    const nivel = await nivelReproduccion(this.manager, mare, user);
    if (!puedeCargar(nivel)) {
      throw new ForbiddenException('Solo el haras o el veterinario cargan servicios');
    }
    if (mare.sex && mare.sex !== 'hembra') {
      throw new BadRequestException(`${mare.name} no es una yegua`);
    }
    const hoy = this.hoy();
    if (dto.service_date > hoy) throw new BadRequestException('El servicio no puede ser en el futuro');

    // Padrillo: de la app o de afuera.
    let stallion: Horse | null = null;
    if (dto.stallion_id) {
      stallion = await this.caballo(dto.stallion_id);
      if (stallion.sex === 'hembra' || stallion.sex === 'castrado') {
        throw new BadRequestException(`${stallion.name} no puede ser padrillo`);
      }
      await this.assertPuedeUsarPadrillo(stallion, mare, user);
    } else if (!dto.stallion_name) {
      throw new BadRequestException('Elegí el padrillo o escribí su nombre');
    }

    // Receptora: solo en transferencia embrionaria.
    let receptora: Horse | null = null;
    if (dto.type === 'transferencia_embrionaria') {
      if (!dto.recipient_mare_id) throw new BadRequestException('Elegí la receptora');
      if (dto.recipient_mare_id === mare.id) throw new BadRequestException('La receptora no puede ser la misma yegua');
      receptora = await this.caballo(dto.recipient_mare_id);
      if (receptora.sex && receptora.sex !== 'hembra') throw new BadRequestException(`${receptora.name} no es una yegua`);
      const nr = await nivelReproduccion(this.manager, receptora, user);
      if (!puedeCargar(nr)) throw new ForbiddenException('No podés cargar datos de esa receptora');
    } else if (dto.recipient_mare_id) {
      throw new BadRequestException('La receptora va solo en transferencia embrionaria');
    }

    const vet = await this.resolverVeterinario(user, dto.vet_id, dto.vet_name);

    const s = await this.servicioRepo.save(
      this.servicioRepo.create({
        organization_id: mare.organization_id,
        mare_id: mare.id,
        stallion_id: stallion?.id ?? null,
        stallion_name: stallion ? null : dto.stallion_name!,
        service_date: dto.service_date,
        type: dto.type,
        recipient_mare_id: receptora?.id ?? null,
        vet_id: vet.id,
        vet_name: vet.name,
        notes: dto.notes ?? null,
        status: 'servida',
        agenda: [],
        ...this.certificacion(user),
        created_by: user.id,
      }),
    );

    // Plantel: la yegua (y la receptora, y el padrillo propio) quedan marcados.
    await this.asegurarPerfil(mare, 'yegua', user);
    if (receptora) await this.asegurarPerfil(receptora, 'receptora', user);
    if (stallion && stallion.organization_id && stallion.organization_id === mare.organization_id) {
      await this.asegurarPerfil(stallion, 'padrillo', user);
    }

    await this.agendarControles(s, receptora ?? mare, user, hoy);

    const padrillo = stallion?.name ?? dto.stallion_name!;
    await this.avisar(mare, user, {
      title: `Servicio de ${mare.name}`,
      message: `${mare.name} fue servida con ${padrillo} (${TIPO_TEXTO[dto.type]}) el ${diaCorto(dto.service_date)}.`,
      ref_id: s.id,
    });

    return this.verServicio(s.id, user);
  }

  async actualizarServicio(id: string, dto: ActualizarServicioDto, user: User): Promise<CicloVista> {
    const { s, mare, nivel } = await this.cargarServicio(id, user);
    if (!puedeModificar(nivel, s, user)) throw new ForbiddenException('No podés editar este servicio');
    if (dto.service_date !== undefined) {
      if (dto.service_date > this.hoy()) throw new BadRequestException('El servicio no puede ser en el futuro');
      s.service_date = dto.service_date;
    }
    if (dto.stallion_id !== undefined || dto.stallion_name !== undefined) {
      if (dto.stallion_id) {
        const st = await this.caballo(dto.stallion_id);
        if (st.sex === 'hembra' || st.sex === 'castrado') throw new BadRequestException(`${st.name} no puede ser padrillo`);
        await this.assertPuedeUsarPadrillo(st, mare, user);
        s.stallion_id = st.id;
        s.stallion_name = null;
      } else if (dto.stallion_name) {
        s.stallion_id = null;
        s.stallion_name = dto.stallion_name;
      }
    }
    if (dto.type !== undefined) s.type = dto.type;
    if (dto.recipient_mare_id !== undefined) s.recipient_mare_id = dto.recipient_mare_id;
    if (s.type === 'transferencia_embrionaria' && !s.recipient_mare_id) {
      throw new BadRequestException('Elegí la receptora');
    }
    if (s.type !== 'transferencia_embrionaria') s.recipient_mare_id = null;
    if (dto.vet_name !== undefined) s.vet_name = dto.vet_name;
    if (dto.notes !== undefined) s.notes = dto.notes;
    await this.servicioRepo.save(s);
    return this.verServicio(s.id, user);
  }

  async borrarServicio(id: string, user: User): Promise<void> {
    const { s, nivel } = await this.cargarServicio(id, user);
    if (!puedeModificar(nivel, s, user)) throw new ForbiddenException('No podés borrar este servicio');
    const parto = await this.partoRepo.findOne({ where: { service_id: s.id } });
    if (parto) throw new BadRequestException('Tiene un parto registrado: borrá primero el parto');
    await this.limpiarAgenda(s, { soloPendientes: true });
    await this.servicioRepo.remove(s);
  }

  /** El padrillo es del mismo haras que la yegua, o el usuario entra a él. */
  private async assertPuedeUsarPadrillo(stallion: Horse, mare: Horse, user: User): Promise<void> {
    if (stallion.organization_id && stallion.organization_id === mare.organization_id) return;
    try {
      // Alcanza con entrar al caballo: quien carga el servicio ya pasó la
      // puerta del módulo por la yegua.
      await assertAccesoCaballo(this.manager, stallion, user);
    } catch {
      throw new ForbiddenException('No tenés acceso a ese padrillo: cargalo por nombre');
    }
  }

  private async resolverVeterinario(
    user: User,
    vetId?: string | null,
    vetName?: string | null,
  ): Promise<{ id: string | null; name: string | null }> {
    if (user.role === 'veterinario') return { id: user.id, name: user.name };
    if (vetId) {
      const vet = await this.userRepo.findOne({ where: { id: vetId } });
      if (!vet || vet.role !== 'veterinario') throw new BadRequestException('Ese usuario no es veterinario');
      return { id: vet.id, name: vet.name };
    }
    return { id: null, name: vetName ?? null };
  }

  /** Lo que carga un veterinario con matrícula aprobada queda certificado. */
  private certificacion(user: User): { certified_by: string | null; certified_at: Date | null } {
    return user.role === 'veterinario' && user.vet_license_status === 'approved'
      ? { certified_by: user.id, certified_at: new Date() }
      : { certified_by: null, certified_at: null };
  }

  private async asegurarPerfil(horse: Horse, kind: 'yegua' | 'receptora' | 'padrillo', user: User): Promise<void> {
    const existe = await this.perfilRepo.findOne({ where: { horse_id: horse.id } });
    if (existe) return;
    await this.perfilRepo
      .save(
        this.perfilRepo.create({
          horse_id: horse.id,
          organization_id: horse.organization_id,
          kind,
          available_for_service: kind === 'padrillo',
          created_by: user.id,
        }),
      )
      .catch((err) => {
        // Otro alta simultánea ya lo marcó (índice único): no es un error.
        if ((err as { code?: string })?.code !== '23505') throw err;
      });
  }

  // ─── Agenda ────────────────────────────────────────────────────────────────

  /** Pone en la agenda los controles sugeridos que todavía no pasaron. */
  private async agendarControles(s: ReproductiveService, gestante: Horse, user: User, hoy: string): Promise<void> {
    const repo = this.manager.getRepository(ServiceAppointment);
    const nuevos: { clave: string; id: string }[] = [];
    for (const c of CONTROLES_SUGERIDOS) {
      const dia = sumarDiasISO(s.service_date, c.dia);
      if (dia < hoy) continue;
      const turno = await repo.save(
        repo.create({
          horse_id: gestante.id,
          type: AppointmentType.VET,
          title: `Control de preñez · día ${c.dia}`,
          scheduled_at: turnoDelDia(dia),
          notes: `${c.objetivo}. Sugerido por el servicio del ${diaCorto(s.service_date)}.`,
          professional: s.vet_name,
          remind_hours_before: 24,
          created_by: user.id,
        }),
      );
      nuevos.push({ clave: c.clave, id: turno.id });
    }
    if (nuevos.length) {
      s.agenda = [...(s.agenda ?? []), ...nuevos];
      await this.servicioRepo.update(s.id, { agenda: s.agenda });
    }
  }

  /**
   * Después de cada control o parto: marca hechos los turnos cubiertos, borra
   * los que ya no hacen falta y agenda la fecha probable de parto al
   * confirmarse la preñez.
   */
  private async sincronizarAgenda(s: ReproductiveService, user: User): Promise<void> {
    const repo = this.manager.getRepository(ServiceAppointment);
    const controles = await this.controlRepo.find({ where: { service_id: s.id } });
    const parto = await this.partoRepo.findOne({ where: { service_id: s.id } });
    const estado = estadoServicio(controles, parto);
    const hoy = this.hoy();
    const sugeridos = controlesSugeridos(s.service_date, controles, estado, hoy);
    const hechos = new Set(sugeridos.filter((x) => x.hecho).map((x) => x.clave));
    let agenda = [...(s.agenda ?? [])];

    for (const a of agenda) {
      if (hechos.has(a.clave as never)) await repo.update(a.id, { completed: true });
    }
    if (!ESTADOS_ABIERTOS.includes(estado)) {
      // Ciclo cerrado: fuera los controles pendientes; el parto, hecho o fuera.
      const pendientes = agenda.filter((a) => a.clave !== 'parto' && !hechos.has(a.clave as never));
      if (pendientes.length) await repo.delete({ id: In(pendientes.map((a) => a.id)), completed: false });
      const turnoParto = agenda.find((a) => a.clave === 'parto');
      if (turnoParto) {
        if (parto) await repo.update(turnoParto.id, { completed: true });
        else await repo.delete({ id: turnoParto.id, completed: false });
      }
      agenda = agenda.filter((a) => hechos.has(a.clave as never) || (a.clave === 'parto' && !!parto));
    } else if (estado === 'preñada' && !agenda.some((a) => a.clave === 'parto')) {
      const fpp = fechaProbableParto(s.service_date);
      if (fpp >= hoy) {
        const gestante = s.type === 'transferencia_embrionaria' && s.recipient_mare_id ? s.recipient_mare_id : s.mare_id;
        const turno = await repo.save(
          repo.create({
            horse_id: gestante,
            type: AppointmentType.OTHER,
            title: 'Fecha probable de parto',
            scheduled_at: turnoDelDia(fpp),
            notes: `Ventana normal: ${diaCorto(ventanaParto(s.service_date).desde)} al ${diaCorto(ventanaParto(s.service_date).hasta)}.`,
            professional: s.vet_name,
            remind_hours_before: 24,
            created_by: user.id,
          }),
        );
        agenda.push({ clave: 'parto', id: turno.id });
      }
    }
    await this.servicioRepo.update(s.id, { status: estado, agenda });
  }

  private async limpiarAgenda(s: ReproductiveService, _opts: { soloPendientes: true }): Promise<void> {
    const ids = (s.agenda ?? []).map((a) => a.id);
    if (ids.length) {
      await this.manager.getRepository(ServiceAppointment).delete({ id: In(ids), completed: false });
    }
  }

  // ─── Controles ─────────────────────────────────────────────────────────────

  async crearControl(serviceId: string, dto: ControlDto, user: User): Promise<CicloVista> {
    const { s, mare, nivel } = await this.cargarServicio(serviceId, user);
    if (!puedeCargar(nivel)) throw new ForbiddenException('Solo el haras o el veterinario cargan controles');
    if (dto.check_date < s.service_date) throw new BadRequestException('El control no puede ser anterior al servicio');
    if (dto.check_date > this.hoy()) throw new BadRequestException('El control no puede ser en el futuro');
    if (await this.partoRepo.findOne({ where: { service_id: s.id } })) {
      throw new BadRequestException('Este servicio ya tiene parto registrado');
    }
    const preñada = dto.result === 'preñada';
    const vet = await this.resolverVeterinario(user, null, dto.vet_name ?? s.vet_name);
    await this.controlRepo.save(
      this.controlRepo.create({
        service_id: s.id,
        check_date: dto.check_date,
        result: dto.result,
        embryos: preñada ? (dto.embryos ?? 1) : null,
        heartbeat: preñada ? (dto.heartbeat ?? null) : null,
        vet_id: vet.id,
        vet_name: vet.name,
        notes: dto.notes ?? null,
        ...this.certificacion(user),
        created_by: user.id,
      }),
    );
    await this.sincronizarAgenda(s, user);

    const dias = diasPostServicio(s.service_date, dto.check_date);
    const mellizos = preñada && (dto.embryos ?? 1) > 1 ? ` con ${dto.embryos} embriones` : '';
    const parto = preñada ? ` Parto probable: ${diaCorto(fechaProbableParto(s.service_date))}.` : '';
    await this.avisar(mare, user, {
      title: `Control de ${mare.name}: ${RESULTADO_TEXTO[dto.result]}`,
      message: `Ecografía a los ${dias} días del servicio: ${RESULTADO_TEXTO[dto.result]}${mellizos}.${parto}`,
      ref_id: s.id,
    });
    return this.verServicio(s.id, user);
  }

  async borrarControl(id: string, user: User): Promise<CicloVista> {
    const c = await this.controlRepo.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Control no encontrado');
    const { s, nivel } = await this.cargarServicio(c.service_id, user);
    if (!puedeModificar(nivel, c, user)) throw new ForbiddenException('No podés borrar este control');
    await this.controlRepo.remove(c);
    await this.sincronizarAgenda(s, user);
    return this.verServicio(s.id, user);
  }

  // ─── Parto ─────────────────────────────────────────────────────────────────

  async crearParto(serviceId: string, dto: PartoDto, user: User): Promise<CicloVista> {
    const { s, mare, nivel } = await this.cargarServicio(serviceId, user);
    if (!puedeCargar(nivel)) throw new ForbiddenException('Solo el haras o el veterinario cargan partos');
    if (dto.foaling_date < s.service_date) throw new BadRequestException('El parto no puede ser anterior al servicio');
    if (dto.foaling_date > this.hoy()) throw new BadRequestException('El parto no puede ser en el futuro');
    if (await this.partoRepo.findOne({ where: { service_id: s.id } })) {
      throw new ConflictException('Este servicio ya tiene un parto registrado');
    }
    const vivo = dto.result === 'vivo';
    const gestante = s.type === 'transferencia_embrionaria' && s.recipient_mare_id
      ? await this.caballo(s.recipient_mare_id)
      : mare;
    const stallion = s.stallion_id ? await this.horseRepo.findOne({ where: { id: s.stallion_id } }) : null;

    const foal = await this.dataSource.transaction(async (m) => {
      let potrillo: Horse | null = null;
      if (vivo) potrillo = await this.crearPotrillo(m, { mare, gestante, stallion, s, dto, user });
      await m.getRepository(Foaling).save(
        m.getRepository(Foaling).create({
          service_id: s.id,
          foaling_date: dto.foaling_date,
          result: dto.result,
          sex: dto.result === 'aborto' ? null : (dto.sex ?? null),
          color: dto.result === 'aborto' ? null : (dto.color ?? null),
          foal_id: potrillo?.id ?? null,
          notes: dto.notes ?? null,
          ...this.certificacion(user),
          created_by: user.id,
        }),
      );
      return potrillo;
    });
    await this.sincronizarAgenda(s, user);

    if (foal) {
      await this.avisar(mare, user, {
        title: `Nació ${foal.name}`,
        message: `${mare.name} parió el ${diaCorto(dto.foaling_date)}${dto.sex ? ` ${dto.sex === 'hembra' ? 'una potranca' : 'un potrillo'}` : ''}. Ya está en tus caballos, con su pedigrí y su libreta.`,
        ref_id: s.id,
        horse_id: foal.id,
      });
    } else {
      await this.avisar(mare, user, {
        title: `Parto de ${mare.name}`,
        message: dto.result === 'aborto'
          ? `Se registró un aborto el ${diaCorto(dto.foaling_date)}.`
          : `El potrillo nació muerto el ${diaCorto(dto.foaling_date)}.`,
        ref_id: s.id,
      });
    }
    return this.verServicio(s.id, user);
  }

  /**
   * El potrillo nace como caballo de la app: dueño = dueño de la yegua, en el
   * lugar donde nació (caballeriza de la gestante), con madre y padre en el
   * pedigrí y la libreta vacía (la libreta son sus registros médicos: no hay
   * nada que crear). No pasa por el límite del plan: un nacimiento no se frena.
   */
  private async crearPotrillo(
    m: EntityManager,
    a: { mare: Horse; gestante: Horse; stallion: Horse | null; s: ReproductiveService; dto: PartoDto; user: User },
  ): Promise<Horse> {
    const { mare, gestante, stallion, s, dto, user } = a;
    const horseRepo = m.getRepository(Horse);
    const base = dto.foal_name || `${dto.sex === 'hembra' ? 'Potranca' : 'Potrillo'} de ${mare.name}`;
    const nombre = await this.nombreLibre(m, base, mare.owner_id, dto.foaling_date.slice(0, 4));

    const foal = await horseRepo.save(
      horseRepo.create({
        name: nombre,
        birth_date: dto.foaling_date,
        owner_id: mare.owner_id,
        establishment_id: gestante.establishment_id,
        organization_id: gestante.organization_id,
        breed_id: mare.breed_id,
        sex: dto.sex ?? null,
        color: dto.color ?? null,
      }),
    );

    // Acceso: el dueño, el establecimiento y los veterinarios de la madre.
    const huRepo = m.getRepository(HorseUser);
    const filas: Partial<HorseUser>[] = [{ horse_id: foal.id, user_id: mare.owner_id, role: 'owner', percentage: 100 }];
    if (foal.establishment_id && foal.establishment_id !== mare.owner_id) {
      filas.push({ horse_id: foal.id, user_id: foal.establishment_id, role: 'access', percentage: null });
    }
    const vets = await huRepo.find({ where: { horse_id: mare.id, role: 'vet' } });
    for (const v of vets) {
      if (!filas.some((f) => f.user_id === v.user_id)) {
        filas.push({ horse_id: foal.id, user_id: v.user_id, role: 'vet', percentage: null });
      }
    }
    await huRepo.save(filas.map((f) => huRepo.create(f)));

    await m.getRepository(HorseMovement).save(
      m.getRepository(HorseMovement).create({
        horse_id: foal.id,
        type: 'created',
        description: `Nació en HandicApp, hijo de ${mare.name} y ${stallion?.name ?? s.stallion_name ?? 'padrillo sin nombre'}`,
        actor_id: user.id,
      } as Partial<HorseMovement>),
    );

    // Pedigrí: padres enlazados; abuelos por nombre si los padres tienen pedigrí.
    const pedRepo = m.getRepository(Pedigree);
    const [pedMadre, pedPadre] = await Promise.all([
      pedRepo.findOne({ where: { horse_id: mare.id }, relations: ['sire', 'dam'] }),
      stallion ? pedRepo.findOne({ where: { horse_id: stallion.id }, relations: ['sire', 'dam'] }) : Promise.resolve(null),
    ]);
    await pedRepo.save(
      pedRepo.create({
        horse_id: foal.id,
        dam_id: mare.id,
        dam_name: mare.name,
        dam_registration_number: mare.registration_number,
        sire_id: stallion?.id ?? null,
        sire_name: stallion?.name ?? s.stallion_name,
        sire_registration_number: stallion?.registration_number ?? null,
        maternal_grandsire_name: pedMadre?.sire?.name ?? pedMadre?.sire_name ?? null,
        maternal_granddam_name: pedMadre?.dam?.name ?? pedMadre?.dam_name ?? null,
        paternal_grandsire_name: pedPadre?.sire?.name ?? pedPadre?.sire_name ?? null,
        paternal_granddam_name: pedPadre?.dam?.name ?? pedPadre?.dam_name ?? null,
      }),
    );
    return foal;
  }

  /** Un nombre que el dueño no tenga ya (los nombres son únicos por dueño). */
  private async nombreLibre(m: EntityManager, base: string, ownerId: string, anio: string): Promise<string> {
    const candidatos = [base, `${base} ${anio}`, ...[2, 3, 4, 5, 6, 7, 8, 9].map((n) => `${base} ${anio} (${n})`)];
    for (const c of candidatos) {
      const rows: unknown[] = await m.query(
        `SELECT 1 FROM horses WHERE owner_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1`,
        [ownerId, c],
      );
      if (!rows.length) return c;
    }
    return `${base} ${Date.now()}`;
  }

  async borrarParto(id: string, user: User): Promise<CicloVista> {
    const p = await this.partoRepo.findOne({ where: { id } });
    if (!p) throw new NotFoundException('Parto no encontrado');
    const { s, nivel } = await this.cargarServicio(p.service_id, user);
    if (nivel !== 'gestion') throw new ForbiddenException('Solo el haras puede borrar un parto');
    // El potrillo, si nació, queda: ya es un caballo con dueño.
    await this.partoRepo.remove(p);
    await this.sincronizarAgenda(s, user);
    return this.verServicio(s.id, user);
  }

  // ─── Certificar ────────────────────────────────────────────────────────────

  async certificar(tipo: 'servicio' | 'control' | 'parto', id: string, user: User): Promise<CicloVista> {
    if (!puedeFirmar(user)) {
      throw new ForbiddenException('Solo un veterinario con matrícula aprobada certifica');
    }
    const repo = tipo === 'servicio' ? this.servicioRepo : tipo === 'control' ? this.controlRepo : this.partoRepo;
    const reg = (await (repo as Repository<{ id: string; service_id?: string; certified_by: string | null; certified_at: Date | null }>).findOne({
      where: { id },
    })) as { id: string; service_id?: string; certified_by: string | null; certified_at: Date | null } | null;
    if (!reg) throw new NotFoundException('Registro no encontrado');
    const serviceId = tipo === 'servicio' ? reg.id : reg.service_id!;
    const { nivel } = await this.cargarServicio(serviceId, user);
    if (!puedeCargar(nivel)) throw new ForbiddenException('No atendés esta yegua');
    if (!reg.certified_at) {
      await (repo as Repository<{ id: string }>).update(reg.id, { certified_by: user.id, certified_at: new Date() } as never);
    }
    return this.verServicio(serviceId, user);
  }

  // ─── Hoy del haras ─────────────────────────────────────────────────────────

  async resumen(user: User, orgId?: string): Promise<ResumenReproduccion> {
    const harasOrgs = await this.harasDeQuienVe(user);
    const hoy = this.hoy();
    const temporada = await this.temporadaDeOrg(orgId ?? harasOrgs[0]?.id ?? null, hoy);

    // Abiertos (cualquier fecha), los de la temporada y los partos recientes.
    const desdeNacimientos = sumarDiasISO(hoy, -60);
    const servicios = await this.serviciosVisibles(user, (qb) => {
      if (orgId) qb.andWhere('s.organization_id = :org', { org: orgId });
      qb.andWhere(
        `(s.status IN (:...abiertos)
          OR s.service_date BETWEEN :td AND :th
          OR EXISTS (SELECT 1 FROM foalings f WHERE f.service_id = s.id AND f.foaling_date >= :dn))`,
        { abiertos: [...ESTADOS_ABIERTOS], td: temporada.desde, th: temporada.hasta, dn: desdeNacimientos },
      );
    });
    const ciclos = await this.vistasCiclos(servicios, user, await this.nivelesDe(servicios, user, harasOrgs));

    const deTemporada = ciclos.filter((c) => c.service_date >= temporada.desde && c.service_date <= temporada.hasta);
    const resumen = resumenTemporada(
      deTemporada.map((c) => ({
        mare_id: c.mare.id,
        status: c.status,
        tuvo_preñez: c.controles.some((x) => x.result === 'preñada') || c.status === 'parida',
      })),
    );

    const controles: ResumenReproduccion['controles'] = [];
    for (const c of ciclos) {
      if (!ESTADOS_ABIERTOS.includes(c.status)) continue;
      const p = c.proximo_control;
      if (!p) continue;
      const cuando = p.vencido ? 'vencido' : p.desde <= hoy ? 'hoy' : diasEntre(hoy, p.desde) <= 7 ? 'proximo' : null;
      if (cuando) controles.push({ ciclo: c, control: p, cuando });
    }
    const orden = { vencido: 0, hoy: 1, proximo: 2 };
    controles.sort((a, b) => orden[a.cuando] - orden[b.cuando] || (a.control.fecha < b.control.fecha ? -1 : 1));

    return {
      temporada,
      resumen,
      servicios_hoy: ciclos.filter((c) => c.service_date === hoy),
      controles,
      proximas_a_parir: ciclos
        .filter((c) => c.status === 'preñada' && c.dias_para_parto <= 60)
        .sort((a, b) => a.dias_para_parto - b.dias_para_parto),
      ultimos_nacimientos: ciclos
        .filter((c) => c.parto && c.parto.foaling_date >= desdeNacimientos)
        .sort((a, b) => (a.parto!.foaling_date < b.parto!.foaling_date ? 1 : -1))
        .slice(0, 5),
    };
  }

  // ─── Avisos ────────────────────────────────────────────────────────────────

  /**
   * Aviso puntual al dueño de la yegua y al dueño del haras (sin repetir y sin
   * avisarse a uno mismo). No rompe el alta si falla.
   */
  private async avisar(
    mare: Horse,
    actor: User,
    a: { title: string; message: string; ref_id: string; horse_id?: string },
  ): Promise<void> {
    try {
      const destinatarios = await this.destinatarios(mare);
      for (const uid of destinatarios) {
        if (uid === actor.id) continue;
        const n = await this.notificationsService.create({
          type: NotificationType.REPRODUCCION,
          title: a.title,
          message: a.message,
          recipient_id: uid,
          actor_id: actor.id,
          horse_id: a.horse_id ?? mare.id,
          ref_id: a.ref_id,
        });
        void this.gateway.sendToUser(uid, n);
      }
    } catch (err) {
      this.logger.warn(`No se pudo avisar de reproducción: ${String(err)}`);
    }
  }

  /** Dueño de la yegua + dueño del haras donde está. */
  async destinatarios(mare: { owner_id: string; organization_id: string | null }): Promise<string[]> {
    const ids = new Set<string>([mare.owner_id]);
    if (mare.organization_id) {
      const org = await this.manager.getRepository(Organization).findOne({ where: { id: mare.organization_id } });
      if (org?.org_type === 'haras') ids.add(org.owner_id);
    }
    return [...ids];
  }

  /** Para el cron de avisos: servicios abiertos de todos los haras. */
  async serviciosAbiertos(): Promise<CicloVista[]> {
    const servicios = await this.servicioRepo
      .createQueryBuilder('s')
      .innerJoin('s.mare', 'h')
      .where('h.deleted_at IS NULL')
      .andWhere('s.status IN (:...abiertos)', { abiertos: [...ESTADOS_ABIERTOS] })
      .getMany();
    return this.vistasCiclos(servicios, null);
  }
}

export { AVISOS_PARTO_DIAS };
