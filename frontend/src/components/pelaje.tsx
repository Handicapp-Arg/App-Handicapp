'use client';

import { useState } from 'react';
import { FormRow } from '@/components/nativo/list';
import { PELAJES, pelajeConMayuscula, pelajeEnLista } from '../../../packages/shared/src/pelajes';

const OTRO = '__otro__';

/**
 * Pelaje para elegir de la lista de pelajes criollos (la misma del móvil,
 * `packages/shared/src/pelajes`). "Otro" deja escribirlo; un valor viejo
 * escrito a mano se sigue mostrando y se puede corregir.
 */
export function CampoPelaje({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [otro, setOtro] = useState(!pelajeEnLista(value));
  return (
    <>
      <FormRow label="Pelaje" htmlFor={id}>
        <select
          id={id}
          value={otro ? OTRO : value.trim().toLowerCase()}
          onChange={(e) => {
            const v = e.target.value;
            setOtro(v === OTRO);
            onChange(v === OTRO ? '' : v);
          }}
          className="field-input"
        >
          <option value="">Sin especificar</option>
          {PELAJES.map((p) => <option key={p} value={p}>{pelajeConMayuscula(p)}</option>)}
          <option value={OTRO}>Otro (escribirlo)</option>
        </select>
      </FormRow>
      {otro && (
        <FormRow label="Cuál" htmlFor={`${id}-otro`}>
          <input
            id={`${id}-otro`}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Escribí el pelaje"
            autoCapitalize="none"
            className="field-input"
          />
        </FormRow>
      )}
    </>
  );
}
