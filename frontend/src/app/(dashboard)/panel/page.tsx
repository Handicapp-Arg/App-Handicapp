'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useDashboard } from '@/hooks/use-dashboard';
import type { PropietarioDashboard, EstablecimientoDashboard, VeterinarioDashboard } from '@/hooks/use-dashboard';
import { PlanBanner } from '@/components/plan-banner';
import { useBoardingRequests, useAcceptBoardingRequest, useRejectBoardingRequest } from '@/hooks/use-boarding-requests';
import { PageLoader, SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { Container } from '@/components/ui/container';
import { HoySection } from '@/components/hoy-section';
import { Syringe } from 'lucide-react';
import { HorseHead } from '@/components/icons/equine';
import { formatMoney } from '@/lib/currency';
import { isFeatureEnabled } from '@/lib/features';

const typeBadge: Record<string, string> = {
  salud:          'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400',
  entrenamiento:  'bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400',
  gasto:          'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-400',
  nota:           'bg-gray-100 text-gray-700',
};

const typeLabel: Record<string, string> = {
  salud: 'Salud', entrenamiento: 'Entrenamiento', gasto: 'Gasto', nota: 'Nota',
};

/* ─── Dashboard Propietario ─── */

function PropietarioDashboardView({ data }: { data: PropietarioDashboard }) {
  const now = new Date();
  const monthName = now.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Mis caballos</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{data.horses.length}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Gasto en {monthName}</p>
          <p className="mt-1 text-2xl font-bold text-purple-700 dark:text-purple-400">{formatMoney(data.monthly_spend)}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Eventos recientes</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{data.recent_events.length}</p>
        </div>
      </div>

      {data.horses.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Mis caballos</h2>
            <Link href="/caballos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.horses.slice(0, 5).map((h) => (
              <Link key={h.id} href={`/caballos/${h.id}`}
                className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition"
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                  {h.image_url
                    ? <img src={h.image_url} alt={h.name} className="h-full w-full object-cover" />
                    : <div className="flex h-full items-center justify-center text-gray-300">
                        <HorseHead size={18} />
                      </div>
                  }
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{h.name}</p>
                  {h.establishment && <p className="text-xs text-gray-400 truncate">{h.establishment.name}</p>}
                </div>
                <svg className="h-4 w-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.recent_events.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Actividad reciente</h2>
            <Link href="/eventos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.recent_events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 px-5 py-3">
                <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${typeBadge[ev.type] ?? typeBadge.nota}`}>
                  {typeLabel[ev.type] ?? ev.type}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-gray-700">{ev.description}</p>
                  {ev.horse && <p className="text-xs text-gray-400">{ev.horse.name}</p>}
                </div>
                <span className="text-[10px] text-gray-400 shrink-0">
                  {new Date(ev.date + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Dashboard Establecimiento ─── */

function BoardingRequestsPanel() {
  const { data: requests } = useBoardingRequests();
  const accept = useAcceptBoardingRequest();
  const reject = useRejectBoardingRequest();

  const pending = requests?.filter((r) => r.status === 'pending') ?? [];
  if (!pending.length) return null;

  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 shadow-sm overflow-hidden dark:border-amber-500/25 dark:bg-amber-500/10">
      <div className="flex items-center gap-2 px-5 py-3.5 border-b border-amber-100 dark:border-amber-500/15">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-400">
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
          </svg>
        </span>
        <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
          Solicitudes de alojamiento
          <span className="ml-2 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/25 dark:text-amber-200">{pending.length}</span>
        </h2>
      </div>
      <div className="divide-y divide-amber-100 dark:divide-amber-500/15">
        {pending.map((req) => (
          <div key={req.id} className="flex items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-gray-900">
                {req.requester?.name} solicita alojar a <span className="text-[var(--color-primary)]">{req.horse?.name}</span>
              </p>
              {req.message && <p className="mt-0.5 text-xs text-gray-500 italic">"{req.message}"</p>}
              <p className="mt-0.5 text-xs text-gray-400">
                {new Date(req.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                onClick={() => reject.mutate(req.id)}
                disabled={reject.isPending || accept.isPending}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition cursor-pointer disabled:opacity-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                Rechazar
              </button>
              <button
                onClick={() => accept.mutate(req.id)}
                disabled={accept.isPending || reject.isPending}
                className="rounded-lg bg-clay-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-clay-700 transition cursor-pointer disabled:opacity-50"
              >
                {accept.isPending ? '...' : 'Aceptar'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EstablecimientoDashboardView({ data }: { data: EstablecimientoDashboard }) {
  const now = new Date();
  const monthName = now.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      {isFeatureEnabled('solicitudes') && <BoardingRequestsPanel />}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Caballos en pensión</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{data.horses.length}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Eventos en {monthName}</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{data.monthly_events_count}</p>
        </div>
      </div>

      {data.horses.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Caballos en pensión</h2>
            <Link href="/caballos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.horses.slice(0, 8).map((h) => (
              <Link key={h.id} href={`/caballos/${h.id}`}
                className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition"
              >
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                  {h.image_url
                    ? <img src={h.image_url} alt={h.name} className="h-full w-full object-cover" />
                    : <div className="flex h-full items-center justify-center text-gray-300">
                        <HorseHead size={18} />
                      </div>
                  }
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-900">{h.name}</p>
                  {h.owner && <p className="text-xs text-gray-400 truncate">Prop. {h.owner.name}</p>}
                </div>
                <svg className="h-4 w-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </Link>
            ))}
          </div>
        </div>
      )}

      {data.recent_events.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Actividad reciente</h2>
            <Link href="/eventos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.recent_events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 px-5 py-3">
                <span className={`mt-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold shrink-0 ${typeBadge[ev.type] ?? typeBadge.nota}`}>
                  {typeLabel[ev.type] ?? ev.type}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-gray-700">{ev.description}</p>
                  {ev.horse && <p className="text-xs text-gray-400">{ev.horse.name}</p>}
                </div>
                <span className="text-[10px] text-gray-400 shrink-0">
                  {new Date(ev.date + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Dashboard Veterinario ─── */

function VeterinarioDashboardView({ data }: { data: VeterinarioDashboard }) {
  if (data.horses.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-gray-200 py-16 text-center">
        <Syringe size={32} className="mx-auto mb-3 text-gray-300 dark:text-gray-600" />
        <p className="text-sm font-semibold text-gray-600">Sin caballos asignados</p>
        <p className="mt-1 text-xs text-gray-400">Un propietario o establecimiento debe asignarte como veterinario desde el detalle del caballo.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Mis pacientes</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{data.total_horses}</p>
        </div>
        <div className="rounded-2xl border border-red-50 bg-[var(--surface-card)] p-4 shadow-sm">
          <p className="text-[10px] font-semibold text-red-400 uppercase tracking-wide">Eventos salud</p>
          <p className="mt-1 text-3xl font-bold text-red-700 dark:text-red-400">{data.total_salud_events}</p>
        </div>
        <div className={`rounded-2xl border p-4 shadow-sm ${data.upcoming_medical.length > 0 ? 'border-amber-100 bg-amber-50 dark:border-amber-500/20 dark:bg-amber-500/10' : 'border-gray-100 bg-[var(--surface-card)]'}`}>
          <p className={`text-[10px] font-semibold uppercase tracking-wide ${data.upcoming_medical.length > 0 ? 'text-amber-500' : 'text-gray-400'}`}>Vencen pronto</p>
          <p className={`mt-1 text-3xl font-bold ${data.upcoming_medical.length > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-gray-900'}`}>{data.upcoming_medical.length}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">Mis pacientes</h2>
          <Link href="/caballos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
        </div>
        <div className="divide-y divide-gray-50">
          {data.horses.map((h) => (
            <Link key={h.id} href={`/caballos/${h.id}`}
              className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition"
            >
              <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl bg-gray-100">
                {h.image_url
                  ? <img src={h.image_url} alt={h.name} className="h-full w-full object-cover" />
                  : <div className="flex h-full items-center justify-center text-xs font-bold text-gray-400">{h.name[0]}</div>
                }
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">{h.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  {h.breed && <span className="text-[10px] text-gray-400">{h.breed.name}</span>}
                  {h.owner && <span className="text-[10px] text-gray-400">· {h.owner.name}</span>}
                </div>
              </div>
              <svg className="h-4 w-4 text-gray-300 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
              </svg>
            </Link>
          ))}
        </div>
      </div>

      {data.recent_health_events.length > 0 && (
        <div className="rounded-2xl border border-gray-100 bg-[var(--surface-card)] shadow-sm overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-900">Últimos registros de salud</h2>
            <Link href="/eventos" className="text-xs font-medium text-[var(--color-primary)] hover:underline">Ver todos</Link>
          </div>
          <div className="divide-y divide-gray-50">
            {data.recent_health_events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-3 px-5 py-3">
                <span className="mt-0.5 shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-400">Salud</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-700 line-clamp-1">{ev.description}</p>
                  {(ev as any).horse && <p className="text-xs text-gray-400">{(ev as any).horse.name}</p>}
                </div>
                <span className="text-[10px] text-gray-400 shrink-0">
                  {new Date(ev.date + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Page ─── */

export default function PanelPage() {
  const { user } = useAuth();
  const { data: dashboard, isLoading, isError, refetch } = useDashboard();

  const isAdmin = user?.role === 'admin';
  // La familia de gestión entra a Hoy (docs/adr/0001). El admin entra como un
  // propietario más; su panel de superadmin vive aparte, en /superadmin/panel.
  const title = 'Hoy';

  if (isLoading) {
    return (
      <div className="space-y-4">
        <h1 className="text-[1.375rem] font-extrabold tracking-tight text-gray-900">{title}</h1>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(120px,1fr))]">
          {[1,2,3,4,5,6].map(i => <SkeletonStat key={i} />)}
        </div>
        <PageLoader />
      </div>
    );
  }

  if (isError && !isAdmin) {
    return (
      <div className="space-y-4">
        <h1 className="text-[1.375rem] font-extrabold tracking-tight text-gray-900">{title}</h1>
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-[1.375rem] font-extrabold tracking-tight text-gray-900">{title}</h1>

      <PlanBanner />

      {/* Hoy: los mismos tres bloques que el móvil, arriba de lo que ya mostraba el panel. */}
      <Container width="content"><HoySection /></Container>

      {dashboard?.role === 'propietario' && (
        <Container width="content"><PropietarioDashboardView data={dashboard} /></Container>
      )}

      {dashboard?.role === 'establecimiento' && (
        <Container width="content"><EstablecimientoDashboardView data={dashboard} /></Container>
      )}

      {dashboard?.role === 'veterinario' && (
        <Container width="content"><VeterinarioDashboardView data={dashboard} /></Container>
      )}
    </div>
  );
}
