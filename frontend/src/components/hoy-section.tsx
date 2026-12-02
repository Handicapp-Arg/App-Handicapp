'use client';

import Link from 'next/link';
import {
  AlertTriangle, Activity, Bell, CalendarDays, Check, ChevronRight, ClipboardList, Receipt, Syringe,
} from 'lucide-react';
import { useHoy, type Hoy, type HoyAtencionFila, type HoyTurno, type HoyBloque } from '@/hooks/use-dashboard';
import { ZONA_HORARIA } from '../../../packages/shared/src/sanidad';
import { FeedRow } from '@/components/feed-row';
import { HorseHead } from '@/components/icons/equine';
import { SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';

/**
 * Hoy: los tres bloques con los que arranca la familia de gestión
 * (docs/adr/0001). Es un estado, no una lista: Atención, Hoy en agenda y el
 * bloque del rol. El backend arma el contenido; acá solo se pinta, igual que
 * en el móvil.
 */

/* ─── formato ─── */

/** Fechas de la libreta vienen como YYYY-MM-DD: el T12 evita el corrimiento de zona. */
const fechaCorta = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
    .toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });

/** La hora del turno siempre en horario argentino, sin importar dónde esté el navegador. */
const horaTurno = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: ZONA_HORARIA });

/* ─── piezas ─── */

