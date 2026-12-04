'use client';

import Link from 'next/link';
import type { AxiosError } from 'axios';
import { BarChart3, CalendarClock } from 'lucide-react';
import { PageHeader, EmptyState } from '@/components/ui';
import { ErrorState } from '@/components/ui/error-state';
import { useReportSummary, type ReportSummary } from '@/hooks/use-reports';
import { useCobrosActivos } from '@/hooks/use-plan';
import { formatMoney } from '@/lib/currency';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { TileCategoria, fechaCorta } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';

/** Categorías de gasto con su color del sistema. */
const CATEGORY_META: Record<string, { label: string; color: string }> = {
  alimentacion: { label: 'Alimentación', color: 'var(--sys-blue)' },
  herradero: { label: 'Herradero', color: 'var(--sys-orange)' },
  veterinario: { label: 'Veterinario', color: 'var(--sys-pink)' },
  entrenamiento: { label: 'Entrenamiento', color: 'var(--sys-green)' },
  mantenimiento: { label: 'Mantenimiento', color: 'var(--sys-indigo)' },
  transporte: { label: 'Transporte', color: 'var(--sys-purple)' },
  otros: { label: 'Otros', color: 'var(--sys-gray)' },
};
const catMeta = (c: string) => CATEGORY_META[c] ?? { label: c, color: 'var(--sys-gray)' };

const APPOINTMENT_LABELS: Record<string, string> = {
  veterinario: 'Veterinario',
  herrador: 'Herrador',
  competencia: 'Competencia',
  desparasitacion: 'Desparasitación',
  vacuna: 'Vacuna',
  entrenamiento: 'Entrenamiento',
  otro: 'Otro',
};

const fmtMoney = (n: number) => formatMoney(n);

/** "ago" */
const mesCorto = (ym: string) => {
  const [y, m] = ym.split('-');
  return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('es-AR', { month: 'short' }).replace('.', '').replace('sept', 'sep');
};

/** "vie 4 dic" y "11:00" */
const diaTurno = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')} ${fechaCorta(iso)}`;
};
const horaTurno = (iso: string) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });

/** "$300 mil" para el eje. */
const fmtEje = (n: number) => (n >= 1_000_000 ? `$${+(n / 1_000_000).toFixed(1)} M` : n >= 1000 ? `$${Math.round(n / 1000)} mil` : `$${n}`);

/** Tope "redondo" del eje: 1, 2, 2,5, 5 o 10 por potencia de 10. */
function topeEje(max: number) {
  if (max <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  const n = max / p;
  const paso = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return paso * p;
}

/* ─── piezas ─── */

function Etiqueta({ color, icon, children, extra }: { color: string; icon: React.ReactNode; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="flex items-center gap-1.5 text-[15px] font-semibold" style={{ color }}>
        <span aria-hidden="true">{icon}</span>
        {children}
      </p>
      {extra}
    </div>
  );
}

const IconPeso = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3v18M16.5 7.5c-.8-1.3-2.4-2-4.5-2-2.6 0-4.3 1.3-4.3 3.2 0 4.6 9.1 2.4 9.1 7.1 0 2-1.9 3.4-4.8 3.4-2.3 0-4-.8-4.8-2.3" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg>
);
const IconCruz = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 4v16M4 12h16" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>
);

/** Estado 403: el plan no incluye la feature de reportes. */
function NoPlanState() {
  // Con cobros apagados el backend habilita todo: este estado no debería verse,
  // y si se ve, no se manda a ningún plan.
  const cobrosActivos = useCobrosActivos();
  return (
    <div className="mx-auto max-w-lg rounded-[26px] bg-surface">
      <EmptyState
        icon={BarChart3}
        title={cobrosActivos ? 'Tu plan no incluye reportes' : 'Reportes no disponibles'}
        message={cobrosActivos ? 'Con otro plan ves el resumen de salud, gastos y vencimientos.' : 'Tu cuenta no tiene acceso a los reportes.'}
        className={cobrosActivos ? 'pb-4' : undefined}
      />
      {cobrosActivos && <div className="flex justify-center pb-10">
        <Link href="/perfil?tab=plan" className="inline-flex h-[34px] items-center rounded-full bg-tint px-3.5 text-[15px] font-semibold text-white">
          Ver Mi plan
        </Link>
      </div>}
    </div>
  );
}

/* ─── Gastos ─── */

