/**
 * Color de avatar (iniciales) — elegible por el usuario, con fallback automático.
 * Gemelo de `frontend/src/lib/avatar-color.ts`: misma paleta, mismos ids y mismo
 * hash → el mismo usuario tiene el MISMO color en web y en la app.
 *
 * Sistema Nativo (2026-12): tonos SOBRIOS (iniciales sobre degradé apagado),
 * mismos ids. La web conserva los tonos viejos hasta que se alinee.
 *
 * Prioridad: color ELEGIDO (`avatar_color`) → si no eligió, hash del nombre.
 * Los ids son estables y coinciden con el back (AVATAR_COLOR_IDS).
 */

export const AVATAR_PALETTE = [
  { id: 'cuero',     from: '#6B5A4C', to: '#4A3D33' },
  { id: 'terracota', from: '#7A5C55', to: '#57403B' },
  { id: 'ocre',      from: '#7D6A47', to: '#5A4C33' },
  { id: 'oliva',     from: '#5E6B4E', to: '#434D38' },
  { id: 'herrumbre', from: '#2F6B54', to: '#1F4C3B' },
  { id: 'piedra',    from: '#5F6670', to: '#434950' },
  { id: 'vino',      from: '#6A4A57', to: '#4B343E' },
  { id: 'musgo',     from: '#4F6457', to: '#38473E' },
] as const;

export type AvatarColorId = (typeof AVATAR_PALETTE)[number]['id'];

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return h;
}

/** Devuelve los dos tonos (degradé) para un usuario. `colorId` (elegido) tiene prioridad. */
export function avatarColors(
  seed: string | null | undefined,
  colorId?: string | null,
): { from: string; to: string } {
  const chosen = colorId ? AVATAR_PALETTE.find((p) => p.id === colorId) : undefined;
  const s = (seed ?? '').trim() || '?';
  const tone = chosen ?? AVATAR_PALETTE[hashSeed(s) % AVATAR_PALETTE.length];
  return { from: tone.from, to: tone.to };
}

/** Color SÓLIDO (el tono oscuro `to`, contrasta con texto blanco) para `backgroundColor`. */
export function avatarColor(
  seed: string | null | undefined,
  colorId?: string | null,
): string {
  return avatarColors(seed, colorId).to;
}

/** Iniciales (hasta 2) a partir de un nombre. */
export function initialsOf(name: string | null | undefined): string {
  return (
    (name ?? '')
      .split(' ')
      .map((w) => w[0])
      .filter(Boolean)
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'
  );
}
