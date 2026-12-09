import { useState } from 'react';
import { ActionSheet, type Accion } from '../ActionSheet';
import { CampoElegir, CampoTexto } from './Campos';

/**
 * Pelajes del caballo criollo / argentino, en el orden en que se usan más.
 * Se guardan en minúscula ("zaino colorado"), como venían escribiéndose; la
 * ficha los muestra con mayúscula inicial.
 */
export const PELAJES = [
  'alazán', 'alazán tostado', 'zaino', 'zaino colorado', 'zaino negro', 'tordillo',
  'tordillo mora', 'moro', 'oscuro', 'negro', 'colorado', 'bayo', 'gateado', 'lobuno',
  'overo', 'tobiano', 'rosillo', 'picazo', 'ruano', 'pangaré', 'doradillo', 'blanco',
] as const;

const mayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/**
 * Pelaje para elegir de la lista (no escribir). "Otro" deja escribirlo, para
 * los que no están; un valor viejo escrito a mano se sigue mostrando.
 */
export function CampoPelaje({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const enLista = !value || (PELAJES as readonly string[]).includes(value.trim().toLowerCase());
  const [otro, setOtro] = useState(!enLista);

  const acciones: Accion[] = [
    ...PELAJES.map((p) => ({ label: mayuscula(p), onPress: () => { setOtro(false); onChange(p); } })),
    { label: 'Otro (escribirlo)', onPress: () => { setOtro(true); onChange(''); } },
    ...(value ? [{ label: 'Sin pelaje', onPress: () => { setOtro(false); onChange(''); } }] : []),
  ];

  return (
    <>
      <CampoElegir label="Pelaje" valor={value && !otro ? mayuscula(value) : otro ? 'Otro' : undefined} placeholder="Elegir" onPress={() => setAbierto(true)} />
      {otro ? (
        <CampoTexto value={value} onChangeText={onChange} placeholder="Escribí el pelaje" autoCapitalize="none" autoFocus={!value} />
      ) : null}
      <ActionSheet visible={abierto} onClose={() => setAbierto(false)} title="Pelaje" acciones={acciones} />
    </>
  );
}
