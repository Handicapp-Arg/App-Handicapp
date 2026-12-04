import { BadgeCheck } from 'lucide-react';
import type { User } from '@/types';
import { cn } from '@/lib/utils';

/**
 * Badge de verificación (solo visual).
 *
 * - `VetVerifiedBadge`: check azul estilo redes, va JUNTO AL NOMBRE de un
 *   veterinario con matrícula aprobada.
 */

/* ─── Helpers ─── */

/** True si el usuario es veterinario con matrícula aprobada. */
export function isVetVerified(
  user?: Pick<User, 'role' | 'vet_license_status'> | null,
): boolean {
  return user?.role === 'veterinario' && user?.vet_license_status === 'approved';
}

/* ─── Vet verificado ─── */

const VET_SIZE = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
} as const;

interface VetVerifiedBadgeProps {
  /** `sm` para inline junto a nombres, `md` para el header de perfil. */
  size?: keyof typeof VET_SIZE;
  className?: string;
  title?: string;
}

/**
 * Check azul de "veterinario verificado", pensado para ir junto al nombre.
 * Dark-safe: navy/azul info que se aclara en dark.
 */
export function VetVerifiedBadge({
  size = 'sm',
  className,
  title = 'Veterinario con matrícula verificada',
}: VetVerifiedBadgeProps) {
  return (
    <span title={title} aria-label={title} className="inline-flex shrink-0 items-center">
      <BadgeCheck
        strokeWidth={2.4}
        className={cn(
          'text-blue-600 dark:text-blue-400',
          VET_SIZE[size],
          className,
        )}
      />
    </span>
  );
}
