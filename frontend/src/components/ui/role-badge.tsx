import type { ComponentType } from 'react';
import { Crown, Building2, Stethoscope, ShieldCheck, ClipboardList, Wrench } from 'lucide-react';
import { HorseHead } from '@/components/icons/equine';
import { cn } from '@/lib/cn';

/**
 * Chip de rol unificado — color + ícono coherentes por rol, en toda la web.
 * Cubre los roles de plataforma (propietario, establecimiento, veterinario,
 * admin) y los roles operativos de organización (encargado, jinete, peón, etc.).
 * Neutro (gris del sistema): el rol es un dato, no un estado; el color queda para lo importante.
 */

type IconType = ComponentType<{ size?: number; className?: string }>;

interface RoleStyle {
  label: string;
  cls: string; // bg + text + ring (light + dark)
  Icon: IconType;
}

const ROLES: Record<string, RoleStyle> = {
  propietario: {
    label: 'Propietario',
    Icon: Crown,
    cls: 'bg-fill text-label-2',
  },
  establecimiento: {
    label: 'Establecimiento',
    Icon: Building2,
    cls: 'bg-fill text-label-2',
  },
  veterinario: {
    label: 'Veterinario',
    Icon: Stethoscope,
    cls: 'bg-fill text-label-2',
  },
  admin: {
    label: 'Administrador',
    Icon: ShieldCheck,
    cls: 'bg-fill text-label-2',
  },
  encargado: {
    label: 'Encargado',
    Icon: ClipboardList,
    cls: 'bg-fill text-label-2',
  },
  jinete: {
    label: 'Jinete',
    Icon: HorseHead,
    cls: 'bg-fill text-label-2',
  },
  peon: {
    label: 'Peón',
    Icon: Wrench,
    cls: 'bg-fill text-label-2',
  },
  // Vínculo persona–caballo del backend (`horse_users.role = 'assignee'`):
  // nunca mostrar la palabra en inglés.
  assignee: {
    label: 'Responsable',
    Icon: ClipboardList,
    cls: 'bg-fill text-label-2',
  },
};

// Alias de roles de organización → mismo estilo que su equivalente.
const ALIASES: Record<string, string> = {
  vet: 'veterinario',
  staff: 'encargado',
  owner_role: 'propietario',
  owner: 'propietario',
  'peón': 'peon',
};

function resolveRole(role: string): RoleStyle {
  const key = ALIASES[role] ?? role;
  return (
    ROLES[key] ?? {
      label: role.charAt(0).toUpperCase() + role.slice(1),
      Icon: ShieldCheck,
      cls: 'bg-fill text-label-2',
    }
  );
}

interface RoleBadgeProps {
  role: string;
  size?: 'sm' | 'md';
  /** Sobrescribe el texto del chip (ej. "Dueño" en organización). */
  label?: string;
  showIcon?: boolean;
  className?: string;
}

export function RoleBadge({ role, size = 'md', label, showIcon = true, className }: RoleBadgeProps) {
  const r = resolveRole(role);
  const Icon = r.Icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]',
        r.cls,
        className,
      )}
    >
      {showIcon && <Icon size={size === 'sm' ? 12 : 14} />}
      {label ?? r.label}
    </span>
  );
}
