import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Auditoría encadenada (Res. SENASA 831/2026, art. 18: integridad y
 * trazabilidad de los registros).
 *
 * Cada fila de `audit_events` pasa a llevar:
 *  - `secuencia`: orden de inserción (1, 2, 3…), sin huecos.
 *  - `hash_anterior`: el `hash` de la fila anterior (null en la primera).
 *  - `hash`: SHA-256 (hex) del texto canónico de la fila, que incluye
 *    `hash_anterior`. Fórmula (versión v1, la misma que `auditoria/cadena.ts`):
 *
 *      'v1' | campo(secuencia) | campo(id) | campo(created_at) | … | campo(hash_anterior)
 *
 *    con cada campo como `largo:valor` (largo en caracteres) o `~` si es
 *    null, `created_at` en UTC con microsegundos (`2026-12-07T13:19:29.325123Z`)
 *    y `changes` como el texto de jsonb. Los campos, en orden, están en
 *    `auditoria_hash()` abajo.
 *
 * 1. Columnas nuevas (nullable, con el tipo exacto de la entidad para que
 *    `synchronize` no las toque) e índice único de `secuencia`.
 * 2. Funciones `auditoria_campo`, `auditoria_hash` y el trigger BEFORE INSERT
 *    `audit_events_encadenar`: toma un lock de transacción (advisory) para
 *    que dos inserciones simultáneas no tomen el mismo anterior y bifurquen
 *    la cadena, y pisa lo que mande el código en esas tres columnas.
 * 3. Backfill: encadena las filas existentes por (`created_at`, `id`). El
 *    trigger de solo agregado (`audit_events_sin_cambios`) rechaza UPDATE: se
 *    deshabilita SOLO durante el backfill, con la tabla bloqueada para
 *    escrituras, y se vuelve a habilitar en la misma transacción. Al final se
 *    comprueba que quedó activo; si no, la migración falla y se revierte.
 *
 * Idempotente: el backfill solo toma filas sin `secuencia` y sigue la cadena
 * desde la última. `down` saca el trigger de encadenado y las funciones; NO
 * borra columnas ni hashes (son parte del registro que se conserva 10 años).
 */
