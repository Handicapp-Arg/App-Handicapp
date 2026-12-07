import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Haras y módulo reproductivo (docs/HARAS.md).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): crea columnas,
 * tablas e índices con el tipo y el nombre exactos que declaran las entidades,
 * así `synchronize` solo agrega las claves foráneas (con sus nombres). En una
 * base vacía no hace nada y `synchronize` crea todo completo.
 *
 * 1. `organizations.org_type`: 'caballeriza' (todas las existentes) o 'haras'.
 * 2. Tablas nuevas, vacías: `reproductive_profiles` (plantel),
 *    `breeding_seasons` (temporadas), `reproductive_services` (servicios),
 *    `pregnancy_checks` (controles) y `foalings` (partos).
 *
 * No toca datos existentes. `down` deja la base como estaba (borra las tablas
 * nuevas con lo que tengan y la columna).
 */
export class HarasReproduccion1764850000000 implements MigrationInterface {
  name = 'HarasReproduccion1764850000000';

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasTable('organizations'))) return;

    await q.query(
      `ALTER TABLE "organizations" ADD COLUMN IF NOT EXISTS "org_type" character varying(20) NOT NULL DEFAULT 'caballeriza'`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "reproductive_profiles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "horse_id" uuid NOT NULL,
        "organization_id" uuid,
        "kind" character varying(20) NOT NULL,
        "available_for_service" boolean NOT NULL DEFAULT true,
        "service_price" numeric(12,2),
        "service_currency" character varying(3),
        "notes" text,
        "created_by" uuid,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_reproductive_profiles" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_reproductive_profiles_horse" ON "reproductive_profiles" ("horse_id")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "breeding_seasons" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "organization_id" uuid NOT NULL,
        "name" character varying(60) NOT NULL,
        "start_date" date NOT NULL,
        "end_date" date NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_breeding_seasons" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_breeding_seasons_org" ON "breeding_seasons" ("organization_id", "start_date")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "reproductive_services" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "organization_id" uuid,
        "mare_id" uuid NOT NULL,
        "stallion_id" uuid,
        "stallion_name" character varying(120),
        "service_date" date NOT NULL,
        "type" character varying(30) NOT NULL,
        "recipient_mare_id" uuid,
        "vet_id" uuid,
        "vet_name" character varying(120),
        "notes" text,
        "status" character varying(20) NOT NULL DEFAULT 'servida',
        "agenda" jsonb NOT NULL DEFAULT '[]',
        "certified_by" uuid,
        "certified_at" TIMESTAMP WITH TIME ZONE,
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_reproductive_services" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reproductive_services_mare" ON "reproductive_services" ("mare_id", "service_date")`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_reproductive_services_org" ON "reproductive_services" ("organization_id", "service_date")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "pregnancy_checks" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "service_id" uuid NOT NULL,
        "check_date" date NOT NULL,
        "result" character varying(20) NOT NULL,
        "embryos" smallint,
        "heartbeat" boolean,
        "vet_id" uuid,
        "vet_name" character varying(120),
        "notes" text,
        "certified_by" uuid,
        "certified_at" TIMESTAMP WITH TIME ZONE,
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pregnancy_checks" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pregnancy_checks_service" ON "pregnancy_checks" ("service_id", "check_date")`,
    );

    await q.query(`
      CREATE TABLE IF NOT EXISTS "foalings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "service_id" uuid NOT NULL,
        "foaling_date" date NOT NULL,
        "result" character varying(10) NOT NULL,
        "sex" character varying(10),
        "color" character varying(60),
        "foal_id" uuid,
        "notes" text,
        "certified_by" uuid,
        "certified_at" TIMESTAMP WITH TIME ZONE,
        "created_by" uuid NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_foalings" PRIMARY KEY ("id")
      )`);
    await q.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_foalings_service" ON "foalings" ("service_id")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "foalings"`);
    await q.query(`DROP TABLE IF EXISTS "pregnancy_checks"`);
    await q.query(`DROP TABLE IF EXISTS "reproductive_services"`);
    await q.query(`DROP TABLE IF EXISTS "breeding_seasons"`);
    await q.query(`DROP TABLE IF EXISTS "reproductive_profiles"`);
    await q.query(`ALTER TABLE "organizations" DROP COLUMN IF EXISTS "org_type"`);
  }
}
