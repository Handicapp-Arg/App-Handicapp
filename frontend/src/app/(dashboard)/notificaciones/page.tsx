'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileText, Receipt, AlertCircle, CheckCircle2, XCircle, Users, UserPlus, UserX,
  Home, Trophy, Award, Lock, ArrowUp, Bell, Check, Plus, Stethoscope, Camera, CalendarClock, ClipboardCheck, Trash2, Dna, type LucideIcon,
} from 'lucide-react';
import type { NotificationItem } from '../../../../../packages/shared/src/notification';
import { useNotifications, useMarkAsRead, useRemoveNotification } from '@/hooks/use-notifications';
import { useAcceptInvitation } from '@/hooks/use-organizations';
import { useToast } from '@/lib/toast-context';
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
  health_reminder:     { icon: Stethoscope,    color: 'var(--sys-pink)' },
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
  reproduccion:        { icon: Dna,            color: 'var(--sys-green)' },
  default:             { icon: Bell,           color: 'var(--sys-gray)' },
};

/** Título sin los emojis que el backend ponía adelante ("✅ Solicitud aceptada"): los avisos viejos los traen. */
const EMOJIS_AL_INICIO = /^(?:[☀-➿⭐⏰️‍]|[\uD83C-\uD83E][\uDC00-\uDFFF])+\s*/;
function limpiarTitulo(titulo: string): string {
  return titulo.replace(EMOJIS_AL_INICIO, '');
}

/* ───────────────────────── Cuándo ─────────────────────────
   Igual que el móvil: "Ahora", "Hace 5 min", la hora si es de hoy; "Ayer",
   el día de la semana si fue esta semana y la fecha corta para lo más viejo. */
const DAY_MS = 86_400_000;

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function momento(iso: string): string {
  const d = new Date(iso);
  const minutos = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (minutos < 1) return 'Ahora';
  if (minutos < 60) return `Hace ${minutos} min`;
  const dias = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY_MS);
  if (dias <= 0) return d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  if (dias === 1) return 'Ayer';
  const label = dias < 7
    ? d.toLocaleDateString('es-AR', { weekday: 'long' })
    : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/* ───────────────────────── Tile del aviso ─────────────────────────
   Cuadrado redondeado de color con el ícono del tipo, como en las listas de
   Hoy y Eventos (y como el móvil). */
