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

/* ───────────────────────── Tipo de aviso → ícono + tono ─────────────────────────
   El tono es el color de la insignia sobre el avatar (y del ícono cuando no hay foto
   ni actor). Solo cuatro tonos: lo que exige acción o alarma va en danger, lo que se
   resolvió bien en success, dinero en amber, el resto en el acento de marca. */
type Tone = 'brand' | 'danger' | 'success' | 'amber' | 'neutral';

const TONE_BG: Record<Tone, string> = {
  brand:   'bg-[var(--color-primary)]',
  danger:  'bg-[var(--color-danger-500)]',
  success: 'bg-[var(--color-success-500)]',
  amber:   'bg-[var(--color-amber-glow)]',
  neutral: 'bg-gray-300',
};

const TONE_FG: Record<Tone, string> = {
  brand:   'text-[var(--color-primary)]',
  danger:  'text-[var(--color-danger-500)]',
  success: 'text-[var(--color-success-700)]',
  amber:   'text-[var(--color-amber-glow)]',
  neutral: 'text-gray-400',
};

const TYPE_META: Record<string, { icon: LucideIcon; tone: Tone }> = {
  event_created:       { icon: FileText,     tone: 'brand' },
  activity_photo:      { icon: Camera,       tone: 'brand' },
  routine_filled:      { icon: ClipboardCheck, tone: 'success' },
  health_reminder:     { icon: AlertCircle,  tone: 'danger' },
  appointment_reminder:{ icon: CalendarClock, tone: 'brand' },
  billing:             { icon: Receipt,      tone: 'amber' },
  bill_created:        { icon: Receipt,      tone: 'amber' },
  bill_disputed:       { icon: AlertCircle,  tone: 'danger' },
  contract:            { icon: FileText,     tone: 'brand' },
  contract_signed:     { icon: CheckCircle2, tone: 'success' },
  contract_rejected:   { icon: XCircle,      tone: 'danger' },
  invitation_received: { icon: Plus,         tone: 'brand' },
  invitation_accepted: { icon: Users,        tone: 'success' },
  boarding_request:    { icon: Home,         tone: 'brand' },
  boarding_accepted:   { icon: CheckCircle2, tone: 'success' },
  boarding_rejected:   { icon: XCircle,      tone: 'danger' },
  join_request:        { icon: UserPlus,     tone: 'brand' },
  join_approved:       { icon: Users,        tone: 'success' },
  join_rejected:       { icon: UserX,        tone: 'danger' },
  bid_placed:          { icon: Trophy,       tone: 'amber' },
  auction_won:         { icon: Award,        tone: 'success' },
  auction_closed:      { icon: Lock,         tone: 'neutral' },
  auction_outbid:      { icon: ArrowUp,      tone: 'danger' },
  appointment_done:    { icon: Check,        tone: 'success' },
  default:             { icon: Bell,         tone: 'neutral' },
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
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
}

/* ───────────────────────── Avatar del aviso ─────────────────────────
   Prioridad: foto del caballo (con insignia del tipo abajo a la derecha)
   → iniciales del actor → ícono del tipo. Leído: todo atenuado. */
