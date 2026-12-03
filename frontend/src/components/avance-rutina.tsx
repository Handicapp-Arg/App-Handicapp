'use client';

import { useRoutineSupervision, type SupervisionRutina } from '@/hooks/use-routines';

/**
 * Avance de la rutina del día (decisión 2 del cierre): por categoría, por
 * caballo y por persona, a partir de las tildes. Solo datos: el estilo es el
 * mínimo de las tarjetas existentes, el rediseño lo viste después.
 */
export function AvanceRutina() {
  const { data, isLoading, isError } = useRoutineSupervision();
  if (isLoading || isError || !data || data.caballos.length === 0) return null;
  return <AvanceRutinaView data={data} />;
}

function Barra({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full bg-gray-900 dark:bg-gray-100" style={{ width: `${pct}%` }} />
    </div>
  );
}

const hora = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

export function AvanceRutinaView({ data }: { data: SupervisionRutina }) {
  return (
    <section className="rounded-2xl border border-[var(--surface-card-border)] bg-[var(--surface-card)] p-4 shadow-sm">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-gray-900">Rutina de hoy</h2>
        <span className="text-xs text-gray-500">
          {data.total.hechas} de {data.total.total} tareas · {data.total.pct}%
        </span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-3">
        {data.categorias.map((c) => (
          <div key={c.key}>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-medium text-gray-700">{c.label}</span>
              <span className="text-gray-500">{c.pct}%</span>
            </div>
            <Barra pct={c.pct} />
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Por caballo</h3>
          <ul className="space-y-2">
            {data.caballos.map((h) => (
              <li key={h.horse_id} className="text-sm">
                <div className="mb-1 flex justify-between gap-2">
                  <span className="truncate text-gray-700">{h.horse_name}</span>
                  <span className="shrink-0 text-xs text-gray-500">
                    {h.avance.hechas}/{h.avance.total}
                    {h.ultima ? ` · ${hora(h.ultima)}` : ''}
                  </span>
                </div>
                <Barra pct={h.avance.pct} />
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Por persona</h3>
          {data.personas.length === 0 ? (
            <p className="text-sm text-gray-500">Nadie tildó tareas todavía.</p>
          ) : (
            <ul className="space-y-1.5">
              {data.personas.map((p) => (
                <li key={p.user_id} className="flex justify-between gap-2 text-sm">
                  <span className="truncate text-gray-700">{p.name ?? 'Sin nombre'}</span>
                  <span className="shrink-0 text-xs text-gray-500">
                    {p.tildes} {p.tildes === 1 ? 'tarea' : 'tareas'} · {p.caballos} {p.caballos === 1 ? 'caballo' : 'caballos'} · {hora(p.ultima)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
