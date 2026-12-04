'use client';

import { useState, type FormEvent } from 'react';
import { FileText } from 'lucide-react';
import { usePedigree, usePedigreeTree, useUpsertPedigree, useSearchHorsesForPedigree } from '@/hooks/use-pedigree';
import { GroupedList, ListRow, FormGroup, FormRow } from '@/components/nativo/list';
import { Sheet } from '@/components/nativo/sheet';
import PedigreeTree from './PedigreeTree';
import type { Horse as HorseType } from '@/types';

/** Nombre con búsqueda: si el caballo está en HandicApp, se vincula. */
function HorseSearchInput({
  id, value, onChange, onSelect,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  onSelect: (id: string, name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const { data: results = [] } = useSearchHorsesForPedigree(value);

  return (
    <div className="w-full">
      <input
        id={id}
        className="field-input"
        value={value}
        placeholder="Nombre"
        autoComplete="off"
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open && value.length >= 2 && results.length > 0 && (
        <ul className="mb-2 overflow-hidden rounded-[12px] bg-fill">
          {results.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[15px] text-label transition hover:bg-fill-2"
                onMouseDown={() => { onSelect(h.id, h.name); onChange(h.name); setOpen(false); }}
              >
                <span className="truncate">{h.name}</span>
                <span className="shrink-0 text-[13px] text-label-2">En HandicApp</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ABUELOS = [
  { key: 'paternal_grandsire_name', label: 'Abuelo paterno' },
  { key: 'paternal_granddam_name', label: 'Abuela paterna' },
  { key: 'maternal_grandsire_name', label: 'Abuelo materno' },
  { key: 'maternal_granddam_name', label: 'Abuela materna' },
] as const;

function PedigreeFormSheet({ horseId, onClose }: { horseId: string; onClose: () => void }) {
  const { data: existing } = usePedigree(horseId);
  const upsert = useUpsertPedigree(horseId);

  const [form, setForm] = useState({
    sire_id: existing?.sire_id ?? '',
    sire_name: existing?.sire_name ?? existing?.sire?.name ?? '',
    sire_registration_number: existing?.sire_registration_number ?? '',
    dam_id: existing?.dam_id ?? '',
    dam_name: existing?.dam_name ?? existing?.dam?.name ?? '',
    dam_registration_number: existing?.dam_registration_number ?? '',
    paternal_grandsire_name: existing?.paternal_grandsire_name ?? '',
    paternal_granddam_name: existing?.paternal_granddam_name ?? '',
    maternal_grandsire_name: existing?.maternal_grandsire_name ?? '',
    maternal_granddam_name: existing?.maternal_granddam_name ?? '',
  });
  const tieneAbuelos = ABUELOS.some(({ key }) => form[key]);
  const [showGrandparents, setShowGrandparents] = useState(tieneAbuelos);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const dto = Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, v || undefined]),
    ) as Record<keyof typeof form, string | undefined>;
    await upsert.mutateAsync(dto);
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="Pedigrí" formId="form-pedigri" confirmLabel="Guardar" confirmLoading={upsert.isPending} size="lg">
      <form id="form-pedigri" onSubmit={handleSave} className="space-y-6">
        <FormGroup header="Padre">
          <FormRow label="Nombre" htmlFor="ped-padre">
            <HorseSearchInput
              id="ped-padre"
              value={form.sire_name}
              onChange={(v) => setForm((f) => ({ ...f, sire_name: v, sire_id: '' }))}
              onSelect={(id) => setForm((f) => ({ ...f, sire_id: id }))}
            />
          </FormRow>
          <FormRow label="Registro" htmlFor="ped-padre-reg">
            <input id="ped-padre-reg" className="field-input" value={form.sire_registration_number} placeholder="Opcional"
              onChange={(e) => setForm((f) => ({ ...f, sire_registration_number: e.target.value }))} />
          </FormRow>
        </FormGroup>

        <FormGroup header="Madre">
          <FormRow label="Nombre" htmlFor="ped-madre">
            <HorseSearchInput
              id="ped-madre"
              value={form.dam_name}
              onChange={(v) => setForm((f) => ({ ...f, dam_name: v, dam_id: '' }))}
              onSelect={(id) => setForm((f) => ({ ...f, dam_id: id }))}
            />
          </FormRow>
          <FormRow label="Registro" htmlFor="ped-madre-reg">
            <input id="ped-madre-reg" className="field-input" value={form.dam_registration_number} placeholder="Opcional"
              onChange={(e) => setForm((f) => ({ ...f, dam_registration_number: e.target.value }))} />
          </FormRow>
        </FormGroup>

        {showGrandparents ? (
          <FormGroup header="Abuelos">
            {ABUELOS.map(({ key, label }) => (
              <FormRow key={key} label={label} htmlFor={`ped-${key}`}>
                <input id={`ped-${key}`} className="field-input" value={form[key]} placeholder="Opcional"
                  onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
              </FormRow>
            ))}
          </FormGroup>
        ) : (
          <button type="button" onClick={() => setShowGrandparents(true)} className="pl-5 text-[17px] text-tint">
            Agregar abuelos
          </button>
        )}

        {upsert.isError && (
          <p role="alert" className="px-5 text-[13px] text-sys-red-text">No se pudo guardar. Probá de nuevo.</p>
        )}
      </form>
    </Sheet>
  );
}

export default function PedigreeSection({ horse, canEdit }: { horse: HorseType; canEdit: boolean }) {
  const [showForm, setShowForm] = useState(false);
  const [treeDepth, setTreeDepth] = useState<2 | 3>(2);
  const { data: pedigree, isLoading } = usePedigree(horse.id);
  const { data: tree } = usePedigreeTree(horse.id, treeDepth);
  const docs = pedigree?.documents ?? [];

  return (
    <>
      <GroupedList
        header="Genealogía"
        headerAction={canEdit && !isLoading ? (
          <button type="button" onClick={() => setShowForm(true)} className="text-[15px] text-tint">
            {pedigree ? 'Editar' : 'Agregar'}
          </button>
        ) : undefined}
      >
        {isLoading ? (
          <li className="h-[52px] animate-pulse" />
        ) : !pedigree ? (
          <ListRow title={<span className="text-label-2">Sin pedigrí cargado</span>} chevron={false} />
        ) : (
          <li className="space-y-4 p-4">
            {tree && <PedigreeTree node={tree} depth={treeDepth} onDepthChange={setTreeDepth} />}
            {docs.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {docs.map((doc) => (
                  <a key={doc.id} href={doc.file_url} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[13px] text-label transition hover:bg-fill-2">
                    <FileText size={14} className="shrink-0 text-label-2" aria-hidden /> {doc.file_name}
                  </a>
                ))}
              </div>
            )}
          </li>
        )}
      </GroupedList>

      {showForm && <PedigreeFormSheet horseId={horse.id} onClose={() => setShowForm(false)} />}
    </>
  );
}
