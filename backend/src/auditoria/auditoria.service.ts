import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import {
  AuditEvent,
  type AccionAuditada,
  type CambiosAuditoria,
  type EntidadAuditada,
} from './audit-event.entity';
import { contextoActual, type ContextoSolicitud } from '../common/contexto-solicitud';
import type { User } from '../auth/user.entity';

/** Quién actúa. `null` es el sistema (un proceso programado, una migración). */
export type ActorAuditoria = Pick<
  User,
  'id' | 'name' | 'role' | 'vet_license_number' | 'vet_province' | 'vet_license_status'
> | null;

export interface NuevoEventoAuditoria {
  entidad: EntidadAuditada;
  accion: AccionAuditada;
  entidadId?: string | null;
  horseId?: string | null;
  organizationId?: string | null;
  cambios?: CambiosAuditoria;
  detalle?: string | null;
}

/** Política de conservación (Res. SENASA 831/2026, art. 21). Ver DOCUMENTACION-TECNICA.md. */
export const ANIOS_CONSERVACION = 10;

const LIMITE_MAX = 200;

/**
 * La fila que se inserta, armada a partir del actor, el evento y el contexto
 * de la solicitud. Pura: se testea sin base.
 *
 * La matrícula se guarda solo si el actor es veterinario: es lo que da validez
 * a lo que firma, y se conserva aunque después la cambie o borre su cuenta.
 */
export function armarEvento(
  actor: ActorAuditoria,
  ev: NuevoEventoAuditoria,
  ctx: ContextoSolicitud | undefined,
): Omit<AuditEvent, 'id' | 'created_at'> {
  const esVet = actor?.role === 'veterinario';
  return {
    entity_type: ev.entidad,
    entity_id: ev.entidadId ?? null,
    horse_id: ev.horseId ?? null,
    organization_id: ev.organizationId ?? null,
    action: ev.accion,
    actor_id: actor?.id ?? null,
    actor_name: actor?.name ?? null,
    actor_role: actor?.role ?? null,
    actor_vet_license: esVet ? actor?.vet_license_number ?? null : null,
    actor_vet_province: esVet ? actor?.vet_province ?? null : null,
    actor_vet_status: esVet ? actor?.vet_license_status ?? null : null,
    ip: ctx?.ip ?? null,
    platform: ctx?.plataforma ?? 'sistema',
    user_agent: ctx?.userAgent ?? null,
    changes: ev.cambios ?? {},
    detail: ev.detalle ?? null,
  };
}

/**
 * Los cambios entre dos versiones de un objeto, solo en los campos dados.
 * `undefined` en `despues` = el campo no vino (no cambia). Fechas a texto.
 */
export function diferencias<T extends object>(
  antes: T,
  despues: Partial<T>,
  campos: readonly (keyof T & string)[],
): CambiosAuditoria {
  const norm = (v: unknown) => (v instanceof Date ? v.toISOString() : v ?? null);
  const out: CambiosAuditoria = {};
  for (const campo of campos) {
    if (despues[campo] === undefined) continue;
    const a = norm(antes[campo]);
    const d = norm(despues[campo]);
    if (a === d) continue;
    out[campo] = { antes: a, despues: d };
  }
  return out;
}

export interface FiltroAuditoria {
  horseId?: string;
  entidad?: string;
  entidadId?: string;
  accion?: string;
  actorId?: string;
  desde?: string;
  hasta?: string;
  limit?: number;
  offset?: number;
}

/** Lo que ve quien no es admin: sin IP ni navegador de otras personas. */
export type EventoAuditoriaPublico = Omit<AuditEvent, 'ip' | 'user_agent'>;

@Injectable()
export class AuditoriaService {
  constructor(
    @InjectRepository(AuditEvent)
    private readonly repo: Repository<AuditEvent>,
  ) {}

  /**
   * Agrega un evento. Con `manager`, dentro de la misma transacción que el
   * cambio: si el cambio se revierte, la auditoría también, y al revés.
   */
  async registrar(actor: ActorAuditoria, ev: NuevoEventoAuditoria, manager?: EntityManager): Promise<void> {
    await this.registrarVarios(actor, [ev], manager);
  }

