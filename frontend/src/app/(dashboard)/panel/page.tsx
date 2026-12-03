'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import { useDashboard, useHoy } from '@/hooks/use-dashboard';
import type { DashboardData } from '@/hooks/use-dashboard';
import { useHorses } from '@/hooks/use-horses';
import { usePlanStatus } from '@/hooks/use-plan';
import { useBoardingRequests, useAcceptBoardingRequest, useRejectBoardingRequest } from '@/hooks/use-boarding-requests';
import { SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Atencion, AgendaDeHoy, BloqueDelRol } from '@/components/hoy-section';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { TarjetaCaballo, TileCategoria, categoriaEvento, fechaCorta, hoyLargo } from '@/components/nativo/caballo';
import { formatMoney } from '@/lib/currency';
import { isFeatureEnabled } from '@/lib/features';
import type { Event } from '@/types';

/* ─── Solicitudes de alojamiento (establecimiento) ─── */

function SolicitudesAlojamiento() {
  const { data: requests } = useBoardingRequests();
  const accept = useAcceptBoardingRequest();
  const reject = useRejectBoardingRequest();
  const pending = requests?.filter((r) => r.status === 'pending') ?? [];
  if (!pending.length) return null;

  return (
    <GroupedList header={`Solicitudes de alojamiento · ${pending.length}`}>
      {pending.map((req) => (
        <li key={req.id} className="flex items-center gap-3 border-b border-separator px-4 py-3 last:border-b-0">
          <div className="min-w-0 flex-1">
            <p className="text-[17px] leading-[22px] text-label">
              {req.requester?.name} solicita alojar a <span className="font-semibold">{req.horse?.name}</span>
            </p>
            {req.message && <p className="mt-0.5 text-[15px] italic text-label-2">“{req.message}”</p>}
            <p className="mt-0.5 text-[13px] text-label-2">{fechaCorta(req.created_at)}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={() => reject.mutate(req.id)}
              disabled={reject.isPending || accept.isPending}
              className="h-[34px] rounded-full bg-fill px-3.5 text-[15px] font-semibold text-sys-red-text disabled:opacity-50"
            >
              Rechazar
            </button>
            <button
              onClick={() => accept.mutate(req.id)}
              disabled={accept.isPending || reject.isPending}
              className="h-[34px] rounded-full bg-tint px-3.5 text-[15px] font-semibold text-white disabled:opacity-50"
            >
              {accept.isPending ? '…' : 'Aceptar'}
            </button>
          </div>
        </li>
      ))}
    </GroupedList>
  );
}

/* ─── Tus caballos (carrusel de tarjetas con foto) ─── */

function TusCaballos({ titulo }: { titulo: string }) {
  const { data: horses } = useHorses();
  if (!horses?.length) return null;
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between px-1">
        <h2 className="title-2">{titulo}</h2>
        <Link href="/caballos" className="text-[17px] text-tint">Ver todos</Link>
      </div>
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3">
        {horses.slice(0, 6).map((h) => (
          <TarjetaCaballo
            key={h.id}
            horse={h}
            href={`/caballos/${h.id}`}
            className="h-[228px] w-[172px] shrink-0 snap-start sm:w-auto"
          />
        ))}
      </div>
    </section>
  );
}

/* ─── Números (caballos / plan, gasto o eventos del mes) ─── */

function Anillo({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.min(1, value / max) : 0;
  const r = 15;
  const c = 2 * Math.PI * r;
  const lleno = pct >= 1;
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="-rotate-90">
      <circle cx="20" cy="20" r={r} fill="none" stroke="var(--fill)" strokeWidth="6" />
      <circle cx="20" cy="20" r={r} fill="none" stroke={lleno ? 'var(--sys-orange)' : 'var(--tint)'} strokeWidth="6"
        strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} />
    </svg>
  );
}

