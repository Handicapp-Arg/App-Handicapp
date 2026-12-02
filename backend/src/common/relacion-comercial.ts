import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

/**
 * Una caballeriza solo puede facturarle o mandarle un contrato al dueño de un
 * caballo que está en su caballeriza. Sin esto, cualquier establecimiento podía
 * emitir a cualquier usuario por cualquier caballo (y la notificación le llegaba
 * al dueño ajeno con el nombre del caballo).
 *
 * El caballo es "de la caballeriza" si la tiene como establecimiento o si
 * pertenece a una organización de la que el establecimiento es dueño.
 * El dueño es el owner_id del caballo o un copropietario (horse_users 'owner').
 */
export async function assertRelacionComercial(
  manager: EntityManager,
  establecimientoId: string,
  ownerId: string,
  horseId: string,
): Promise<void> {
  const filas: unknown[] = await manager.query(
    `SELECT 1
       FROM horses h
      WHERE h.id = $1
        AND h.deleted_at IS NULL
        AND (h.owner_id = $2 OR EXISTS (
              SELECT 1 FROM horse_users hu
               WHERE hu.horse_id = h.id AND hu.user_id = $2 AND hu.role = 'owner'))
        AND (h.establishment_id = $3 OR h.organization_id IN (
              SELECT o.id FROM organizations o WHERE o.owner_id = $3))
      LIMIT 1`,
    [horseId, ownerId, establecimientoId],
  );
  if (!filas.length) {
    throw new BadRequestException(
      'Ese caballo no está en tu caballeriza o no pertenece a ese propietario',
    );
  }
}
