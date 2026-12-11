import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Número interno del caballo, campo y lote (pedido de roles, dic-2026).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): agrega las columnas
 * con el tipo exacto que declara la entidad `Horse`, porque el índice único las
 * necesita. En una base vacía la tabla todavía no existe: no hace nada y
 * `synchronize` crea las columnas (sin el índice: ahí la unicidad la cuida solo
 * el chequeo de `HorsesService`, igual que pasa con `uq_notifications_topic`).
 *
 * 1. `horses.internal_number` (varchar 20), `field_name` y `lot_name` (varchar 60),
 *    todas opcionales.
 * 2. Índice único parcial: dentro de una caballeriza no se repite el número
 *    (sin distinguir mayúsculas, solo entre caballos activos). Los caballos sin
 *    caballeriza no tienen restricción.
 *
 * Las columnas nuevas de `bills` (concept, category, issue_date, sent_at,
 * paid_date, paid_by, payment_note, batch_id) son opcionales y sin índices:
 * las agrega `synchronize`. No toca datos existentes.
 */
export class NumeroCaballoCampoLote1765000000000 implements MigrationInterface {
  name = 'NumeroCaballoCampoLote1765000000000';

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasTable('horses'))) return;
    await q.query(`ALTER TABLE "horses" ADD COLUMN IF NOT EXISTS "internal_number" character varying(20)`);
    await q.query(`ALTER TABLE "horses" ADD COLUMN IF NOT EXISTS "field_name" character varying(60)`);
    await q.query(`ALTER TABLE "horses" ADD COLUMN IF NOT EXISTS "lot_name" character varying(60)`);
    await q.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "uq_horses_org_internal_number"
          ON "horses" ("organization_id", lower("internal_number"))
       WHERE "internal_number" IS NOT NULL
         AND "organization_id" IS NOT NULL
         AND "deleted_at" IS NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS "uq_horses_org_internal_number"`);
    await q.query(`ALTER TABLE "horses" DROP COLUMN IF EXISTS "lot_name"`);
    await q.query(`ALTER TABLE "horses" DROP COLUMN IF EXISTS "field_name"`);
    await q.query(`ALTER TABLE "horses" DROP COLUMN IF EXISTS "internal_number"`);
  }
}
