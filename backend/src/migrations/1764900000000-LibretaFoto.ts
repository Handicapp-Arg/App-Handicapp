import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): crea columnas y la
 * tabla con el tipo y el nombre exactos que declaran las entidades, así
 * `synchronize` solo agrega la clave foránea de `document_id`. En una base
 * vacía no hace nada y `synchronize` crea todo.
 *
 * 1. `medical_records.source` ('manual' para todos los existentes) y
 *    `medical_records.document_id` (la foto de donde salió el registro).
 * 2. `ia_usos`: una fila por lectura pedida al proveedor de IA (límite
 *    diario). No guarda imágenes ni lo leído.
 *
 * No toca datos existentes.
 */
export class LibretaFoto1764900000000 implements MigrationInterface {
  name = 'LibretaFoto1764900000000';

  public async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('medical_records')) {
      await q.query(
        `ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "source" character varying(20) NOT NULL DEFAULT 'manual'`,
      );
      await q.query(`ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "document_id" uuid`);
    }

    if (!(await q.hasTable('users'))) return;
    await q.query(`
      CREATE TABLE IF NOT EXISTS "ia_usos" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "horse_id" uuid,
        "funcion" character varying(30) NOT NULL,
        "proveedor" character varying(20) NOT NULL,
        "ok" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ia_usos" PRIMARY KEY ("id")
      )
    `);
    await q.query(`CREATE INDEX IF NOT EXISTS "IDX_ia_usos_usuario" ON "ia_usos" ("user_id", "created_at")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "ia_usos"`);
    await q.query(`ALTER TABLE "medical_records" DROP COLUMN IF EXISTS "document_id"`);
    await q.query(`ALTER TABLE "medical_records" DROP COLUMN IF EXISTS "source"`);
  }
}
