import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Campos de la libreta que pide SENASA (v1.1, esquema de exportación 1.1.0).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): agrega las columnas
 * con el tipo exacto que declaran las entidades. Todas opcionales y
 * aditivas: no borra, no renombra y no toca datos existentes, así que las
 * apps ya instaladas siguen funcionando igual (no mandan ni leen estos
 * campos). En una base vacía no hace nada con las tablas que todavía no
 * existen: `synchronize` las crea completas.
 *
 * 1. `medical_records.result` (negativo · positivo · pendiente),
 *    `laboratory` (separado de la marca) y `protocol_number` (separado del
 *    lote).
 * 2. `users.cuit`: CUIT del veterinario firmante o del titular.
 * 3. `audit_events.actor_cuit`: foto del CUIT del veterinario al firmar (la
 *    tabla existe siempre: la crea RegistroAuditoria). Agregar una columna no
 *    es un UPDATE: el trigger de solo agregado no lo bloquea, y las filas
 *    viejas quedan con null.
 *
 * `down` no borra nada: son datos sanitarios que se conservan 10 años.
 */
export class LibretaCamposSenasa1764860000000 implements MigrationInterface {
  name = 'LibretaCamposSenasa1764860000000';

  public async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('medical_records')) {
      await q.query(`ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "result" character varying(20)`);
      await q.query(`ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "laboratory" character varying`);
      await q.query(`ALTER TABLE "medical_records" ADD COLUMN IF NOT EXISTS "protocol_number" character varying`);
    }
    if (await q.hasTable('users')) {
      await q.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "cuit" character varying(11)`);
    }
    if (await q.hasTable('audit_events')) {
      await q.query(`ALTER TABLE "audit_events" ADD COLUMN IF NOT EXISTS "actor_cuit" character varying(11)`);
    }
  }

  public async down(): Promise<void> {
    // A propósito, nada: ver arriba.
  }
}
