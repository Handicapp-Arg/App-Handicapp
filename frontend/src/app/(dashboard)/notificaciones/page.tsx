'use client';

import { useMemo } from 'react';
import { isFeatureEnabled } from '@/lib/features';
import { useRouter } from 'next/navigation';
import {
  FileText, Receipt, AlertCircle, CheckCircle2, XCircle, Users, UserPlus, UserX,
  Home, Trophy, Award, Lock, ArrowUp, Bell, Check, Plus, Camera, CalendarClock, ClipboardCheck, Trash2, type LucideIcon,
} from 'lucide-react';
import type { NotificationItem } from '../../../../../packages/shared/src/notification';
import { useNotifications, useMarkAsRead, useRemoveNotification } from '@/hooks/use-notifications';
import { useAcceptInvitation } from '@/hooks/use-organizations';
import { useAcceptBoardingRequest, useRejectBoardingRequest } from '@/hooks/use-boarding-requests';
import { useToast } from '@/lib/toast-context';
import { Avatar } from '@/components/ui/avatar';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ListSkeleton } from '@/components/ui/page-skeletons';
import { GroupedList, IconTile } from '@/components/nativo/list';
import { cn } from '@/lib/cn';

/* ───────────────────────── Tipo de aviso → ícono + color del sistema ─────────────────────────
   Tiles de color como en Ajustes. Mismo código de color que las categorías de
   evento: salud rosa, turnos rojo, dinero azul, rutina naranja, lo resuelto
   en verde, lo que salió mal en rojo, el resto en gris. */
const TYPE_META: Record<string, { icon: LucideIcon; color: string }> = {
  event_created:       { icon: FileText,       color: 'var(--sys-green)' },
  activity_photo:      { icon: Camera,         color: 'var(--sys-indigo)' },
  routine_filled:      { icon: ClipboardCheck, color: 'var(--sys-orange)' },
  health_reminder:     { icon: AlertCircle,    color: 'var(--sys-pink)' },
  appointment_reminder:{ icon: CalendarClock,  color: 'var(--sys-red)' },
  billing:             { icon: Receipt,        color: 'var(--sys-blue)' },
  bill_created:        { icon: Receipt,        color: 'var(--sys-blue)' },
  bill_disputed:       { icon: AlertCircle,    color: 'var(--sys-red)' },
  contract:            { icon: FileText,       color: 'var(--sys-blue)' },
  contract_signed:     { icon: CheckCircle2,   color: 'var(--sys-green)' },
  contract_rejected:   { icon: XCircle,        color: 'var(--sys-red)' },
  invitation_received: { icon: Plus,           color: 'var(--sys-blue)' },
  invitation_accepted: { icon: Users,          color: 'var(--sys-green)' },
  boarding_request:    { icon: Home,           color: 'var(--sys-purple)' },
  boarding_accepted:   { icon: CheckCircle2,   color: 'var(--sys-green)' },
  boarding_rejected:   { icon: XCircle,        color: 'var(--sys-red)' },
  join_request:        { icon: UserPlus,       color: 'var(--sys-purple)' },
  join_approved:       { icon: Users,          color: 'var(--sys-green)' },
  join_rejected:       { icon: UserX,          color: 'var(--sys-red)' },
  bid_placed:          { icon: Trophy,         color: 'var(--sys-orange)' },
  auction_won:         { icon: Award,          color: 'var(--sys-green)' },
  auction_closed:      { icon: Lock,           color: 'var(--sys-gray)' },
  auction_outbid:      { icon: ArrowUp,        color: 'var(--sys-red)' },
  appointment_done:    { icon: Check,          color: 'var(--sys-green)' },
  default:             { icon: Bell,           color: 'var(--sys-gray)' },
};

/* ───────────────────────── Agrupar por día ─────────────────────────
   Igual que el móvil: Hoy, Ayer, el día de la semana si fue esta semana,
   y la fecha para lo más viejo. La hora va en cada fila. */
