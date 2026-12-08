'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { rutaDeInicio } from '@/lib/navegacion';
import { useAuth } from '@/lib/auth-context';
import { useDashboard, useHoy } from '@/hooks/use-dashboard';
import type { DashboardData } from '@/hooks/use-dashboard';
import { useHorses } from '@/hooks/use-horses';
import { usePlanStatus } from '@/hooks/use-plan';
import { SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { PageHeader } from '@/components/ui/page-header';
import { Atencion, AgendaDeHoy, BloqueDelRol } from '@/components/hoy-section';
import { ReproduccionHoy } from '@/components/reproduccion/hoy';
import { ListRow } from '@/components/nativo/list';
import { TarjetaCaballo, TileCategoria, categoriaEvento, fechaCorta, hoyLargo } from '@/components/nativo/caballo';
import { formatMoney } from '@/lib/currency';
import type { Event } from '@/types';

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
  // El "N de M" y el plan solo con cobros activos (COBROS_ACTIVOS en el backend).
  const conPlan = plan?.cobros_activos === true && (user?.role === 'propietario' || user?.role === 'establecimiento') && limite;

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
            <p className={`big-number mt-2 truncate text-label ${formatMoney(dashboard.monthly_spend).length > 8 ? 'max-sm:text-[22px] max-sm:leading-[38px]' : ''}`}>{formatMoney(dashboard.monthly_spend)}</p>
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
  const router = useRouter();
  // Jinete y peón (modo de campo) no tienen "Hoy": su inicio es Caballos.
  const inicio = rutaDeInicio(user?.role);
  useEffect(() => {
    if (inicio !== '/panel') router.replace(inicio);
  }, [inicio, router]);

  const subtitulo = hoyLargo();

  if (inicio !== '/panel') return null;

  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeader title="Hoy" subtitle={subtitulo} />
        <div className="grid grid-cols-2 gap-3">{[1, 2, 3, 4].map((i) => <SkeletonStat key={i} />)}</div>
      </div>
    );
  }

  if (isError || !hoy) {
    return (
      <div className="space-y-4">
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
    <div>
      <PageHeader title="Hoy" subtitle={subtitulo} />

      <div className="space-y-7">
        {/* El encargado abre la app para saber qué pasó en la caballeriza: su bloque va primero. */}
        {esEncargado && hoy.bloque && <BloqueDelRol bloque={hoy.bloque} />}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-7 lg:grid-cols-2 lg:items-start">
          <Atencion data={hoy.atencion} titulo={esVet ? 'Vencido o por vencer' : 'Requiere atención'} />
          {/* lg:pt-7: arranca a la altura de la lista, no de su encabezado */}
          <div className="space-y-3 lg:pt-7">
            <Numeros dashboard={dashboard} />
            <AgendaDeHoy turnos={hoy.agenda_hoy} esVeterinario={esVet} />
          </div>
        </div>

        {/* Haras: servicios, controles, partos y la temporada. Vet/propietario: solo si hay algo. */}
        <ReproduccionHoy />

        <TusCaballos titulo={esVet ? 'Tus pacientes' : hoy.role === 'establecimiento' ? 'En la caballeriza' : 'Tus caballos'} />

        {!esEncargado && hoy.bloque && <BloqueDelRol bloque={hoy.bloque} />}

        <Actividad events={recientes} titulo={esVet ? 'Actividad sanitaria' : 'Actividad'} />
      </div>
    </div>
  );
}
