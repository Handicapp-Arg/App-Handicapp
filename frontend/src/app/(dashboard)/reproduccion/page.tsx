'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Dna, Pencil, Plus } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { ListSkeleton } from '@/components/ui/page-skeletons';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/nativo/controls';
import { FotoCaballo } from '@/components/nativo/caballo';
import { Chevron } from '@/components/nativo/icons';
import { useAccesoReproduccion, usePlantel, useResumenReproduccion } from '@/hooks/use-reproduccion';
import { EstadoYeguaTag, Punto, datoPerfil, precioServicio, rango } from '@/components/reproduccion/piezas';
import { NuevoControlSheet, NuevoServicioSheet, PartoSheet, PerfilSheet, TemporadaSheet } from '@/components/reproduccion/modales';
import { TONO_ESTADO_YEGUA, type PerfilReproductivo, type TipoPerfil } from '../../../../../packages/shared/src/reproduccion';

/**
 * Reproducción (docs/HARAS.md): el plantel del haras agrupado en Padrillos,
 * Yeguas y Receptoras con el estado de cada una, la temporada y sus números.
 * La ven quien gestiona un haras y el veterinario con yeguas asignadas (el
 * propietario y la caballeriza que no es haras reciben 403 en todo
 * `/reproduccion/*`: acá no se les pide nada). Cargan los dos.
 */

type Hoja = null | 'servicio' | 'control' | 'parto' | 'temporada' | { agregar: TipoPerfil } | { editar: PerfilReproductivo };

