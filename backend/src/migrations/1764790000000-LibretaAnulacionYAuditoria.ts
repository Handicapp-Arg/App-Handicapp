import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Libreta sanitaria sin borrado duro + RENSPA.
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): agrega ella misma
 * columnas y tabla con el tipo y los nombres exactos que declaran las
 * entidades, así `synchronize` no las toca. En una base vacía no hace nada y
 * `synchronize` crea todo completo.
 *
 * 1. `medical_records.voided_at / voided_by / void_reason`: anular en vez de
 *    borrar. La FK de `voided_by` la agrega `synchronize` (con su nombre).
 * 2. `medical_record_audits`: alta, edición y anulación de cada registro, con
 *    quién, cuándo y los cambios. Sin FKs a propósito (ver la entidad). Los
 *    registros existentes reciben su fila de alta con lo que se sabe: quién lo
 *    cargó y cuándo.
 * 3. `horses.renspa` y `organizations.renspa` (formato SENASA, texto).
 */
export class LibretaAnulacionYAuditoria1764790000000 implements MigrationInterface {
  name = 'LibretaAnulacionYAuditoria1764790000000';

  public async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('medical_records')) {
      await q.query(
        `ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "voided_at" TIMESTAMP WITH TIME ZONE`,
      );
      await q.query(
        `ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "voided_by" uuid`,
      );
      await q.query(
        `ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "void_reason" text`,
      );

      await q.query(`
        CREATE TABLE IF NOT EXISTS "medical_record_audits" (
          "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
          "record_id" uuid NOT NULL,
          "horse_id" uuid NOT NULL,
          "action" character varying(20) NOT NULL,
          "user_id" uuid,
          "user_name" character varying,
          "changes" jsonb NOT NULL DEFAULT '{}'::jsonb,
          "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
          CONSTRAINT "PK_medical_record_audits" PRIMARY KEY ("id")
        )`);
      await q.query(
        `CREATE INDEX IF NOT EXISTS "IDX_medical_record_audits_record" ON "medical_record_audits" ("record_id", "created_at")`,
      );

      // Alta de lo que ya estaba cargado (una sola vez: solo los que no tienen).
      await q.query(`
        INSERT INTO "medical_record_audits" ("record_id", "horse_id", "action", "user_id", "user_name", "changes", "created_at")
        SELECT mr.id, mr.horse_id, 'alta', mr.recorded_by, u.name, '{}'::jsonb, mr.created_at
          FROM "medical_records" mr
          LEFT JOIN "users" u ON u.id = mr.recorded_by
         WHERE NOT EXISTS (SELECT 1 FROM "medical_record_audits" a WHERE a.record_id = mr.id)`);
    }

    if (await q.hasTable('horses')) {
      await q.query(
        `ALTER TABLE "horses" ADD COLUMN IF NOT EXISTS "renspa" character varying(20)`,
      );
    }
    if (await q.hasTable('organizations')) {
      await q.query(
        `ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "renspa" character varying(20)`,
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "renspa"`);
    await q.query(`ALTER TABLE "horses" DROP COLUMN IF EXISTS "renspa"`);
    await q.query(`DROP TABLE IF EXISTS "medical_record_audits"`);
    await q.query(
      `ALTER TABLE "medical_records" DROP COLUMN IF EXISTS "void_reason"`,
    );
    await q.query(
      `ALTER TABLE "medical_records" DROP COLUMN IF EXISTS "voided_by"`,
    );
    await q.query(
      `ALTER TABLE "medical_records" DROP COLUMN IF EXISTS "voided_at"`,
    );
  }
}