function NotifAvatar({ n }: { n: NotificationItem }) {
  const meta = TYPE_META[n.type] ?? TYPE_META.default;
  const Icon = meta.icon;
  // La insignia lleva el borde del color de fondo de la fila para "recortarse" sobre la foto.
  const badgeRing = n.read ? 'ring-[var(--surface-page)]' : 'ring-[var(--surface-card)] dark:ring-[var(--surface-page)]';
  const badgeBg = n.read ? TONE_BG.neutral : TONE_BG[meta.tone];

  const badge = (
    <span className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full ring-2 ${badgeRing} ${badgeBg}`}>
      {n.read ? <Check className="h-3 w-3 text-white" strokeWidth={3} /> : <Icon className="h-3 w-3 text-white" strokeWidth={3} />}
    </span>
  );

  if (n.horse?.image_url) {
    return (
      <span className={`relative shrink-0 ${n.read ? 'opacity-70' : ''}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={n.horse.image_url} alt={n.horse.name} className="block h-11 w-11 rounded-2xl object-cover" />
        {badge}
      </span>
    );
  }

  if (n.actor) {
    return (
      <span className={`relative shrink-0 ${n.read ? 'opacity-70' : ''}`}>
        <Avatar name={n.actor.name} size="md" shape="rounded" className="h-11 w-11 shadow-none" />
        {badge}
      </span>
    );
  }

  return (
    <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${n.read ? 'bg-gray-100 text-gray-400' : `bg-[var(--surface-card)] ${TONE_FG[meta.tone]}`}`}>
      <Icon className="h-5 w-5" strokeWidth={1.9} />
    </span>
  );
}

/* ───────────────────────── Fila ───────────────────────── */
const PILL = 'inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-semibold transition cursor-pointer disabled:opacity-50';
const PILL_DARK = `${PILL} bg-gray-900 text-[var(--surface-page)] hover:opacity-90`;
const PILL_LIGHT = `${PILL} bg-[var(--surface-card)] text-gray-900 shadow-sm hover:bg-gray-50`;
const PILL_MUTED = `${PILL} bg-[var(--surface-card)] text-gray-500 shadow-sm hover:text-gray-700`;
const PILL_BRAND = `${PILL} bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)]`;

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
          <button type="button" className={PILL_DARK} onClick={stop(() => { onMarkRead(n); router.push(`/caballos/${n.horse_id}?tab=medico`); })}>Ver libreta</button>
          <button type="button" className={PILL_LIGHT} onClick={stop(() => { onMarkRead(n); router.push('/agenda'); })}>Agendar turno</button>
        </>
      );
    } else if (n.type === 'invitation_received' && n.ref_id) {
      actions = (
        <>
          <button type="button" disabled={busy} className={PILL_BRAND} onClick={stop(() => onAcceptInvitation(n))}>Aceptar</button>
          <button type="button" disabled={busy} className={PILL_MUTED} onClick={stop(() => onMarkRead(n))}>Ahora no</button>
        </>
      );
    } else if (n.type === 'join_request' && n.ref_id) {
      // Aprobar exige orgId y el rol a asignar, que el aviso no trae: se resuelve en Organización.
      actions = (
        <button type="button" className={PILL_DARK} onClick={stop(() => { onMarkRead(n); router.push('/organizacion'); })}>Ver solicitud</button>
      );
    } else if (n.type === 'boarding_request' && n.ref_id) {
      actions = (
        <>
          <button type="button" disabled={busy} className={PILL_BRAND} onClick={stop(() => onAcceptBoarding(n))}>Aceptar</button>
          <button type="button" disabled={busy} className={PILL_MUTED} onClick={stop(() => onRejectBoarding(n))}>Rechazar</button>
        </>
      );
    }
  }

  if (n.read) {
    // Leída: mismo contenido, otra cara (sin tinte, sin punto, atenuada). No se
    // resume: en cualquier app la fila leída conserva su mensaje.
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(n)}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(n); }}
        className="group flex cursor-pointer items-start gap-3 rounded-2xl px-2.5 py-3 transition hover:bg-gray-100/60 dark:hover:bg-white/5"
      >
        <NotifAvatar n={n} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <p className="flex-1 text-[15px] font-medium leading-snug tracking-tight text-gray-500">{n.title}</p>
            <span className="shrink-0 text-xs text-gray-400 tabular-nums">{timeOf(n.updated_at ?? n.created_at)}</span>
          </div>
          {n.message && <p className="mt-0.5 text-sm leading-5 text-gray-400">{n.message}</p>}
        </div>
        <BotonBorrar onClick={stop(() => onRemove(n))} />
      </div>
    );
  }

  // No leída: fondo suave del acento, título en negrita, mensaje completo, punto.
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(n)}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(n); }}
      className="group flex cursor-pointer items-start gap-3 rounded-2xl bg-clay-500/8 px-2.5 py-3 transition hover:bg-clay-500/12 dark:bg-clay-300/10 dark:hover:bg-clay-300/15"
    >
      <NotifAvatar n={n} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="flex-1 text-[15px] font-bold leading-snug tracking-tight text-gray-900">{n.title}</p>
          <span className="shrink-0 text-xs text-gray-500 tabular-nums">{timeOf(n.updated_at ?? n.created_at)}</span>
        </div>
        <p className="mt-0.5 text-sm leading-5 text-gray-600">{n.message}</p>
        {actions && <div className="mt-2.5 flex flex-wrap gap-2">{actions}</div>}
      </div>
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--color-primary)]" aria-label="Sin leer" />
      <BotonBorrar onClick={stop(() => onRemove(n))} />
    </div>
  );
}

/** Aparece al pasar el mouse por la fila (en táctil, siempre): el "deslizar para borrar" de la web. */
function BotonBorrar({ onClick }: { onClick: (e: React.MouseEvent) => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Borrar el aviso"
      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 group-hover:opacity-100 dark:hover:bg-red-500/10 dark:hover:text-red-400 [@media(hover:none)]:opacity-100"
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
    <div className="space-y-5">
      <PageHeader
        title="Avisos"
        action={
          <button
            type="button"
            onClick={() => markAsRead.mutate(undefined)}
            disabled={markAsRead.isPending || unreadCount === 0}
            className="text-sm font-semibold text-[var(--color-primary)] transition hover:text-[var(--color-primary-hover)] disabled:opacity-40 disabled:cursor-default cursor-pointer"
          >
            Marcar leídos
          </button>
        }
      />

      {!notifications?.length && (
        <EmptyState
          icon={<Bell className="h-7 w-7" strokeWidth={1.5} />}
          title="Sin avisos"
          message="Cuando haya actividad en tus caballos, aparecerá aquí."
        />
      )}

      {sections.map((section) => (
        <section key={section.label} className="space-y-1.5">
          <p className="px-2 text-xs font-semibold uppercase tracking-wide text-gray-400">{section.label}</p>
          {section.items.map((n, i) => {
            // Entre dos leídas seguidas va un hilo fino; las no leídas ya se separan por su fondo.
            const prev = section.items[i - 1];
            const divider = n.read && prev?.read;
            return (
              <div key={n.id}>
                {divider && <div className="ml-[3.75rem] mr-2 h-px bg-[var(--surface-card-border)]" />}
                <NotifRow
                  n={n}
                  onOpen={handleOpen}
                  onMarkRead={markRead}
                  onAcceptInvitation={handleAcceptInvitation}
                  onAcceptBoarding={handleAcceptBoarding}
                  onRejectBoarding={handleRejectBoarding}
                  onRemove={handleRemove}
                  busy={busy}
                />
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