const DAY_MS = 86_400_000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function dayLabel(iso: string, todayStart: number): string {
  const diffDays = Math.round((todayStart - startOfDay(new Date(iso))) / DAY_MS);
  if (diffDays <= 0) return 'Hoy';
  if (diffDays === 1) return 'Ayer';
  const d = new Date(iso);
  const label = diffDays < 7
    ? d.toLocaleDateString('es-AR', { weekday: 'long' })
    : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function timeOf(iso: string) {
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/* ───────────────────────── Imagen del aviso ─────────────────────────
   Foto del caballo (con el tile del tipo abajo a la derecha) → iniciales del
   actor (con tile) → tile del tipo solo. */
function NotifAvatar({ n }: { n: NotificationItem }) {
  const meta = TYPE_META[n.type] ?? TYPE_META.default;
  const Icon = meta.icon;

  const insignia = (
    <span aria-hidden="true" className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-[6px] text-white ring-2 ring-[var(--surface)]"
      style={{ backgroundColor: meta.color }}>
      <Icon className="h-3 w-3" strokeWidth={3} />
    </span>
  );

  if (n.horse?.image_url) {
    return (
      <span className="relative shrink-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={n.horse.image_url} alt={n.horse.name} className="block h-11 w-11 rounded-full object-cover" />
        {insignia}
      </span>
    );
  }

  if (n.actor) {
    return (
      <span className="relative shrink-0">
        <Avatar name={n.actor.name} size="md" className="h-11 w-11 shadow-none" />
        {insignia}
      </span>
    );
  }

  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center">
      <IconTile color={meta.color} size={36}>
        <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
      </IconTile>
    </span>
  );
}

/* ───────────────────────── Fila ───────────────────────── */
const PILL = 'inline-flex h-[34px] items-center rounded-full px-3.5 text-[15px] font-semibold transition cursor-pointer disabled:opacity-50 active:scale-[0.97]';
const PILL_TINT = `${PILL} bg-tint text-white hover:bg-tint-hover`;
const PILL_SOFT = `${PILL} bg-tint-soft text-tint`;
const PILL_GRIS = `${PILL} bg-fill text-label hover:bg-fill-2`;

type RowProps = {
  n: NotificationItem;
  onOpen: (n: NotificationItem) => void;
  onMarkRead: (n: NotificationItem) => void;
  onAcceptInvitation: (n: NotificationItem) => void;
  onAcceptBoarding: (n: NotificationItem) => void;
  onRejectBoarding: (n: NotificationItem) => void;
  onRemove: (n: NotificationItem) => void;
  busy: boolean;
};

function NotifRow({ n, onOpen, onMarkRead, onAcceptInvitation, onAcceptBoarding, onRejectBoarding, onRemove, busy }: RowProps) {
  const router = useRouter();

  // Las acciones viven dentro de la fila clickeable: frenar el burbujeo para no navegar dos veces.
  const stop = (fn: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); fn(); };

  let actions: React.ReactNode = null;
  if (!n.read) {
    if (n.type === 'health_reminder' && n.horse_id) {
      actions = (
        <>
          <button type="button" className={PILL_SOFT} onClick={stop(() => { onMarkRead(n); router.push(`/caballos/${n.horse_id}?tab=medico`); })}>Ver libreta</button>
          <button type="button" className={PILL_GRIS} onClick={stop(() => { onMarkRead(n); router.push('/agenda'); })}>Agendar turno</button>
        </>
      );
    } else if (n.type === 'invitation_received' && n.ref_id) {
      actions = (
        <>
          <button type="button" disabled={busy} className={PILL_TINT} onClick={stop(() => onAcceptInvitation(n))}>Aceptar</button>
          <button type="button" disabled={busy} className={PILL_GRIS} onClick={stop(() => onMarkRead(n))}>Ahora no</button>
        </>
      );
    } else if (n.type === 'join_request' && n.ref_id) {
      // Aprobar exige orgId y el rol a asignar, que el aviso no trae: se resuelve en Organización.
      actions = (
        <button type="button" className={PILL_SOFT} onClick={stop(() => { onMarkRead(n); router.push('/organizacion'); })}>Ver solicitud</button>
      );
    } else if (n.type === 'boarding_request' && n.ref_id) {
      actions = (
        <>
          <button type="button" disabled={busy} className={PILL_TINT} onClick={stop(() => onAcceptBoarding(n))}>Aceptar</button>
          <button type="button" disabled={busy} className={PILL_GRIS} onClick={stop(() => onRejectBoarding(n))}>Rechazar</button>
        </>
      );
    }
  }

  return (
    <li className="group/row">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(n)}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(n); }}
        aria-label={n.read ? undefined : `Sin leer: ${n.title}`}
        className="group flex cursor-pointer items-start gap-3 pl-2.5 transition hover:bg-[rgba(118,118,128,0.06)] active:bg-fill"
      >
        {/* Punto azul del sistema = sin leer (como Mail) */}
        <span className="flex w-2 shrink-0 justify-center pt-[30px]" aria-hidden="true">
          {!n.read && <span className="h-2 w-2 rounded-full bg-[var(--sys-blue)]" />}
        </span>
        <span className="py-3"><NotifAvatar n={n} /></span>
        <div className="flex min-w-0 flex-1 items-start gap-1 border-b border-separator py-3 pr-2 group-last/row:border-b-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2">
              <p className={cn('min-w-0 flex-1 truncate text-[17px] leading-[22px] text-label', !n.read && 'font-semibold')}>{n.title}</p>
              <span className="shrink-0 text-[15px] tabular-nums text-label-2">{timeOf(n.updated_at ?? n.created_at)}</span>
            </div>
            {n.message && <p className="mt-0.5 line-clamp-2 text-[15px] leading-5 text-label-2">{n.message}</p>}
            {actions && <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div>}
          </div>
          <BotonBorrar onClick={stop(() => onRemove(n))} />
        </div>
      </div>
    </li>
  );
}

