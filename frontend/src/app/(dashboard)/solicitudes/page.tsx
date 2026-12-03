'use client';

import { useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import {
  useBoardingRequests,
  useAcceptBoardingRequest,
  useRejectBoardingRequest,
  type BoardingRequest,
} from '@/hooks/use-boarding-requests';
import { Inbox } from 'lucide-react';
import { PageHeader, EmptyState, ListSkeleton } from '@/components/ui';
import { Segmented, EstadoChip } from '@/components/nativo/controls';
import { IconTile } from '@/components/nativo/list';
import { IconCaballo } from '@/components/nativo/icons';
import { fechaCorta } from '@/components/nativo/caballo';

/* ─── Estado ─── */
const STATUS_META: Record<BoardingRequest['status'], { label: string; tono: 'ok' | 'alerta' | 'aviso' }> = {
  pending:  { label: 'Pendiente', tono: 'aviso' },
  accepted: { label: 'Aceptada',  tono: 'ok' },
  rejected: { label: 'Rechazada', tono: 'alerta' },
};

type Filter = 'all' | BoardingRequest['status'];
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all',      label: 'Todas' },
  { value: 'pending',  label: 'Pendientes' },
  { value: 'accepted', label: 'Aceptadas' },
  { value: 'rejected', label: 'Rechazadas' },
];

/* ─── Fila ─── */
function RequestRow({
  req,
  isEstab,
  onAccept,
  onReject,
  pending,
}: {
  req: BoardingRequest;
  isEstab: boolean;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  pending: boolean;
}) {
  const meta = STATUS_META[req.status];
  const quien = isEstab
    ? [req.requester?.name, req.requester?.email].filter(Boolean).join(' · ')
    : `A ${req.establishment?.name ?? '—'}`;

  return (
    <li className="group/req flex gap-3 pl-4">
      <span className="flex shrink-0 pt-3">
        <IconTile color="var(--sys-indigo)" size={36}><IconCaballo size={20} /></IconTile>
      </span>
      <div className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/req:border-b-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold leading-[22px] text-label">{req.horse?.name ?? '—'}</p>
            <p className="mt-0.5 truncate text-[15px] leading-5 text-label-2">{quien}</p>
          </div>
          <span className="shrink-0 pt-0.5 text-[15px] text-label-2">{fechaCorta(req.created_at)}</span>
        </div>

        {req.message && <p className="mt-1.5 text-[15px] leading-5 text-label">“{req.message}”</p>}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <EstadoChip tono={meta.tono}>{meta.label}</EstadoChip>
          {/* Acciones: solo el establecimiento, con la solicitud pendiente */}
          {isEstab && req.status === 'pending' && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => onReject(req.id)}
                className="h-[34px] rounded-full bg-fill px-3.5 text-[15px] font-semibold text-sys-red-text disabled:opacity-50"
              >
                Rechazar
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => onAccept(req.id)}
                className="h-[34px] rounded-full bg-tint px-3.5 text-[15px] font-semibold text-white disabled:opacity-50"
              >
                {pending ? '…' : 'Aceptar'}
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

/* ─── Page ─── */
export default function SolicitudesPage() {
  const { user } = useAuth();
  const { data: requests, isLoading } = useBoardingRequests();
  const accept = useAcceptBoardingRequest();
  const reject = useRejectBoardingRequest();
  const [filter, setFilter] = useState<Filter>('all');
  const [actingId, setActingId] = useState<string | null>(null);

  const isEstab = user?.role === 'establecimiento';

  const filtered = (requests ?? []).filter(
    (r) => filter === 'all' || r.status === filter,
  );

  const pendingCount = (requests ?? []).filter((r) => r.status === 'pending').length;

  const handleAccept = async (id: string) => {
    setActingId(id);
    await accept.mutateAsync(id).catch(() => {});
    setActingId(null);
  };

  const handleReject = async (id: string) => {
    setActingId(id);
    await reject.mutateAsync(id).catch(() => {});
    setActingId(null);
  };

  const subtitulo = pendingCount > 0
    ? `${pendingCount} pendiente${pendingCount > 1 ? 's' : ''}`
    : isEstab ? 'Pedidos para traer caballos' : 'Las que enviaste';

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Solicitudes de pensión" subtitle={subtitulo} />

      <Segmented
        ariaLabel="Filtrar solicitudes"
        value={filter}
        onChange={setFilter}
        scroll
        className="mb-5 sm:max-w-lg"
        options={FILTERS.map((f) => ({ ...f, badge: f.value === 'pending' ? pendingCount : undefined }))}
      />

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : filtered.length === 0 ? (
        <div className="rounded-[26px] bg-surface">
          <EmptyState
            icon={Inbox}
            title="Sin solicitudes"
            message={
              filter !== 'all'
                ? `No hay solicitudes ${FILTERS.find((f) => f.value === filter)?.label.toLowerCase() ?? ''}.`
                : isEstab
                ? 'Cuando un propietario pida traer su caballo, aparece acá.'
                : 'Buscá establecimientos en el Directorio para enviar una.'
            }
          />
        </div>
      ) : (
        <div className="overflow-hidden rounded-[26px] bg-surface">
          <ul>
            {filtered.map((req) => (
              <RequestRow
                key={req.id}
                req={req}
                isEstab={isEstab}
                onAccept={handleAccept}
                onReject={handleReject}
                pending={actingId === req.id}
              />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
