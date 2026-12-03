'use client';

import type { ReactNode } from 'react';
import { useRoutineSupervision, type SupervisionRutina, type CategoriaRutina } from '@/hooks/use-routines';
import { ZONA_HORARIA } from '../../../packages/shared/src/sanidad';
import { etiquetaRol } from '../../../packages/shared/src/rutina';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { FotoCaballo, hoyLargo } from '@/components/nativo/caballo';
import { Avatar } from '@/components/ui/avatar';

/**
 * Avance de la rutina del día (`GET /routines/supervision`): anillos por
 * categoría (comida, cuidados, trabajo), y bloques por caballo y por persona a
 * partir de las tildes. Lo usan Supervisión y el Hoy del encargado y del
 * establecimiento: un solo componente.
 */

/** Color del sistema por categoría (igual que en el celular). */
export const COLOR_CATEGORIA: Record<CategoriaRutina, string> = {
  comida: 'var(--sys-orange)',
  cuidados: 'var(--sys-blue)',
  trabajo: 'var(--sys-green)',
};
const TEXTO_CATEGORIA: Record<CategoriaRutina, string> = {
  comida: 'text-sys-orange-text',
  cuidados: 'text-sys-blue-text',
  trabajo: 'text-sys-green-text',
};
const ORDEN: CategoriaRutina[] = ['comida', 'cuidados', 'trabajo'];

const horaAR = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA_HORARIA });

/** Anillos concéntricos: afuera comida, en el medio cuidados, adentro trabajo. */
export function AnillosRutina({ pct, size = 150 }: { pct: Record<CategoriaRutina, number>; size?: number }) {
  const grosor = size * 0.1;
  const gap = size * 0.025;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="-rotate-90 shrink-0">
      {ORDEN.map((cat, i) => {
        const r = size / 2 - grosor / 2 - i * (grosor + gap);
        const c = 2 * Math.PI * r;
        const p = Math.max(0, Math.min(100, pct[cat])) / 100;
        return (
          <g key={cat}>
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={COLOR_CATEGORIA[cat]} strokeOpacity={0.18} strokeWidth={grosor} />
            {p > 0 && (
              <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={COLOR_CATEGORIA[cat]} strokeWidth={grosor}
                strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function pctPorCategoria(porCat: Record<CategoriaRutina, { pct: number }>): Record<CategoriaRutina, number> {
  return { comida: porCat.comida?.pct ?? 0, cuidados: porCat.cuidados?.pct ?? 0, trabajo: porCat.trabajo?.pct ?? 0 };
}

/** Tarjeta de anillos + leyenda "Comida 3/9"; abajo, opcional, una fila de números. */
export function TarjetaAnillos({ data, pie }: { data: SupervisionRutina; pie?: ReactNode }) {
  const porCat = Object.fromEntries(data.categorias.map((c) => [c.key, c])) as Record<CategoriaRutina, SupervisionRutina['categorias'][number]>;
  return (
    <div className="overflow-hidden rounded-[26px] bg-surface">
      <div className="flex items-center gap-5 p-5">
        <AnillosRutina pct={pctPorCategoria(porCat)} size={148} />
        <dl className="space-y-2.5">
          {ORDEN.filter((k) => porCat[k]).map((k) => (
            <div key={k}>
              <dt className="text-[15px] font-semibold text-label">{porCat[k].label}</dt>
              <dd className={`text-[22px] font-bold leading-7 tabular-nums ${TEXTO_CATEGORIA[k]}`}>
                {porCat[k].hechas}/{porCat[k].total}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      {pie && <div className="border-t border-separator">{pie}</div>}
    </div>
  );
}

/** Bloques por caballo y por persona. */
export function BloquesRutina({ data }: { data: SupervisionRutina }) {
  return (
    <div className="grid gap-7 lg:grid-cols-2 lg:items-start">
      <GroupedList header="Por caballo">
        {data.caballos.length === 0 ? (
          <ListRow title={<span className="text-label-2">Sin caballos asignados</span>} chevron={false} />
        ) : data.caballos.map((h) => {
          const faltan = h.avance.total - h.avance.hechas;
          const atrasado = h.avance.pct < 50;
          return (
            <ListRow
              key={h.horse_id}
              href={`/caballos/${h.horse_id}?tab=rutina`}
              leading={<FotoCaballo url={h.photo_url} name={h.horse_name} className="h-11 w-11 rounded-full" />}
              title={<span className="font-semibold">{h.horse_name}</span>}
              subtitle={
                <span className={atrasado ? 'text-sys-orange-text' : undefined}>
                  {h.avance.hechas} de {h.avance.total}{faltan > 0 ? ` · Faltan ${faltan}` : ' · Completa'}
                  {h.ultima ? ` · ${horaAR(h.ultima)}` : ''}
                </span>
              }
              trailing={<AnillosRutina pct={pctPorCategoria(h.por_categoria)} size={34} />}
            />
          );
        })}
      </GroupedList>

      <GroupedList header="Por persona" footer={data.personas.length === 0 ? 'Nadie tildó tareas todavía.' : undefined}>
        {data.personas.length === 0 ? (
          <ListRow title={<span className="text-label-2">Sin tildes hoy</span>} chevron={false} />
        ) : data.personas.map((p) => (
          <ListRow
            key={p.user_id}
            leading={<Avatar name={p.name ?? '?'} size="md" />}
            title={<span className="font-semibold">{p.name ?? 'Sin nombre'}</span>}
            subtitle={[etiquetaRol(p.role), `${p.caballos} ${p.caballos === 1 ? 'caballo' : 'caballos'}`].filter(Boolean).join(' · ')}
            chevron={false}
            trailing={
              <span className="shrink-0 text-right">
                <span className="block text-[17px] font-semibold text-label">{p.tildes} {p.tildes === 1 ? 'tarea' : 'tareas'}</span>
                <span className="block text-[13px] text-label-2">Hoy {horaAR(p.ultima)}</span>
              </span>
            }
          />
        ))}
      </GroupedList>
    </div>
  );
}

/**
 * Bloque completo para la pantalla Supervisión: fecha, anillos (con la fila de
 * números de abajo si se pasa) y los bloques. `compacto` = solo la tarjeta de
 * anillos (para Hoy).
 */
export function AvanceRutina({ pie, compacto, sinDatos = null }: { pie?: ReactNode; compacto?: boolean; sinDatos?: ReactNode }) {
  const { data, isLoading, isError } = useRoutineSupervision();
  if (isLoading) return <div className="h-48 animate-pulse rounded-[26px] bg-surface" aria-busy="true" />;
  if (isError || !data || data.caballos.length === 0) return <>{sinDatos}</>;
  if (compacto) return <TarjetaAnillos data={data} pie={pie} />;
  return (
    <div className="space-y-7">
      <section>
        <h2 className="mb-2 pl-5 text-[15px] font-semibold text-label">{hoyLargo(new Date(`${data.dia}T12:00:00`))}</h2>
        <TarjetaAnillos data={data} pie={pie} />
      </section>
      <BloquesRutina data={data} />
    </div>
  );
}
