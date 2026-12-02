/**
 * Cuentas de prueba del "Acceso rápido · dev" del login.
 *
 * NO importar este archivo de forma estática: `login.tsx` lo pide con un
 * `require` dentro de `if (__DEV__)` para que quede fuera del bundle de
 * producción.
 */
export const DEV_USERS = [
  { email: 'admin@handicapp.com',           password: 'handicapp2026', name: 'Alejo Admin',          role: 'Administrador' },
  { email: 'establecimiento@handicapp.com', password: 'handicapp2026', name: 'Haras Los Pinos',       role: 'Establecimiento' },
  { email: 'propietario@handicapp.com',     password: 'handicapp2026', name: 'Juan Propietario',      role: 'Propietario' },
  { email: 'propietario2@handicapp.com',    password: 'handicapp2026', name: 'Maria Propietaria',     role: 'Propietario' },
  { email: 'veterinario@handicapp.com',     password: 'handicapp2026', name: 'Dr. Pablo Veterinario', role: 'Veterinario' },
  { email: 'encargado@handicapp.com',       password: 'handicapp2026', name: 'Carlos Encargado',      role: 'Encargado' },
  { email: 'jinete@handicapp.com',          password: 'handicapp2026', name: 'Diego Jinete',          role: 'Jinete' },
  { email: 'peon@handicapp.com',            password: 'handicapp2026', name: 'Ramón Peón',            role: 'Peón' },
];
