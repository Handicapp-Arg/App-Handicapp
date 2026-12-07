'use client';

import { ShieldCheck } from 'lucide-react';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { EmptyState } from '@/components/ui/empty-state';
import { fechaCorta } from '@/components/nativo/caballo';
import { horaCorta } from '@/hooks/use-medical';
import {
  useAuditoriaCaballo, tituloEvento, lineasEvento, quienEvento, eventoDestructivo,
} from '@/hooks/use-auditoria';

/**
 * Auditoría del caballo: cada cambio de su identificación, titularidad,
 * radicación y libreta, con quién, cuándo y desde dónde. Solo lectura. La ven
 * sus propietarios y el admin (espejo de `caballos/[id]/auditoria.tsx` del
 * móvil).
 */
export function HojaAuditoriaCaballo({
  horseId, horseName, open, onClose,
}: { horseId: string; horseName: string; open: boolean; onClose: () => void }) {
  const q = useAuditoriaCaballo(horseId, open);
  const eventos = (q.data?.pages ?? []).flatMap((p) => p.eventos);

  return (
    <Sheet open={open} onClose={onClose} title="Auditoría" description={horseName} size="lg" bodyClassName="px-4 pb-6 pt-2">
      {q.isError && eventos.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No se pudo cargar la auditoría" action={{ label: 'Reintentar', onClick: () => q.refetch() }} />
      ) : q.isLoading ? (
        <GroupedList><ListRow title={<span className="text-label-2">Cargando…</span>} chevron={false} /></GroupedList>
      ) : eventos.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Sin cambios registrados" message="Acá va a quedar cada cambio de la libreta y de la identificación." />
      ) : (
        <GroupedList footer="No se borra nada: cada corrección y anulación queda acá con quién y cuándo.">
          {eventos.map((e) => {
            const lineas = lineasEvento(e, fechaCorta);
            return (
              <li key={e.id} className="border-b border-separator px-4 py-[11px] last:border-b-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className={`text-[17px] leading-[22px] ${eventoDestructivo(e) ? 'text-sys-red-text' : 'text-label'}`}>
                    {tituloEvento(e)}
                  </span>
                  <span className="shrink-0 text-[15px] leading-5 text-label-2">{fechaCorta(e.created_at)} · {horaCorta(e.created_at)}</span>
                </div>
                <p className="mt-0.5 text-[15px] leading-5 text-label-2">
                  {quienEvento(e)}{e.ip ? ` · IP ${e.ip}` : ''}
                </p>
                {e.detail && <p className="mt-1 text-[15px] leading-5 text-label">{e.detail}</p>}
                {lineas.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {lineas.map((l) => (
                      <li key={l.campo} className="text-[15px] leading-5 text-label">
                        <span className="text-label-2">{l.campo}: </span>
                        {e.action === 'alta' || l.antes === null
                          ? l.despues ?? 'vacío'
                          : <><span className="text-label-2 line-through">{l.antes}</span> → {l.despues ?? 'vacío'}</>}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </GroupedList>
      )}
      {q.hasNextPage && (
        <button
          type="button"
          onClick={() => q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mx-auto mt-4 block text-[15px] font-semibold text-tint disabled:opacity-50"
        >
          {q.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
        </button>
      )}
    </Sheet>
  );
}
