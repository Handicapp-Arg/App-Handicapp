'use client';

import Link from 'next/link';
import { Camera, Activity, AlertTriangle, ClipboardList } from 'lucide-react';
import type { HoyFeedItem } from '@/hooks/use-dashboard';
import { fechaCorta } from '@/components/nativo/caballo';

/**
 * Una fila del feed de Supervisión (rutina, foto, monta, aviso).
 * La comparten la página de Supervisión y el bloque del rol en Hoy, así el
 * encargado ve la misma fila en los dos lugares.
 */

export const FEED_KIND_META: Record<
  HoyFeedItem['kind'],
  { label: string; icon: typeof ClipboardList; color: string }
> = {
  rutina: { label: 'Rutina', icon: ClipboardList, color: 'var(--sys-orange)' },
  foto: { label: 'Foto', icon: Camera, color: 'var(--sys-blue)' },
  entrenamiento: { label: 'Entrenamiento', icon: Activity, color: 'var(--sys-green)' },
  aviso: { label: 'Aviso', icon: AlertTriangle, color: 'var(--sys-red)' },
};

/** Hora si fue hoy; día y hora si no, para que el feed no mienta al día siguiente. */
export const formatFeedTime = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const hora = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // Lo cargado solo con fecha llega a medianoche: ahí la hora no dice nada.
  const sinHora = d.getHours() === 0 && d.getMinutes() === 0;
  if (sameDay) return sinHora ? 'Hoy' : hora;
  return sinHora ? fechaCorta(iso) : `${fechaCorta(iso)} · ${hora}`;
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
    <div className="flex items-start gap-3 px-4 py-3">
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-white"
        style={{ backgroundColor: alert ? 'var(--sys-red)' : meta.color }}
      >
        <Icon size={18} strokeWidth={2.2} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-[17px] leading-[22px] ${alert ? 'text-sys-red-text' : 'text-label'}`}>{item.title}</p>
            {item.detail && <p className="mt-0.5 line-clamp-2 text-[15px] leading-5 text-label-2">{item.detail}</p>}
          </div>
          <span className="shrink-0 pt-0.5 text-[15px] tabular-nums text-label-2">{formatFeedTime(item.at)}</span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-label-2">
          <Link href={`/caballos/${item.horse_id}`} className="font-semibold text-tint hover:underline">
            {item.horse_name}
          </Link>
          {item.author_name && <span>· {item.author_name}</span>}
        </div>

        {!compact && item.kind === 'foto' && item.photo_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.photo_url}
            alt={item.title}
            className="mt-2 h-32 w-full max-w-[220px] rounded-[14px] object-cover"
          />
        )}
      </div>
    </div>
  );
}