  async registrarVarios(actor: ActorAuditoria, evs: NuevoEventoAuditoria[], manager?: EntityManager): Promise<void> {
    if (evs.length === 0) return;
    const ctx = contextoActual();
    const filas = evs.map((ev) => armarEvento(actor, ev, ctx));
    // INSERT y nada más: `save` puede convertirse en UPDATE.
    await (manager ?? this.repo.manager).insert(AuditEvent, filas as QueryDeepPartialEntity<AuditEvent>[]);
  }

  /** Historial de un registro de la libreta, del más viejo al más nuevo. */
  deEntidad(entidad: EntidadAuditada, entidadId: string): Promise<AuditEvent[]> {
    return this.repo.find({
      where: { entity_type: entidad, entity_id: entidadId },
      order: { created_at: 'ASC' },
    });
  }

  /** Eventos de alta de varios registros (para la foto de la matrícula al cargar). */
  altasDe(entidad: EntidadAuditada, ids: string[]): Promise<AuditEvent[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.repo
      .createQueryBuilder('a')
      .where('a.entity_type = :entidad', { entidad })
      .andWhere('a.action = :accion', { accion: 'alta' })
      .andWhere('a.entity_id IN (:...ids)', { ids })
      .getMany();
  }

  /**
   * Auditoría de un caballo: todo lo que le pasó a él y a su libreta. La ve el
   * admin y sus propietarios (principal o copropietarios). El resto del equipo
   * no: incluye datos de otras personas (quién hizo qué, cuándo).
   */
  async deCaballo(
    horseId: string,
    user: Pick<User, 'id' | 'role'>,
    limit = 100,
    offset = 0,
  ): Promise<{ total: number; eventos: (AuditEvent | EventoAuditoriaPublico)[] }> {
    const filas: { owner_id: string; es_copropietario: boolean }[] = await this.repo.manager.query(
      `SELECT h.owner_id,
              EXISTS (SELECT 1 FROM horse_users hu
                       WHERE hu.horse_id = h.id AND hu.user_id = $2 AND hu.role = 'owner') AS es_copropietario
         FROM horses h WHERE h.id = $1`,
      [horseId, user.id],
    );
    const horse = filas[0];
    if (!horse && user.role !== 'admin') throw new NotFoundException('Caballo no encontrado');
    if (user.role !== 'admin' && horse.owner_id !== user.id && !horse.es_copropietario) {
      throw new ForbiddenException('La auditoría del caballo la ven sus propietarios');
    }
    return this.buscar({ horseId, limit, offset }, user.role === 'admin');
  }

  /** Consulta del admin, con filtros. Devuelve el total para paginar. */
  async buscar(
    f: FiltroAuditoria,
    completo: boolean,
  ): Promise<{ total: number; eventos: (AuditEvent | EventoAuditoriaPublico)[] }> {
    const qb = this.repo.createQueryBuilder('a');
    if (f.horseId) qb.andWhere('a.horse_id = :horseId', { horseId: f.horseId });
    if (f.entidad) qb.andWhere('a.entity_type = :entidad', { entidad: f.entidad });
    if (f.entidadId) qb.andWhere('a.entity_id = :entidadId', { entidadId: f.entidadId });
    if (f.accion) qb.andWhere('a.action = :accion', { accion: f.accion });
    if (f.actorId) qb.andWhere('a.actor_id = :actorId', { actorId: f.actorId });
    if (f.desde) qb.andWhere('a.created_at >= :desde', { desde: f.desde });
    if (f.hasta) qb.andWhere('a.created_at < :hasta', { hasta: f.hasta });

    const limit = Math.min(Math.max(1, f.limit ?? 100), LIMITE_MAX);
    const [eventos, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .addOrderBy('a.id', 'DESC')
      .take(limit)
      .skip(Math.max(0, f.offset ?? 0))
      .getManyAndCount();

    return {
      total,
      eventos: completo
        ? eventos
        : eventos.map(({ ip: _ip, user_agent: _ua, ...resto }) => resto),
    };
  }
}
