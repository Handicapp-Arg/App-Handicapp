'use client';

import { useState } from 'react';
import type { AdminUser } from '@/hooks/use-admin';
import type { Horse } from '@/types';
import { ChevronIcon } from './chevron-icon';
import { Avatar } from '@/components/ui/avatar';
import { fechaCorta, fechaLarga } from '@/components/nativo/caballo';

interface UserTableProps {
  users: AdminUser[];
  roleLabel: string;
  allHorses: Horse[];
  roleKey: 'propietario' | 'establecimiento';
}

export function UserTable({ users, roleLabel, allHorses, roleKey }: UserTableProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!users.length) {
    return (
      <div className="rounded-[26px] bg-surface px-6 py-10 text-center text-[15px] text-label-2">
        No hay {roleLabel.toLowerCase()} registrados
      </div>
    );
  }

  const horsesForUser = (userId: string) =>
    allHorses.filter((h) =>
      roleKey === 'propietario' ? h.owner_id === userId : h.establishment_id === userId,
    );

  const toggle = (id: string) => setExpandedId((prev) => (prev === id ? null : id));

  return (
    <ul className="overflow-hidden rounded-[26px] bg-surface">
      {users.map((u) => {
        const open = expandedId === u.id;
        const horses = horsesForUser(u.id);
        return (
          <li key={u.id} className="group/row">
            <button
              type="button"
              onClick={() => toggle(u.id)}
              aria-expanded={open}
              className="flex w-full items-center gap-3 pl-4 text-left transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill"
            >
              <Avatar name={u.name} size="md" />
              <span className={`flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 ${open ? '' : 'border-b border-separator group-last/row:border-b-0'}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] leading-[22px] text-label">{u.name}</span>
                  <span className="block truncate text-[15px] leading-5 text-label-2">{u.email}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[17px] tabular-nums text-label-2">{u.horse_count}</span>
                  <span className="hidden text-[13px] text-label-3 sm:block">{fechaCorta(u.created_at)}</span>
                </span>
                <ChevronIcon open={open} />
              </span>
            </button>

            {open && (
              <div className="ml-[68px] border-b border-separator pb-3 pr-4 group-last/row:border-b-0">
                <p className="mb-2 text-[13px] font-semibold text-label-2">Caballos vinculados</p>
                {horses.length === 0 ? (
                  <p className="text-[15px] text-label-3">Sin caballos</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {horses.map((h) => (
                      <span key={h.id} className="inline-flex items-center rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-label">
                        {h.name}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[13px] text-label-2">Registro: {fechaLarga(u.created_at)}</p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