function Numeros({ dashboard }: { dashboard: DashboardData | undefined }) {
  const { user } = useAuth();
  const { data: plan } = usePlanStatus();
  const mes = new Date().toLocaleDateString('es-AR', { month: 'short' }).replace('.', '');
  if (!dashboard || (dashboard.role !== 'propietario' && dashboard.role !== 'establecimiento' && dashboard.role !== 'veterinario')) return null;

  const total = dashboard.role === 'veterinario' ? dashboard.total_horses : dashboard.horses.length;
  const limite = plan?.horse_limit ?? null;
  const conPlan = (user?.role === 'propietario' || user?.role === 'establecimiento') && limite;

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="rounded-[26px] bg-surface p-4">
        <div className="flex items-start justify-between">
          <p className="text-[15px] font-semibold text-label-2">{dashboard.role === 'veterinario' ? 'Pacientes' : dashboard.role === 'establecimiento' ? 'En pensión' : 'Caballos'}</p>
          {conPlan && <Anillo value={total} max={limite} />}
        </div>
        <p className="mt-2 text-label">
          <span className="big-number">{total}</span>
          {conPlan && <span className="text-[20px] font-semibold text-label-2"> de {limite}</span>}
        </p>
        {conPlan && plan && (
          <p className="mt-1.5 text-[13px] leading-[18px] text-label-2">
            Plan {plan.label}{plan.is_limited ? ' completo' : ''}
            {plan.is_limited && <> · <Link href="/perfil?tab=plan" className="font-semibold text-tint">Mejorar</Link></>}
          </p>
        )}
      </div>
      <div className="rounded-[26px] bg-surface p-4">
        {dashboard.role === 'propietario' ? (
          <>
            <p className="text-[15px] font-semibold text-label-2">Gasto · {mes}</p>
            <p className="big-number mt-2 truncate text-label">{formatMoney(dashboard.monthly_spend)}</p>
            <p className="mt-1.5 text-[13px] text-label-2">{dashboard.monthly_spend ? 'Este mes' : 'Sin gastos este mes'}</p>
          </>
        ) : dashboard.role === 'establecimiento' ? (
          <>
            <p className="text-[15px] font-semibold text-label-2">Eventos · {mes}</p>
            <p className="big-number mt-2 text-label">{dashboard.monthly_events_count}</p>
            <p className="mt-1.5 text-[13px] text-label-2">Cargados este mes</p>
          </>
        ) : (
          <>
            <p className="text-[15px] font-semibold text-label-2">Eventos de salud</p>
            <p className="big-number mt-2 text-label">{dashboard.total_salud_events}</p>
            <p className="mt-1.5 text-[13px] text-label-2">
              {dashboard.upcoming_medical.length ? `${dashboard.upcoming_medical.length} vencen pronto` : 'Nada vence pronto'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Actividad ─── */

function Actividad({ events, titulo = 'Actividad' }: { events: Event[]; titulo?: string }) {
  if (!events.length) return null;
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between px-1">
        <h2 className="title-2">{titulo}</h2>
        <Link href="/eventos" className="text-[17px] text-tint">Ver todo</Link>
      </div>
      <ul className="overflow-hidden rounded-[26px] bg-surface">
        {events.slice(0, 6).map((ev) => {
          const cat = categoriaEvento(ev.type);
          const horse = (ev as Event & { horse?: { name: string } }).horse;
          return (
            <ListRow
              key={ev.id}
              href={`/eventos?event=${ev.id}`}
              chevron={false}
              leading={<TileCategoria type={ev.type} size={30} />}
              title={ev.description}
              subtitle={[cat.label, horse?.name].filter(Boolean).join(' · ')}
              trailing={
                <span className="shrink-0 text-right">
                  {ev.type === 'gasto' && ev.amount != null && (
                    <span className="block text-[15px] font-semibold tabular-nums text-label">{formatMoney(Number(ev.amount))}</span>
                  )}
                  <span className="block text-[15px] text-label-2">{fechaCorta(ev.date)}</span>
                </span>
              }
            />
          );
        })}
      </ul>
    </section>
  );
}

/* ─── Página ─── */

export default function PanelPage() {
  const { user } = useAuth();
  const { data: dashboard } = useDashboard();
  const { data: hoy, isLoading, isError, refetch } = useHoy();

  const subtitulo = hoyLargo();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[960px] space-y-4">
        <PageHeader title="Hoy" subtitle={subtitulo} />
        <div className="grid grid-cols-2 gap-3">{[1, 2, 3, 4].map((i) => <SkeletonStat key={i} />)}</div>
      </div>
    );
  }

  if (isError || !hoy) {
    return (
      <div className="mx-auto max-w-[960px] space-y-4">
        <PageHeader title="Hoy" subtitle={subtitulo} />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const esVet = hoy.role === 'veterinario';
  const esEncargado = hoy.role === 'encargado';
  const recientes: Event[] =
    dashboard?.role === 'propietario' || dashboard?.role === 'establecimiento'
      ? dashboard.recent_events
      : dashboard?.role === 'veterinario'
        ? dashboard.recent_health_events
        : [];

  return (
    <div className="mx-auto max-w-[960px]">
      <PageHeader title="Hoy" subtitle={subtitulo} />

      <div className="space-y-7">
        {/* El encargado abre la app para saber qué pasó en la caballeriza: su bloque va primero. */}
        {esEncargado && hoy.bloque && <BloqueDelRol bloque={hoy.bloque} />}

        {user?.role === 'establecimiento' && isFeatureEnabled('solicitudes') && <SolicitudesAlojamiento />}

        <div className="grid gap-7 lg:grid-cols-2 lg:items-start">
          <Atencion data={hoy.atencion} titulo={esVet ? 'Vencido o por vencer' : 'Requiere atención'} />
          <div className="space-y-3">
            <Numeros dashboard={dashboard} />
            <AgendaDeHoy turnos={hoy.agenda_hoy} esVeterinario={esVet} />
          </div>
        </div>

        <TusCaballos titulo={esVet ? 'Tus pacientes' : hoy.role === 'establecimiento' ? 'En la caballeriza' : 'Tus caballos'} />

        {!esEncargado && hoy.bloque && <BloqueDelRol bloque={hoy.bloque} />}

        <Actividad events={recientes} titulo={esVet ? 'Actividad sanitaria' : 'Actividad'} />
      </div>
    </div>
  );
}
