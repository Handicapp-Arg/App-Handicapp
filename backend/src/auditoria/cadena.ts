import { createHash } from 'crypto';

/**
 * Cadena de hashes del registro de auditoría (ver la migración
 * `1764870000000-AuditoriaEncadenada`, que la calcula en la base al insertar).
 *
 * Esta es una SEGUNDA implementación de la misma fórmula, a propósito: la
 * verificación no usa la función de la base, así que alguien que reescriba
 * filas y también la función `auditoria_hash` no pasa la verificación. La
 * fórmula está documentada para que un tercero (SENASA) pueda recalcularla
 * con la exportación JSON.
 */

export const VERSION_CADENA = 'v1';

/**
 * Una fila tal como la lee la verificación: todo como texto, igual que lo
 * hashea la base (`created_at` en UTC con microsegundos, `changes` como el
 * texto de jsonb, `secuencia` como número en texto).
 */
export interface FilaCadena {
  secuencia: string | null;
  id: string;
  created_at: string;
  entity_type: string;
  entity_id: string | null;
  horse_id: string | null;
  organization_id: string | null;
  action: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_role: string | null;
  actor_vet_license: string | null;
  actor_vet_province: string | null;
  actor_vet_status: string | null;
  actor_cuit: string | null;
  ip: string | null;
  platform: string | null;
  user_agent: string | null;
  changes: string;
  detail: string | null;
  hash_anterior: string | null;
  hash: string | null;
}

/** Campos que entran al hash, en orden. `hash` no (es el resultado). */
export const CAMPOS_CANONICOS = [
  'secuencia', 'id', 'created_at', 'entity_type', 'entity_id', 'horse_id', 'organization_id',
  'action', 'actor_id', 'actor_name', 'actor_role', 'actor_vet_license', 'actor_vet_province',
  'actor_vet_status', 'actor_cuit', 'ip', 'platform', 'user_agent', 'changes', 'detail',
  'hash_anterior',
] as const satisfies readonly (keyof FilaCadena)[];

/** `largo:valor` (largo en caracteres, como `length()` de Postgres) o `~` si es null. */
function campo(v: string | null): string {
  return v == null ? '~' : `${[...v].length}:${v}`;
}

export function textoCanonico(f: FilaCadena): string {
  return [VERSION_CADENA, ...CAMPOS_CANONICOS.map((c) => campo(f[c]))].join('|');
}

export function hashDe(f: FilaCadena): string {
  return createHash('sha256').update(textoCanonico(f), 'utf8').digest('hex');
}

export interface Ruptura {
  secuencia: string | null;
  id: string;
  motivo: string;
}

/**
 * Verificador incremental: se le pasan las filas en orden de `secuencia`, de
 * a lotes, y guarda la primera ruptura. Lo usan la verificación y la
 * exportación (que verifica mientras exporta).
 */
export class VerificadorCadena {
  private esperado = 1n;
  private hashPrevio: string | null = null;
  verificadas = 0;
  ruptura: Ruptura | null = null;

  get ultimoHash(): string | null {
    return this.hashPrevio;
  }

  agregar(f: FilaCadena): void {
    if (this.ruptura) return;
    const romper = (motivo: string) => {
      this.ruptura = { secuencia: f.secuencia, id: f.id, motivo };
    };
    if (f.secuencia == null) return romper('Fila sin encadenar (no tiene secuencia ni hash)');
    if (BigInt(f.secuencia) !== this.esperado) {
      return romper(`Falta o sobra una fila: se esperaba la secuencia ${this.esperado} y vino la ${f.secuencia}`);
    }
    if ((f.hash_anterior ?? null) !== this.hashPrevio) {
      return romper('El hash anterior no coincide con el hash de la fila previa');
    }
    if (f.hash !== hashDe(f)) {
      return romper('El contenido de la fila no coincide con su hash (fue modificada)');
    }
    this.verificadas += 1;
    this.esperado += 1n;
    this.hashPrevio = f.hash;
  }
}