function Bloque({ titulo, icon: Icon, accion, children, tone = 'neutral' }: {
  titulo: string;
  icon: typeof ClipboardList;
  accion?: { label: string; href: string };
  children: React.ReactNode;
  tone?: 'neutral' | 'alert';
}) {
  const alert = tone === 'alert';
  return (
    <section className={`overflow-hidden rounded-2xl border shadow-[var(--shadow-card)] ${
      alert
        ? 'border-red-200 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10'
        : 'border-[var(--surface-card-border)] bg-[var(--surface-card)]'
    }`}>
      <div className={`flex items-center justify-between px-4 py-3 border-b ${
        alert ? 'border-red-100 dark:border-red-500/15' : 'border-[var(--surface-card-border)]'
      }`}>
        <h2 className={`flex items-center gap-2 text-sm font-semibold ${
          alert ? 'text-red-800 dark:text-red-300' : 'text-gray-900'
        }`}>
          <Icon size={16} className={alert ? 'text-red-600 dark:text-red-400' : 'text-gray-400'} />
          {titulo}
        </h2>
        {accion && (
          <Link href={accion.href} className="inline-flex items-center gap-0.5 text-xs font-medium text-[var(--color-primary)] hover:underline">
            {accion.label} <ChevronRight size={13} />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function FotoCaballo({ url, name }: { url: string | null; name: string | null }) {
  return (
    <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-gray-100 dark:bg-gray-800">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={name ?? ''} className="h-full w-full object-cover" />
        : <div className="flex h-full items-center justify-center text-gray-300"><HorseHead size={18} /></div>}
    </div>
  );
}

/* ─── Atención ─── */

/** Destino de una fila con nombre: la libreta del caballo o la factura. */
const hrefAtencion = (fila: HoyAtencionFila) =>
  fila.kind === 'factura'
    ? `/facturacion#factura-${fila.bill_id}`
    : `/caballos/${fila.horse_id}?tab=medico`;

function Atencion({ data }: { data: Hoy['atencion'] }) {
  const hayFilas = data.filas.length > 0;
  // Lleva a su propio filtro (no al de atención): "sin cargar" es información que falta,
  // no una alarma, y mezclarlo con lo vencido dejaba la lista casi igual que sin filtrar.
  const sinCargar = data.sin_cargar_caballos > 0 && (
    <Link href="/caballos?sin_cargar=1"
      className="flex items-center justify-between px-4 py-2.5 text-xs text-gray-500 transition hover:bg-gray-50 dark:hover:bg-white/5">
      Faltan vacunas por cargar en {data.sin_cargar_caballos} caballo{data.sin_cargar_caballos === 1 ? '' : 's'}
      <ChevronRight size={14} className="shrink-0 text-gray-300" />
    </Link>
  );

  if (!hayFilas) {
    return (
      <Bloque titulo="Atención" icon={Check}>
        <div className="flex items-center gap-3 px-4 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
            <Check size={18} strokeWidth={2.4} />
          </span>
          <p className="text-sm font-semibold text-gray-900">Está todo al día</p>
        </div>
        {sinCargar && <div className="border-t border-[var(--surface-card-border)]">{sinCargar}</div>}
      </Bloque>
    );
  }

  return (
    <Bloque titulo="Atención" icon={AlertTriangle} tone="alert">
      <div className="divide-y divide-red-100 dark:divide-red-500/15">
        {data.filas.slice(0, 3).map((fila) => (
          <Link key={fila.id} href={hrefAtencion(fila)}
            className="flex items-center gap-3 px-4 py-3 transition hover:bg-red-100/50 dark:hover:bg-red-500/10">
            {fila.kind === 'factura'
              ? <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70 text-red-600 dark:bg-red-500/15 dark:text-red-400"><Receipt size={17} /></span>
              : <FotoCaballo url={fila.photo_url} name={fila.horse_name} />}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-gray-900">{fila.titulo}</p>
              <p className="truncate text-xs text-red-700 dark:text-red-300">{fila.detalle}</p>
            </div>
            <ChevronRight size={16} className="shrink-0 text-red-300" />
          </Link>
        ))}
        {data.mas > 0 && (
          <Link href="/caballos?atencion=1"
            className="flex items-center justify-between px-4 py-2.5 text-xs font-medium text-red-700 transition hover:bg-red-100/50 dark:text-red-300 dark:hover:bg-red-500/10">
            y {data.mas} más
            <ChevronRight size={14} />
          </Link>
        )}
        {sinCargar}
      </div>
    </Bloque>
  );
}

/* ─── Hoy en agenda ─── */

function HoyEnAgenda({ turnos, esVeterinario }: { turnos: HoyTurno[]; esVeterinario: boolean }) {
  return (
    <Bloque titulo="Hoy en agenda" icon={CalendarDays} accion={{ label: 'Agenda', href: '/agenda' }}>
      {turnos.length === 0 ? (
        <p className="px-4 py-4 text-sm text-gray-500">Sin turnos hoy</p>
      ) : (
        <div className="divide-y divide-[var(--surface-card-border)]">
          {turnos.map((t) => {
            // "Malbec · Dr. García": el caballo siempre, quien atiende si está cargado.
            const bajada = [t.horse_name, t.professional].filter(Boolean).join(' · ');
            return (
              <Link key={t.id} href="/agenda"
                className={`flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50 dark:hover:bg-white/5 ${t.completed ? 'opacity-50' : ''}`}>
                <span className="w-12 shrink-0 text-sm font-bold tabular-nums text-gray-900">{horaTurno(t.scheduled_at)}</span>
                <div className="min-w-0 flex-1">
                  <p className={`truncate text-sm font-medium text-gray-900 ${t.completed ? 'line-through' : ''}`}>{t.title}</p>
                  <p className="truncate text-xs text-gray-500">{bajada}</p>
                </div>
                {esVeterinario && t.caballeriza && (
                  <span className="hidden sm:inline-flex shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600 dark:bg-white/10 dark:text-gray-300">
                    {t.caballeriza}
                  </span>
                )}
                {t.completed && <Check size={16} className="shrink-0 text-emerald-600 dark:text-emerald-400" />}
              </Link>
            );
          })}
        </div>
      )}
    </Bloque>
  );
}

/* ─── Bloque del rol ─── */

function Contador({ label, value, icon: Icon, alert = false }: {
  label: string; value: number; icon: typeof ClipboardList; alert?: boolean;
}) {
  const on = alert && value > 0;
  return (
    <div className={`rounded-xl border p-3 ${
      on ? 'border-red-100 bg-red-50 dark:border-red-500/25 dark:bg-red-500/10' : 'border-[var(--surface-card-border)] bg-[var(--surface-page)]'
    }`}>
      <div className="flex items-center justify-between">
        <p className={`text-[10px] font-bold uppercase tracking-wide ${on ? 'text-red-500' : 'text-gray-400'}`}>{label}</p>
        <Icon size={14} className={on ? 'text-red-500' : 'text-gray-300'} />
      </div>
      <p className={`mt-1 text-2xl font-bold leading-none ${on ? 'text-red-700 dark:text-red-400' : 'text-gray-900'}`}>{value}</p>
    </div>
  );
}

function BloqueDelRol({ bloque }: { bloque: NonNullable<HoyBloque> }) {
  if (bloque.tipo === 'supervision') {
    const ultimas = bloque.feed.slice(0, 5);
    return (
      <Bloque titulo="Supervisión" icon={ClipboardList} accion={{ label: 'Ver todo', href: '/supervision' }}>
        <div className="grid grid-cols-3 gap-2 p-3">
          <Contador label="Caballos" value={bloque.horses_total} icon={HorseHead as unknown as typeof ClipboardList} />
          <Contador label="Actividad hoy" value={bloque.activity_today} icon={Activity} />
          <Contador label="Alertas" value={bloque.alerts_count} icon={Bell} alert />
        </div>
        {ultimas.length === 0 ? (
          <p className="border-t border-[var(--surface-card-border)] px-4 py-3 text-sm text-gray-500">Sin actividad todavía</p>
        ) : (
          <div className="divide-y divide-[var(--surface-card-border)] border-t border-[var(--surface-card-border)]">
            {ultimas.map((item, i) => (
              <FeedRow key={`${item.horse_id}-${item.at}-${i}`} item={item} alert={item.is_alert} compact />
            ))}
          </div>
        )}
      </Bloque>
    );
  }

  return (
    <Bloque titulo="Vencimientos próximos" icon={Syringe}>
      {bloque.items.length === 0 ? (
        <p className="px-4 py-4 text-sm text-gray-500">Nada vence en los próximos 15 días</p>
      ) : (
        <div className="divide-y divide-[var(--surface-card-border)]">
          {bloque.items.map((it) => (
            <Link key={`${it.horse_id}-${it.name}`} href={`/caballos/${it.horse_id}?tab=medico`}
              className="flex items-center gap-3 px-4 py-3 transition hover:bg-gray-50 dark:hover:bg-white/5">
              <FotoCaballo url={it.photo_url} name={it.horse_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{it.horse_name} · {it.name}</p>
                <p className="text-xs text-gray-500">vence el {fechaCorta(it.next_due)}</p>
              </div>
              <ChevronRight size={16} className="shrink-0 text-gray-300" />
            </Link>
          ))}
        </div>
      )}
    </Bloque>
  );
}

/* ─── Sección ─── */

export function HoySection({ conTitulo = false }: { conTitulo?: boolean }) {
  const { data, isLoading, isError, refetch } = useHoy();

  if (isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[1, 2].map((i) => <SkeletonStat key={i} />)}
      </div>
    );
  }
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;

  // El encargado abre la app para saber qué pasó en la caballeriza: su bloque va primero.
  const rolPrimero = data.role === 'encargado' && data.bloque;

  return (
    <div className="space-y-4">
      {conTitulo && <h2 className="text-lg font-bold tracking-tight text-gray-900">Hoy</h2>}
      {rolPrimero && data.bloque && <BloqueDelRol bloque={data.bloque} />}
      <div className="grid gap-4 lg:grid-cols-2">
        <Atencion data={data.atencion} />
        <HoyEnAgenda turnos={data.agenda_hoy} esVeterinario={data.role === 'veterinario'} />
      </div>
      {!rolPrimero && data.bloque && <BloqueDelRol bloque={data.bloque} />}
    </div>
  );
}
