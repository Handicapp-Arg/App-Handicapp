import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cierre v1: rutina tarea por tarea y avisos de tema.
 *
 * OJO con el orden: TypeORM corre las migraciones ANTES de `synchronize`. Por
 * eso esta migración agrega ella misma las columnas nuevas, con el tipo exacto
 * que declaran las entidades (si difiriera, `synchronize` haría DROP + ADD de
 * la columna y se perderían los datos). En una base vacía las tablas todavía
 * no existen: no hace nada y `synchronize` las crea completas.
 *
 * 1. `daily_routines.task_log` (quién tildó cada tarea y cuándo) y
 *    `updated_at`. Las rutinas existentes se completan con lo que se sabía:
 *    cada tarea hecha queda a nombre de `filled_by` a la hora de `created_at`.
 * 2. `notifications.topic_key / relevance_key / pushed_at / updated_at`.
 *    Los recordatorios viejos (uno nuevo por día y por caballo) se agrupan por
 *    tema, se deja el más reciente de cada destinatario y tema, y recién ahí
 *    se crea el índice único parcial que impide que se vuelvan a duplicar.
 */
export class CierreRutinaYAvisos1764770000000 implements MigrationInterface {
  name = 'CierreRutinaYAvisos1764770000000';

  public async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('daily_routines')) {
      await q.query(
        `ALTER TABLE "daily_routines" ADD COLUMN IF NOT EXISTS "task_log" jsonb NOT NULL DEFAULT '{}'::jsonb`,
      );
      await q.query(
        `ALTER TABLE "daily_routines" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP NOT NULL DEFAULT now()`,
      );
      await q.query(`UPDATE "daily_routines" SET "updated_at" = "created_at"`);
      await q.query(`
        UPDATE "daily_routines" r
           SET "task_log" = COALESCE((
             SELECT jsonb_object_agg(t.k, jsonb_build_object(
                      'by', r.filled_by,
                      'by_name', u.name,
                      'at', to_jsonb(r.created_at::timestamptz)
                    ))
               FROM (VALUES
                      ('morning_feed', r.morning_feed),
                      ('afternoon_feed', r.afternoon_feed),
                      ('evening_feed', r.evening_feed),
                      ('water_ok', r.water_ok),
                      ('box_cleaned', r.box_cleaned),
                      ('groomed', r.groomed),
                      ('health_check', r.health_check),
                      ('paddock', r.paddock),
                      ('trained', r.trained)
                    ) AS t(k, v)
               LEFT JOIN "users" u ON u.id = r.filled_by
              WHERE t.v
           ), '{}'::jsonb)
         WHERE r."task_log" = '{}'::jsonb`);
    }

    if (await q.hasTable('notifications')) {
      await q.query(
        `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "topic_key" character varying(160)`,
      );
      await q.query(
        `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "relevance_key" character varying(200)`,
      );
      await q.query(
        `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "pushed_at" TIMESTAMP`,
      );
      await q.query(
        `ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP NOT NULL DEFAULT now()`,
      );
      await q.query(`UPDATE "notifications" SET "updated_at" = "created_at"`);

      // Tema de cada recordatorio viejo. Los de salud sin `ref_id` son
      // "hace N días sin registro"; con `ref_id`, un vencimiento puntual.
      await q.query(`
        UPDATE "notifications" SET "topic_key" = 'salud_sin_registro:' || "horse_id"
         WHERE "type" = 'health_reminder' AND "ref_id" IS NULL
           AND "horse_id" IS NOT NULL AND "topic_key" IS NULL`);
      await q.query(`
        UPDATE "notifications" SET "topic_key" = 'vencimiento:' || "horse_id"
         WHERE "type" = 'health_reminder' AND "ref_id" IS NOT NULL
           AND "horse_id" IS NOT NULL AND "topic_key" IS NULL`);
      await q.query(`
        UPDATE "notifications" SET "topic_key" = 'rutina:' || "horse_id"
         WHERE "type" = 'routine_filled' AND "horse_id" IS NOT NULL AND "topic_key" IS NULL`);

      // Deja el más reciente de cada destinatario y tema.
      await q.query(`
        DELETE FROM "notifications" n
         USING (
           SELECT id, ROW_NUMBER() OVER (
                    PARTITION BY recipient_id, topic_key
                    ORDER BY created_at DESC, id DESC
                  ) AS rn
             FROM "notifications"
            WHERE topic_key IS NOT NULL
         ) d
         WHERE n.id = d.id AND d.rn > 1`);
      await q.query(
        `UPDATE "notifications" SET "pushed_at" = "created_at" WHERE "topic_key" IS NOT NULL AND "pushed_at" IS NULL`,
      );

      await q.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS "uq_notifications_topic"
            ON "notifications" ("recipient_id", "topic_key")
         WHERE "topic_key" IS NOT NULL`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    // Los duplicados borrados no se recuperan; se deshace el esquema.
    await q.query(`DROP INDEX IF EXISTS "uq_notifications_topic"`);
    await q.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "updated_at"`,
    );
    await q.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "pushed_at"`,
    );
    await q.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "relevance_key"`,
    );
    await q.query(
      `ALTER TABLE "notifications" DROP COLUMN IF EXISTS "topic_key"`,
    );
    await q.query(
      `ALTER TABLE "daily_routines" DROP COLUMN IF EXISTS "updated_at"`,
    );
    await q.query(
      `ALTER TABLE "daily_routines" DROP COLUMN IF EXISTS "task_log"`,
    );
  }
}