export class AuditoriaEncadenada1764870000000 implements MigrationInterface {
  name = 'AuditoriaEncadenada1764870000000';

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasTable('audit_events'))) return; // la crea RegistroAuditoria: no debería pasar

    await q.query(`ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "secuencia" bigint`);
    await q.query(`ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "hash_anterior" character varying(64)`);
    await q.query(`ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "hash" character varying(64)`);
    // La columna la agrega LibretaCamposSenasa; por si se corre sola.
    await q.query(`ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "actor_cuit" character varying(11)`);

    await q.query(`
      CREATE OR REPLACE FUNCTION auditoria_campo(v text) RETURNS text AS $$
        SELECT CASE WHEN v IS NULL THEN '~' ELSE length(v)::text || ':' || v END
      $$ LANGUAGE sql IMMUTABLE`);
    await q.query(`
      CREATE OR REPLACE FUNCTION auditoria_hash(r audit_events) RETURNS text AS $$
        SELECT encode(sha256(convert_to(concat_ws('|',
          'v1',
          auditoria_campo(r.secuencia::text),
          auditoria_campo(r.id::text),
          auditoria_campo(to_char(r.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),
          auditoria_campo(r.entity_type),
          auditoria_campo(r.entity_id::text),
          auditoria_campo(r.horse_id::text),
          auditoria_campo(r.organization_id::text),
          auditoria_campo(r.action),
          auditoria_campo(r.actor_id::text),
          auditoria_campo(r.actor_name),
          auditoria_campo(r.actor_role),
          auditoria_campo(r.actor_vet_license),
          auditoria_campo(r.actor_vet_province),
          auditoria_campo(r.actor_vet_status),
          auditoria_campo(r.actor_cuit),
          auditoria_campo(r.ip),
          auditoria_campo(r.platform),
          auditoria_campo(r.user_agent),
          auditoria_campo(r.changes::text),
          auditoria_campo(r.detail),
          auditoria_campo(r.hash_anterior)
        ), 'UTF8')), 'hex')
      $$ LANGUAGE sql STABLE`);

    // Bloquea escrituras de otros procesos (un contenedor viejo todavía
    // levantado durante el deploy) hasta el final de la transacción.
    await q.query(`LOCK TABLE "audit_events" IN SHARE ROW EXCLUSIVE MODE`);

    // ─── Backfill de las filas existentes ───
    await q.query(`ALTER TABLE "audit_events" DISABLE TRIGGER "audit_events_sin_cambios"`);
    try {
      await q.query(`
        DO $$
        DECLARE
          r audit_events;
          v_seq bigint;
          v_hash text;
        BEGIN
          SELECT secuencia, hash INTO v_seq, v_hash
            FROM audit_events WHERE secuencia IS NOT NULL
           ORDER BY secuencia DESC LIMIT 1;
          v_seq := COALESCE(v_seq, 0);
          FOR r IN SELECT * FROM audit_events WHERE secuencia IS NULL ORDER BY created_at, id LOOP
            v_seq := v_seq + 1;
            r.secuencia := v_seq;
            r.hash_anterior := v_hash;
            r.hash := auditoria_hash(r);
            UPDATE audit_events
               SET secuencia = r.secuencia, hash_anterior = r.hash_anterior, hash = r.hash
             WHERE id = r.id;
            v_hash := r.hash;
          END LOOP;
        END $$`);
    } finally {
      await q.query(`ALTER TABLE "audit_events" ENABLE TRIGGER "audit_events_sin_cambios"`);
    }

    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_audit_events_secuencia" ON "audit_events" ("secuencia")`,
    );

    // ─── Encadenado de cada INSERT nuevo ───
    await q.query(`
      CREATE OR REPLACE FUNCTION auditoria_encadenar() RETURNS trigger AS $$
      DECLARE
        v_seq bigint;
        v_hash text;
      BEGIN
        -- Un solo encadenador a la vez: el lock dura hasta el COMMIT, y el
        -- siguiente ya ve la fila confirmada (READ COMMITTED).
        PERFORM pg_advisory_xact_lock(8312026001);
        SELECT secuencia, hash INTO v_seq, v_hash
          FROM audit_events WHERE secuencia IS NOT NULL
         ORDER BY secuencia DESC LIMIT 1;
        NEW.secuencia := COALESCE(v_seq, 0) + 1;
        NEW.hash_anterior := v_hash;
        NEW.hash := auditoria_hash(NEW);
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql`);
    await q.query(`DROP TRIGGER IF EXISTS "audit_events_encadenar" ON "audit_events"`);
    await q.query(
      `CREATE TRIGGER "audit_events_encadenar" BEFORE INSERT ON "audit_events"
         FOR EACH ROW EXECUTE FUNCTION auditoria_encadenar()`,
    );

    // El trigger de solo agregado tiene que haber quedado activo.
    const activos: { tgname: string }[] = await q.query(
      `SELECT tgname FROM pg_trigger
        WHERE tgrelid = 'audit_events'::regclass AND tgenabled = 'O'
          AND tgname IN ('audit_events_sin_cambios', 'audit_events_sin_truncate', 'audit_events_encadenar')`,
    );
    if (activos.length !== 3) {
      throw new Error(
        `Auditoría: después del encadenado no quedaron activos los tres triggers (activos: ${activos.map((a) => a.tgname).join(', ') || 'ninguno'})`,
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TRIGGER IF EXISTS "audit_events_encadenar" ON "audit_events"`);
    await q.query(`DROP FUNCTION IF EXISTS auditoria_encadenar()`);
    await q.query(`DROP FUNCTION IF EXISTS auditoria_hash(audit_events)`);
    await q.query(`DROP FUNCTION IF EXISTS auditoria_campo(text)`);
    // Columnas, índice y hashes se conservan a propósito (ver arriba).
  }
}