/** Aparece al pasar el mouse por la fila (en táctil, siempre): el "deslizar para borrar" de la web. */
function BotonBorrar({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Borrar el aviso"
      className="-mr-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label-3 opacity-0 transition hover:bg-fill hover:text-sys-red-text focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
    >
      <Trash2 className="h-4 w-4" strokeWidth={2} />
    </button>
  );
}

/* ───────────────────────── Página ───────────────────────── */
export default function NotificacionesPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: notifications, isLoading } = useNotifications();
  const markAsRead = useMarkAsRead();
  const removeNotification = useRemoveNotification();
  const handleRemove = (n: NotificationItem) => { removeNotification.mutate(n.id, { onSuccess: () => toast.info('Aviso borrado') }); };
  const acceptInvitation = useAcceptInvitation();
  const acceptBoarding = useAcceptBoardingRequest();
  const rejectBoarding = useRejectBoardingRequest();

  const busy = acceptInvitation.isPending || acceptBoarding.isPending || rejectBoarding.isPending;

  // Secciones por día, más nuevo primero. Se recalcula solo si cambia la lista.
  const sections = useMemo(() => {
    const todayStart = startOfDay(new Date());
    const sorted = [...(notifications ?? [])].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
    const out: { label: string; items: NotificationItem[] }[] = [];
    for (const n of sorted) {
      const label = dayLabel(n.updated_at ?? n.created_at, todayStart);
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(n);
      else out.push({ label, items: [n] });
    }
    return out;
  }, [notifications]);

  const unreadCount = notifications?.filter((n) => !n.read).length ?? 0;

  // Marcar leído es lo ÚNICO que baja el contador: abrir la página no lo toca.
  const markRead = (n: NotificationItem) => { if (!n.read) markAsRead.mutate(n.id); };

  // Tocar la fila: marca leída y lleva a lo que el aviso señala.
  const handleOpen = (n: NotificationItem) => {
    markRead(n);
    if (n.type === 'appointment_reminder') router.push('/agenda');
    else if (n.type.startsWith('join_')) router.push('/organizacion');
    else if (n.horse_id) router.push(`/caballos/${n.horse_id}`);
    else if (n.type.startsWith('bill_') && n.ref_id) router.push(`/facturacion#factura-${n.ref_id}`);
    else if (n.type === 'boarding_request' && isFeatureEnabled('solicitudes')) router.push('/solicitudes');
    else if (n.event_id) router.push(`/eventos?event=${n.event_id}`);
  };

  const handleAcceptInvitation = (n: NotificationItem) => {
    acceptInvitation.mutate(n.ref_id!, {
      onSuccess: () => { markRead(n); toast.success('Te sumaste a la organización'); },
      onError: () => toast.error('No se pudo aceptar la invitación'),
    });
  };

  const handleAcceptBoarding = (n: NotificationItem) => {
    acceptBoarding.mutate(n.ref_id!, {
      onSuccess: () => { markRead(n); toast.success('Solicitud de pensión aceptada'); },
      onError: () => toast.error('No se pudo aceptar la solicitud'),
    });
  };

  const handleRejectBoarding = (n: NotificationItem) => {
    rejectBoarding.mutate(n.ref_id!, {
      onSuccess: () => { markRead(n); toast.info('Solicitud rechazada'); },
      onError: () => toast.error('No se pudo rechazar la solicitud'),
    });
  };

  if (isLoading) return <ListSkeleton rows={5} />;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Avisos"
        subtitle={notifications?.length ? (unreadCount === 0 ? 'Todo leído' : unreadCount === 1 ? '1 sin leer' : `${unreadCount} sin leer`) : undefined}
        action={unreadCount > 0 ? (
          <button
            type="button"
            onClick={() => markAsRead.mutate(undefined)}
            disabled={markAsRead.isPending}
            className="text-[17px] text-tint transition hover:text-tint-hover disabled:opacity-40"
          >
            Marcar todo como leído
          </button>
        ) : undefined}
      />

      {!notifications?.length && (
        <EmptyState
          icon={<Bell className="h-12 w-12" strokeWidth={1.5} />}
          title="Sin avisos"
          message="Cuando haya novedades de tus caballos, aparecen acá."
        />
      )}

      <div className="mx-auto max-w-3xl space-y-6">
        {sections.map((section) => (
          <GroupedList key={section.label} header={section.label}>
            {section.items.map((n) => (
              <NotifRow
                key={n.id}
                n={n}
                onOpen={handleOpen}
                onMarkRead={markRead}
                onAcceptInvitation={handleAcceptInvitation}
                onAcceptBoarding={handleAcceptBoarding}
                onRejectBoarding={handleRejectBoarding}
                onRemove={handleRemove}
                busy={busy}
              />
            ))}
          </GroupedList>
        ))}
      </div>
    </div>
  );
}