function FilaPlantel({ p, onEditar }: { p: PerfilReproductivo; onEditar?: () => void }) {
  const precio = p.kind === 'padrillo' ? precioServicio(p) : null;
  return (
    <li className="group/row flex items-center">
      <Link href={`/caballos/${p.horse.id}?tab=reproduccion`}
        className="flex min-h-[60px] min-w-0 flex-1 items-center gap-3 pl-4 transition-colors hover:bg-[rgba(118,118,128,0.06)] active:bg-fill">
        <span className="flex shrink-0 py-2.5"><FotoCaballo url={p.horse.image_url} name={p.horse.name} className="h-11 w-11 rounded-full" /></span>
        <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[17px] font-semibold leading-[22px] text-label">{p.horse.name}</span>
            <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[15px] leading-5 text-label-2">
              {/* Celular: el estado como punto delante del dato (en compu va el texto a la derecha). */}
              {p.estado && p.kind !== 'padrillo' && <Punto tono={TONO_ESTADO_YEGUA[p.estado]} className="sm:hidden" />}
              <span className="truncate">{datoPerfil(p)}</span>
            </span>
          </span>
          {p.estado && p.kind !== 'padrillo' && <EstadoYeguaTag estado={p.estado} className="hidden sm:inline-flex" />}
          {precio && <span className="hidden shrink-0 text-[15px] tabular-nums text-label-2 sm:block">{precio}</span>}
          <Chevron className="shrink-0 text-chevron" />
        </span>
      </Link>
      {onEditar && (
        <span className="flex self-stretch items-center border-b border-separator pr-3 group-last/row:border-b-0">
          <button type="button" onClick={onEditar} aria-label={`Editar ${p.horse.name} en el plantel`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-label-3 transition hover:bg-fill hover:text-label">
            <Pencil className="h-4 w-4" aria-hidden />
          </button>
        </span>
      )}
    </li>
  );
}

function Grupo({ titulo, perfiles, onEditar, onAgregar, className }: {
  titulo: string;
  perfiles: PerfilReproductivo[];
  onEditar?: (p: PerfilReproductivo) => void;
  /** Solo quien gestiona: también muestra el grupo vacío, para sumar el primero. */
  onAgregar?: () => void;
  className?: string;
}) {
  if (!perfiles.length && !onAgregar) return null;
  return (
    <section className={className}>
      <div className="mb-2 flex items-baseline justify-between gap-3 px-5">
        <h2 className="text-[15px] font-semibold leading-5 text-label">{titulo} <span className="font-normal text-label-2">{perfiles.length}</span></h2>
        {onAgregar && <button type="button" onClick={onAgregar} className="text-[15px] text-tint">Agregar</button>}
      </div>
      <ul className="overflow-hidden rounded-[26px] bg-surface">
        {perfiles.length === 0
          ? <li className="flex min-h-[52px] items-center px-4 text-[17px] text-label-2">Sin {titulo.toLowerCase()}</li>
          : perfiles.map((p) => <FilaPlantel key={p.id} p={p} onEditar={onEditar ? () => onEditar(p) : undefined} />)}
      </ul>
    </section>
  );
}

function Numero({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <p className="truncate text-[13px] font-semibold text-label-2">{label}</p>
      <p className="big-number mt-0.5 text-label">{value}</p>
    </div>
  );
}

export default function ReproduccionPage() {
  const { data: acceso, isLoading: cargandoAcceso } = useAccesoReproduccion();
  const orgs = acceso?.organizaciones ?? [];
  const [orgElegida, setOrgElegida] = useState<string | null>(null);
  const orgId = orgElegida ?? orgs[0]?.id ?? null;
  const ve = !!acceso?.ve;
  const { data: plantel, isLoading, isError, refetch } = usePlantel(orgId, ve);
  const gestiona = !!plantel?.nivel.gestiona && !!orgId;
  const carga = !!plantel?.nivel.carga;
  const { data: resumen } = useResumenReproduccion(orgId, ve && gestiona);
  const [hoja, setHoja] = useState<Hoja>(null);

  // Alta rápida por enlace: /reproduccion?nuevo=servicio|control|parto (una vez, cuando ya se sabe que carga).
  const [nuevoLeido, setNuevoLeido] = useState(false);
  if (carga && !nuevoLeido) {
    setNuevoLeido(true);
    const nuevo = new URLSearchParams(window.location.search).get('nuevo');
    if (nuevo === 'servicio' || nuevo === 'control' || nuevo === 'parto') setHoja(nuevo);
  }

  if (cargandoAcceso || (ve && isLoading)) return <ListSkeleton rows={6} />;

  if (!ve) {
    return (
      <div>
        <PageHeader title="Reproducción" />
        <EmptyState icon={Dna} title="Reproducción no disponible" message="Los servicios, controles y partos los llevan el haras y el veterinario." />
      </div>
    );
  }

  if (isError || !plantel) {
    return (
      <div>
        <PageHeader title="Reproducción" />
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const t = plantel.temporada;
  const total = plantel.padrillos.length + plantel.yeguas.length + plantel.receptoras.length;
  const editar = gestiona ? (p: PerfilReproductivo) => setHoja({ editar: p }) : undefined;
  const agregar = (kind: TipoPerfil) => (gestiona ? () => setHoja({ agregar: kind }) : undefined);
  const r = resumen?.resumen;

  return (
    <div>
      <PageHeader
        title="Reproducción"
        subtitle={`${t.nombre} · ${rango(t.desde, t.hasta)}`}
        action={carga && total > 0 ? (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <Button size="sm" onClick={() => setHoja('servicio')} iconLeft={<Plus className="h-4 w-4" />}>Nuevo servicio</Button>
            <Button size="sm" variant="outline" onClick={() => setHoja('control')}>Nuevo control</Button>
            <Button size="sm" variant="outline" onClick={() => setHoja('parto')}>Registrar parto</Button>
          </div>
        ) : undefined}
      />

      <div className="space-y-7">
        {orgs.length > 1 && (
          <Segmented<string> ariaLabel="Haras" value={orgId ?? ''} onChange={setOrgElegida} scroll
            options={orgs.map((o) => ({ value: o.id, label: o.name }))} />
        )}

        {gestiona && (
          <section>
            <div className="mb-2 flex items-baseline justify-between px-5">
              <h2 className="text-[15px] font-semibold leading-5 text-label">Temporada</h2>
              <button type="button" onClick={() => setHoja('temporada')} className="text-[15px] text-tint">Fechas</button>
            </div>
            <div className="grid grid-cols-2 overflow-hidden rounded-[26px] bg-surface sm:grid-cols-4 sm:divide-x sm:divide-separator">
              <Numero label="Servicios" value={r ? String(r.servicios) : '—'} />
              <Numero label="Preñeces" value={r ? String(r.preñeces) : '—'} />
              <Numero label="Tasa de preñez" value={r?.tasa_preñez != null ? `${Math.round(r.tasa_preñez)} %` : '—'} />
              <Numero label="Nacimientos" value={r ? String(r.nacimientos) : '—'} />
            </div>
          </section>
        )}

        {total === 0 ? (
          <div className="rounded-[26px] bg-surface">
            <EmptyState
              icon={Dna}
              title="Plantel vacío"
              message={gestiona ? 'Sumá padrillos, yeguas y receptoras de tu caballeriza.' : 'Todavía no hay caballos en servicio.'}
              action={gestiona ? { label: 'Agregar al plantel', onClick: () => setHoja({ agregar: 'yegua' }) } : undefined}
            />
          </div>
        ) : (
          // Celular: Padrillos, Yeguas, Receptoras. Compu: Yeguas (la lista larga) en su propia columna.
          <div className="flex flex-col gap-7 lg:grid lg:grid-cols-2 lg:items-start">
            <div className="contents lg:flex lg:flex-col lg:gap-7">
              <Grupo titulo="Padrillos" perfiles={plantel.padrillos} onEditar={editar} onAgregar={agregar('padrillo')} className="order-1 min-w-0 lg:order-none" />
              <Grupo titulo="Receptoras" perfiles={plantel.receptoras} onEditar={editar} onAgregar={agregar('receptora')} className="order-3 min-w-0 lg:order-none" />
            </div>
            <Grupo titulo="Yeguas" perfiles={plantel.yeguas} onEditar={editar} onAgregar={agregar('yegua')} className="order-2 min-w-0 lg:order-none" />
          </div>
        )}
      </div>

      {hoja === 'servicio' && <NuevoServicioSheet onClose={() => setHoja(null)} orgId={orgId} />}
      {hoja === 'control' && <NuevoControlSheet onClose={() => setHoja(null)} />}
      {hoja === 'parto' && <PartoSheet onClose={() => setHoja(null)} />}
      {hoja === 'temporada' && orgId && <TemporadaSheet onClose={() => setHoja(null)} orgId={orgId} />}
      {hoja && typeof hoja === 'object' && 'agregar' in hoja && orgId && <PerfilSheet onClose={() => setHoja(null)} orgId={orgId} tipo={hoja.agregar} />}
      {hoja && typeof hoja === 'object' && 'editar' in hoja && orgId && <PerfilSheet onClose={() => setHoja(null)} orgId={orgId} perfil={hoja.editar} />}
    </div>
  );
}
