import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * `rutina-tareas.ts` es una COPIA de `packages/shared/src/rutina.ts` (el build
 * del backend no ve `packages/`). Este test impide que diverjan en silencio.
 */
describe('rutina-tareas (espejo de packages/shared/src/rutina.ts)', () => {
  it('es idéntico byte a byte al módulo compartido', () => {
    const backend = readFileSync(join(__dirname, 'rutina-tareas.ts'), 'utf8');
    const shared = readFileSync(
      join(__dirname, '../../../packages/shared/src/rutina.ts'),
      'utf8',
    );
    expect(backend).toBe(shared);
  });
});
