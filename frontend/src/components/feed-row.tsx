'use client';

import Link from 'next/link';
import { Camera, Activity, AlertTriangle, ClipboardList } from 'lucide-react';
import type { HoyFeedItem } from '@/hooks/use-dashboard';
import { Avatar } from '@/components/ui/avatar';
import { HorseHead } from '@/components/icons/equine';

/**
 * Una fila del feed de Supervisión (rutina, foto, monta, aviso).
 * La comparten la página de Supervisión y el bloque del rol en Hoy, así el
 * encargado ve la misma fila en los dos lugares.
 */

export const FEED_KIND_META: Record<
  HoyFeedItem['kind'],
  { label: string; icon: typeof ClipboardList }
> = {
  rutina: { label: 'Rutina', icon: ClipboardList },
  foto: { label: 'Foto', icon: Camera },
  entrenamiento: { label: 'Entrenamiento', icon: Activity },
  aviso: { label: 'Aviso', icon: AlertTriangle },
};

/** Hora si fue hoy; día y hora si no, para que el feed no mienta al día siguiente. */
export const formatFeedTime = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  return sameDay
    ? d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export function FeedRow({
  item,
  alert = false,
  compact = false,
}: {
  item: HoyFeedItem;
  alert?: boolean;
  /** En Hoy no se muestra la foto: es un resumen, no el feed completo. */
  compact?: boolean;
}) {
  const meta = FEED_KIND_META[item.kind];
  const Icon = meta.icon;

  return (
    <div className="flex items-start gap-3 px-4 py-3.5">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
        alert
          ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'
          : 'bg-clay-50 text-clay-600 dark:bg-clay-500/15 dark:text-clay-300'
      }`}>
        <Icon size={17} strokeWidth={1.9} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900 leading-snug">
              {alert && <AlertTriangle size={13} className="mr-1 inline text-red-500 align-[-1px]" />}
              {item.title}
            </p>
            {item.detail && <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{item.detail}</p>}
          </div>
          <span className="shrink-0 text-[10px] font-medium text-gray-400 pt-0.5">{formatFeedTime(item.at)}</span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link
            href={`/caballos/${item.horse_id}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-primary)] hover:underline"
          >
            <HorseHead size={13} />
            {item.horse_name}
          </Link>
          {item.author_name && (
            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
              <Avatar name={item.author_name} size="xs" className="!h-4 !w-4 !text-[8px]" />
              {item.author_name}
            </span>
          )}
        </div>

        {!compact && item.kind === 'foto' && item.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.photo_url}
            alt={item.title}
            className="mt-2 h-28 w-full max-w-[200px] rounded-xl object-cover border border-[var(--surface-card-border)]"
          />
        )}
      </div>
    </div>
  );
}
