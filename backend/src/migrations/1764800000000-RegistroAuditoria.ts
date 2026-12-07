import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Registro de auditoría de solo agregado (Res. SENASA 831/2026, arts. 18 y 21).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos). A diferencia de las
 * migraciones anteriores, crea la tabla SIEMPRE, también en una base vacía:
 * el trigger que la hace inmutable no lo crea `synchronize`, y tiene que estar
 * desde el primer registro. Por eso la tabla no tiene claves foráneas (no
 * depende de que existan las demás) y declara los mismos tipos y nombres que
 * la entidad `AuditEvent`, así `synchronize` no la toca.
 *
 * 1. `audit_events`: quién (con foto de rol y matrícula), cuándo, desde dónde
 *    (IP, plataforma), qué entidad, valor anterior y nuevo.
 * 2. Trigger `auditoria_inmutable`: rechaza UPDATE, DELETE y TRUNCATE en
 *    `audit_events` y en la auditoría vieja de la libreta
 *    (`medical_record_audits`). Ni la API ni un admin pueden reescribir la
 *    historia; solo alguien con acceso de superusuario a la base, que tendría
 *    que quitar el trigger a propósito.
 * 3. Traspasa lo que ya había, con el mismo id (idempotente: `ON CONFLICT DO
 *    NOTHING`): la auditoría de la libreta (alta, edición, anulación) y los
 *    movimientos de cada caballo (alta, transferencias, ingreso y egreso de
 *    establecimiento, veterinarios y equipo). Quedan con plataforma
 *    `migracion` porque de esos no se sabe desde dónde se hicieron.
 *
 * `down` quita los triggers y la función, pero NO borra la tabla: son
 * registros que hay que conservar 10 años (art. 21). Si de verdad hay que
 * sacarla, es un `DROP TABLE audit_events` hecho a mano y a conciencia.
 */
export class RegistroAuditoria1764800000000 implements MigrationInterface {
  name = 'RegistroAuditoria1764800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await q.query(`
      CREATE TABLE IF NOT EXISTS "audit_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "entity_type" character varying(30) NOT NULL,
        "entity_id" uuid,
        "horse_id" uuid,
        "organization_id" uuid,
        "action" character varying(30) NOT NULL,
        "actor_id" uuid,
        "actor_name" character varying,
        "actor_role" character varying(30),
        "actor_vet_license" character varying,
        "actor_vet_province" character varying,
        "actor_vet_status" character varying(20),
        "ip" character varying(45),
        "platform" character varying(20),
        "user_agent" character varying(300),
        "changes" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "detail" text,
        CONSTRAINT "PK_audit_events" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_events_horse" ON "audit_events" ("horse_id", "created_at")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_events_entity" ON "audit_events" ("entity_type", "entity_id", "created_at")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_audit_events_created" ON "audit_events" ("created_at")`,
    );

    // ─── Solo agregado ───
    await q.query(`
      CREATE OR REPLACE FUNCTION auditoria_inmutable() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'El registro de auditoría es de solo agregado: no se puede modificar ni borrar (%).', TG_TABLE_NAME
          USING ERRCODE = 'insufficient_privilege';
      END;
      $$ LANGUAGE plpgsql`);
    for (const tabla of ['audit_events', 'medical_record_audits']) {
      if (!(await q.hasTable(tabla))) continue;
      await q.query(`DROP TRIGGER IF EXISTS "${tabla}_sin_cambios" ON "${tabla}"`);
      await q.query(
        `CREATE TRIGGER "${tabla}_sin_cambios" BEFORE UPDATE OR DELETE ON "${tabla}"
           FOR EACH ROW EXECUTE FUNCTION auditoria_inmutable()`,
      );
      await q.query(`DROP TRIGGER IF EXISTS "${tabla}_sin_truncate" ON "${tabla}"`);
      await q.query(
        `CREATE TRIGGER "${tabla}_sin_truncate" BEFORE TRUNCATE ON "${tabla}"
           FOR EACH STATEMENT EXECUTE FUNCTION auditoria_inmutable()`,
      );
    }

    // ─── Lo que ya había ───
    if ((await q.hasTable('medical_record_audits')) && (await q.hasTable('users'))) {
      await q.query(`
        INSERT INTO "audit_events"
          ("id", "created_at", "entity_type", "entity_id", "horse_id", "action",
           "actor_id", "actor_name", "actor_role", "platform", "changes", "detail")
        SELECT a.id, a.created_at, 'registro_sanitario', a.record_id, a.horse_id, a.action,
               a.user_id, a.user_name, u.role::text, 'migracion', a.changes,
               CASE WHEN a.action = 'anulacion' THEN a.changes->'void_reason'->>'despues' END
          FROM "medical_record_audits" a
          LEFT JOIN "users" u ON u.id = a.user_id
        ON CONFLICT ("id") DO NOTHING`);
    }
    if ((await q.hasTable('horse_movements')) && (await q.hasTable('users'))) {
      await q.query(`
        INSERT INTO "audit_events"
          ("id", "created_at", "entity_type", "entity_id", "horse_id", "action",
           "actor_id", "actor_name", "actor_role", "platform", "changes", "detail")
        SELECT m.id, m.created_at, 'caballo', m.horse_id, m.horse_id,
               CASE m.type
                 WHEN 'created' THEN 'alta'
                 WHEN 'transfer_ownership' THEN 'propietario'
                 WHEN 'establishment_in' THEN 'radicacion'
                 WHEN 'establishment_out' THEN 'radicacion'
                 WHEN 'vet_assigned' THEN 'veterinario'
                 WHEN 'vet_removed' THEN 'veterinario'
                 ELSE 'equipo'
               END,
               m.actor_id, u.name, u.role::text, 'migracion', '{}'::jsonb, m.description
          FROM "horse_movements" m
          LEFT JOIN "users" u ON u.id = m.actor_id
        ON CONFLICT ("id") DO NOTHING`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const tabla of ['audit_events', 'medical_record_audits']) {
      if (!(await q.hasTable(tabla))) continue;
      await q.query(`DROP TRIGGER IF EXISTS "${tabla}_sin_cambios" ON "${tabla}"`);
      await q.query(`DROP TRIGGER IF EXISTS "${tabla}_sin_truncate" ON "${tabla}"`);
    }
    await q.query(`DROP FUNCTION IF EXISTS auditoria_inmutable()`);
    // La tabla y sus registros se conservan a propósito (ver arriba).
  }
}