function NotifTile({ n }: { n: NotificationItem }) {
  const meta = TYPE_META[n.type] ?? TYPE_META.default;
  const Icon = meta.icon;
  return (
    <IconTile color={meta.color} size={36}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
    </IconTile>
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
  onRemove: (n: NotificationItem) => void;
  busy: boolean;
};

function NotifRow({ n, onOpen, onMarkRead, onAcceptInvitation, onRemove, busy }: RowProps) {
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
    }
  }

  return (
    <li className="group/row">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onOpen(n)}
        onKeyDown={(e) => { if (e.key === 'Enter') onOpen(n); }}
        aria-label={n.read ? undefined : `Sin leer: ${limpiarTitulo(n.title)}`}
        className="group flex cursor-pointer items-start gap-3 pl-4 transition hover:bg-[rgba(118,118,128,0.06)] active:bg-fill"
      >
        <span className="shrink-0 py-3"><NotifTile n={n} /></span>
        <div className="flex min-w-0 flex-1 items-start gap-1 border-b border-separator py-3 pr-2 group-last/row:border-b-0">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className={cn('min-w-0 flex-1 line-clamp-2 text-[17px] leading-[22px] text-label', !n.read && 'font-semibold')}>{limpiarTitulo(n.title)}</p>
              <span className={cn('shrink-0 text-[15px] tabular-nums', n.read ? 'text-label-2' : 'text-[var(--sys-blue)]')}>{momento(n.updated_at ?? n.created_at)}</span>
              {/* Punto azul del sistema = sin leer (como Mail) */}
              {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--sys-blue)]" aria-hidden="true" />}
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
  const acceptInvitation = useAcceptInvitation();

  const busy = acceptInvitation.isPending;

  // Un aviso por caballo y por tema (como en el móvil): los recordatorios que se
  // repiten se muestran una sola vez, el más reciente, y lo que se haga con él
  // (leer, borrar) alcanza a sus repeticiones escondidas.
  const { avisos, repeticiones } = useMemo(() => {
    const sorted = [...(notifications ?? [])].sort((a, b) => (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at));
    const porClave = new Map<string, NotificationItem>();
    const reps = new Map<string, NotificationItem[]>();
    const lista: NotificationItem[] = [];
    for (const n of sorted) {
      const clave = `${n.horse_id ?? limpiarTitulo(n.title)}|${n.type}|${n.ref_id ?? ''}|${n.event_id ?? ''}`;
      const visible = porClave.get(clave);
      if (visible) { reps.get(visible.id)!.push(n); continue; }
      porClave.set(clave, n);
      reps.set(n.id, [n]);
      lista.push(n);
    }
    // Si alguna repetición está sin leer, el aviso visible cuenta como sin leer.
    const avisosVisibles = lista.map((n) => {
      const sinLeer = reps.get(n.id)!.some((x) => !x.read);
      return sinLeer === !n.read ? n : { ...n, read: !sinLeer };
    });
    return { avisos: avisosVisibles, repeticiones: reps };
  }, [notifications]);
  const grupo = (n: NotificationItem) => repeticiones.get(n.id) ?? [n];

  const handleRemove = (n: NotificationItem) => {
    const ids = grupo(n).map((x) => x.id);
    ids.forEach((id, i) => removeNotification.mutate(id, i === ids.length - 1 ? { onSuccess: () => toast.info('Aviso borrado') } : undefined));
  };
  // Como el móvil: lo sin leer arriba ("Nuevos") y lo ya leído debajo.
  const nuevos = avisos.filter((n) => !n.read);
  const anteriores = avisos.filter((n) => n.read);

  const unreadCount = nuevos.length;

  // Marcar leído es lo ÚNICO que baja el contador: abrir la página no lo toca.
  const markRead = (n: NotificationItem) => { for (const x of grupo(n)) if (!x.read) markAsRead.mutate(x.id); };

  // Tocar la fila: marca leída y lleva a lo que el aviso señala.
  const handleOpen = (n: NotificationItem) => {
    markRead(n);
    if (n.type === 'appointment_reminder') router.push('/agenda');
    else if (n.type.startsWith('join_')) router.push('/organizacion');
    // Servicio, control o parto: la pestaña Reproducción del caballo (el nacimiento apunta al potrillo).
    else if (n.type === 'reproduccion' && n.horse_id) router.push(`/caballos/${n.horse_id}?tab=reproduccion`);
    else if (n.horse_id) router.push(`/caballos/${n.horse_id}`);
    else if (n.type.startsWith('bill_') && n.ref_id) router.push(`/facturacion#factura-${n.ref_id}`);
    else if (n.event_id) router.push(`/eventos?event=${n.event_id}`);
  };

  const handleAcceptInvitation = (n: NotificationItem) => {
    acceptInvitation.mutate(n.ref_id!, {
      onSuccess: () => { markRead(n); toast.success('Te sumaste a la organización'); },
      onError: () => toast.error('No se pudo aceptar la invitación'),
    });
  };

  if (isLoading) return <ListSkeleton rows={5} />;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeader
        title="Avisos"
        subtitle={notifications?.length ? (unreadCount === 0 ? 'Todo leído' : unreadCount === 1 ? '1 sin leer' : `${unreadCount} sin leer`) : undefined}
      />

      {!notifications?.length && (
        <EmptyState
          icon={<Bell className="h-12 w-12" strokeWidth={1.5} />}
          title="Estás al día"
          message="Cuando haya novedades de tus caballos (vacunas, turnos, facturas), te avisamos acá."
        />
      )}

      <div className="space-y-6">
        {[
          { label: 'Nuevos', items: nuevos },
          { label: 'Anteriores', items: anteriores },
        ].filter((sec) => sec.items.length > 0).map((sec, i, secciones) => (
          <GroupedList
            key={sec.label}
            header={sec.label}
            headerAction={sec.label === 'Nuevos' ? (
              <button
                type="button"
                onClick={() => markAsRead.mutate(undefined)}
                disabled={markAsRead.isPending}
                className="text-[15px] font-semibold text-tint transition hover:text-tint-hover disabled:opacity-40"
              >
                Marcar leídos
              </button>
            ) : undefined}
            footer={i === secciones.length - 1 ? 'Cada caballo tiene un aviso por tema, que se actualiza solo.' : undefined}
          >
            {sec.items.map((n) => (
              <NotifRow
                key={n.id}
                n={n}
                onOpen={handleOpen}
                onMarkRead={markRead}
                onAcceptInvitation={handleAcceptInvitation}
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