function GastosCard({ expenses, horses }: { expenses: ReportSummary['expenses']; horses: number }) {
  const chrono = [...expenses.monthly].reverse();
  const tope = topeEje(Math.max(0, ...chrono.map((m) => m.total)));
  const lineas = [tope, tope / 2, 0];

  return (
    <section className="rounded-[26px] bg-surface p-4">
      <Etiqueta color="var(--sys-blue)" icon={IconPeso}>Gastos</Etiqueta>
      <p className="big-number mt-1 text-label">{fmtMoney(expenses.year_total)}</p>
      <p className="mt-0.5 text-[15px] leading-5 text-label-2">
        Últimos 12 meses{horses ? ` · ${horses} caballo${horses === 1 ? '' : 's'}` : ''} · {fmtMoney(expenses.month_total)} este mes
      </p>

      {chrono.length > 0 ? (
        <div className="mt-4">
          <div className="relative h-[140px]">
            {/* Grilla y eje */}
            {lineas.map((v) => (
              <div key={v} className="absolute inset-x-0 flex items-center gap-2" style={{ bottom: `${(v / tope) * 100}%`, transform: 'translateY(50%)' }}>
                <span className={cn('h-0 flex-1 border-t border-separator', v > 0 && 'border-dashed')} />
                <span className="w-[58px] shrink-0 text-right text-[11px] tabular-nums text-label-3">{fmtEje(v)}</span>
              </div>
            ))}
            {/* Barras */}
            <div className="absolute inset-y-0 left-0 right-[66px] flex items-end gap-1.5">
              {chrono.map((m, i) => {
                const actual = i === chrono.length - 1;
                return (
                  <div key={m.month} className="group relative flex h-full flex-1 items-end justify-center">
                    <div
                      className={cn('w-full max-w-[36px] rounded-t-[6px] transition-opacity', m.total > 0 ? 'bg-[var(--sys-blue)]' : 'bg-fill-2', !actual && m.total > 0 && 'opacity-80 group-hover:opacity-100')}
                      style={{ height: m.total > 0 ? `max(3px, ${(m.total / tope) * 100}%)` : 3 }}
                      title={`${mesCorto(m.month)}: ${fmtMoney(m.total)}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
          <div className="mr-[66px] mt-1.5 flex gap-1.5">
            {chrono.map((m, i) => (
              <span key={m.month} className={cn('flex-1 text-center text-[11px]', i === chrono.length - 1 ? 'font-semibold text-label' : 'text-label-3')}>
                {mesCorto(m.month)}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[15px] text-label-3">Sin gastos en el período.</p>
      )}
    </section>
  );
}

/* ─── Sanidad ─── */

function SanidadCard({ health }: { health: ReportSummary['health'] }) {
  // Cada caballo cuenta en una sola columna (la peor). `sin_datos` son los que
  // no tienen nada vencido pero les faltan vacunas por cargar: no es alarma.
  const sinDatos = health.sin_datos ?? 0;
  const verde = Math.max(0, health.total - health.rojo - health.amarillo - sinDatos);
  const attention = health.rojo + health.amarillo;
  const total = Math.max(1, health.rojo + health.amarillo + sinDatos + verde);

  const celdas = [
    { key: 'verde', value: verde, label: 'Al día', color: 'var(--sys-green)', num: 'text-sys-green-text' },
    { key: 'amarillo', value: health.amarillo, label: 'Por vencer', color: 'var(--sys-orange)', num: health.amarillo ? 'text-sys-orange-text' : 'text-label' },
    { key: 'rojo', value: health.rojo, label: 'Vencidos', color: 'var(--sys-red)', num: health.rojo ? 'text-sys-red-text' : 'text-label' },
    { key: 'sin_datos', value: sinDatos, label: 'Sin cargar', color: 'var(--sys-gray)', num: 'text-label' },
  ];

  return (
    <section className="rounded-[26px] bg-surface p-4">
      <Etiqueta
        color="var(--sys-pink)"
        icon={IconCruz}
        extra={<Link href="/caballos" className="text-[15px] text-label-2 hover:text-label">Caballos</Link>}
      >
        Sanidad
      </Etiqueta>

      <div className="mt-2 grid grid-cols-4 gap-2">
        {celdas.map((c) => (
          <div key={c.key} className="min-w-0">
            <p className={cn('big-number', c.num)}>{c.value}</p>
            <p className="truncate text-[13px] text-label-2">{c.label}</p>
          </div>
        ))}
      </div>

      {/* Barra semáforo agregada */}
      <div className="mt-3 flex h-2 gap-[3px] overflow-hidden rounded-full bg-fill">
        {celdas.filter((c) => c.value > 0).map((c) => (
          <div key={c.key} className="h-full rounded-full" style={{ width: `${(c.value / total) * 100}%`, backgroundColor: c.color }} />
        ))}
      </div>

      <p className="mt-3 text-[13px] leading-[18px] text-label-2">
        {attention > 0
          ? `${attention} caballo${attention === 1 ? '' : 's'} con vacunas o controles oficiales vencidos o por vencer.`
          : 'Todos al día con las enfermedades oficiales.'}
      </p>
    </section>
  );
}

/* ─── Por categoría ─── */

function CategoriasCard({ cats }: { cats: ReportSummary['expenses']['by_category'] }) {
  const suma = cats.reduce((s, c) => s + c.total, 0) || 1;
  return (
    <GroupedList header="Por categoría">
      <li className="px-4 pb-1 pt-4">
        <div className="flex h-2 gap-[3px]">
          {cats.map((c) => (
            <div key={c.category} className="h-full rounded-full" style={{ width: `${(c.total / suma) * 100}%`, backgroundColor: catMeta(c.category).color }} />
          ))}
        </div>
      </li>
      {cats.map((c) => (
        <ListRow
          key={c.category}
          leading={<span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: catMeta(c.category).color }} />}
          title={catMeta(c.category).label}
          trailing={
            <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
              <span className="text-[15px] text-label-2">{Math.round((c.total / suma) * 100)} %</span>
              <span className="text-[17px] font-semibold text-label">{fmtMoney(c.total)}</span>
            </span>
          }
        />
      ))}
    </GroupedList>
  );
}

/* ─── Lo que se viene ─── */

function LoQueSeViene({ upcoming }: { upcoming: ReportSummary['upcoming'] }) {
  const hasItems = upcoming.appointments.length > 0 || upcoming.medical.length > 0;
  return (
    <GroupedList header="Lo que se viene" headerAction={<Link href="/agenda" className="text-[15px] text-tint">Agenda</Link>}>
      {!hasItems && (
        <ListRow
          leading={<span className="flex h-9 w-9 items-center justify-center text-label-3"><CalendarClock size={22} aria-hidden /></span>}
          title="Nada en los próximos días"
        />
      )}
      {upcoming.appointments.map((a) => (
        <ListRow
          key={a.id}
          href="/agenda"
          chevron={false}
          leading={<TileCategoria type="turno" />}
          title={a.title}
          subtitle={`${a.horse_name} · ${APPOINTMENT_LABELS[a.type] ?? a.type}`}
          trailing={
            <span className="shrink-0 text-right text-[15px] leading-5 text-label-2">
              <span className="block">{diaTurno(a.scheduled_at)}</span>
              <span className="block tabular-nums">{horaTurno(a.scheduled_at)}</span>
            </span>
          }
        />
      ))}
      {upcoming.medical.map((m) => (
        <ListRow
          key={m.id}
          href={`/caballos/${m.horse_id}?tab=medico`}
          chevron={false}
          leading={<TileCategoria type="salud" />}
          title={m.name}
          subtitle={m.horse_name}
          value={fechaCorta(m.next_due)}
        />
      ))}
    </GroupedList>
  );
}

/* ─── Página ─── */

export default function ReportesPage() {
  const { data, isLoading, error } = useReportSummary();
  const status = (error as AxiosError | null)?.response?.status;

  return (
    <div className="mx-auto max-w-[1100px]">
      <PageHeader title="Reportes" subtitle="Tus caballos, salud, gastos y agenda" />

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-3 rounded-[26px] bg-surface p-4">
              <div className="skeleton-shimmer h-4 w-24 rounded-md" />
              <div className="skeleton-shimmer h-9 w-40 rounded-md" />
              <div className="skeleton-shimmer h-32 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : status === 403 ? (
        <NoPlanState />
      ) : error ? (
        <ErrorState />
      ) : data?.expenses ? (
        <div className="grid items-start gap-x-5 gap-y-7 lg:grid-cols-2">
          <div className="space-y-4">
            <GastosCard expenses={data.expenses} horses={data.horses.total} />
            <SanidadCard health={data.health} />
          </div>
          <div className="space-y-7">
            {data.expenses.by_category.length > 0 && <CategoriasCard cats={data.expenses.by_category} />}
            <LoQueSeViene upcoming={data.upcoming} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
