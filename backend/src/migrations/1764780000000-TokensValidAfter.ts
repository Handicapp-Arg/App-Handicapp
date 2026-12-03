import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Seguridad: `users.tokens_valid_after`. Los access tokens emitidos antes de
 * ese instante dejan de valer (cambio o reseteo de contraseña, borrado de
 * cuenta).
 *
 * Corre ANTES de `synchronize` (ver CierreRutinaYAvisos): agrega la columna con
 * el mismo tipo que declara la entidad (`timestamptz`, nullable), así
 * `synchronize` no la toca. En una base vacía no hace nada.
 */
export class TokensValidAfter1764780000000 implements MigrationInterface {
  name = 'TokensValidAfter1764780000000';

  public async up(q: QueryRunner): Promise<void> {
    if (await q.hasTable('users')) {
      await q.query(
        `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "tokens_valid_after" TIMESTAMP WITH TIME ZONE`,
      );
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "tokens_valid_after"`,
    );
  }
}
