'use client';

import { useState } from 'react';
import { Button } from '@/components/ui';
import { FormRow } from '@/components/nativo/list';
import { IconTilde } from '@/components/nativo/icons';
import { useBuscarUsuarioPorEmail, type PersonaEncontrada } from '@/hooks/use-horses';

const EMAIL_VALIDO = /^\S+@\S+\.\S+$/;

/**
 * Filas para buscar a UNA persona por su email exacto (va dentro de un
 * <FormGroup>). Muestra el nombre encontrado para confirmar antes de actuar;
 * no se expone la lista de usuarios. Igual que la hoja de la app móvil.
 */
export function BuscarPersonaPorEmail({
  id, role, value, onChange, descartar, noEncontrado = 'No encontramos a nadie con ese email.',
}: {
  id: string;
  role: 'propietario' | 'veterinario';
  /** Persona elegida (la encontrada y válida), o null. */
  value: PersonaEncontrada | null;
  onChange: (p: PersonaEncontrada | null) => void;
  /** Motivo para no ofrecer a la persona encontrada (ya asignada, uno mismo), o null. */
  descartar?: (p: PersonaEncontrada) => string | null;
  noEncontrado?: string;
}) {
  const [email, setEmail] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const buscarMut = useBuscarUsuarioPorEmail(role);
  const valido = EMAIL_VALIDO.test(email.trim());

  const buscar = async () => {
    if (!valido || buscarMut.isPending) return;
    onChange(null);
    setAviso(null);
    try {
      const p = await buscarMut.mutateAsync(email);
      if (!p) { setAviso(noEncontrado); return; }
      const motivo = descartar?.(p);
      if (motivo) { setAviso(motivo); return; }
      onChange(p);
    } catch {
      setAviso('No se pudo buscar. Probá de nuevo.');
    }
  };

  return (
    <>
      <FormRow label="Email" htmlFor={id}>
        <input
          id={id}
          type="email"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={email}
          placeholder="email@ejemplo.com"
          onChange={(e) => { setEmail(e.target.value); setAviso(null); if (value) onChange(null); }}
          // Enter busca (y no envía el formulario de la hoja).
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscar(); } }}
          className="field-input text-right"
        />
        <Button type="button" size="sm" variant="secondary" className="ml-2 shrink-0"
          disabled={!valido} loading={buscarMut.isPending} onClick={buscar}>
          Buscar
        </Button>
      </FormRow>
      {value && (
        <FormRow label="Nombre">
          <span className="min-w-0 flex-1 truncate text-right text-[17px] text-label" aria-live="polite">{value.name}</span>
          <IconTilde size={18} className="ml-2 shrink-0 text-[var(--sys-green)]" />
        </FormRow>
      )}
      {aviso && (
        <p role="status" className="px-4 py-3 text-[15px] leading-5 text-label-2">{aviso}</p>
      )}
    </>
  );
}
