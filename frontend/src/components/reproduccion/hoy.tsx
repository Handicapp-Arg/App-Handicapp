'use client';

import Link from 'next/link';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { FotoCaballo, fechaCorta } from '@/components/nativo/caballo';
import { useAccesoReproduccion, useResumenReproduccion } from '@/hooks/use-reproduccion';
import { TIPO_SERVICIO_CORTO, type CaballoMini, type ResumenReproduccion } from '../../../../packages/shared/src/reproduccion';
import { cuandoTexto, nombrePadrillo } from './piezas';

/**
 * Reproducción en el Hoy (docs/HARAS.md, Pantallas).
 * - Quien gestiona un haras: servicios de hoy, controles (vencidos, de hoy y
 *   de la semana), próximas a parir, últimos nacimientos y la temporada en números.
 * - Veterinario con yeguas en servicio: solo las listas, y solo si hay algo.
 * Sin acceso (`ve` de /reproduccion/acceso: propietario, caballeriza que no es haras) no se pide nada.
 */

const hrefYegua = (h: CaballoMini) => `/caballos/${h.id}?tab=reproduccion`;
const Foto = ({ h }: { h: CaballoMini }) => <FotoCaballo url={h.image_url} name={h.name} className="h-9 w-9 rounded-full" iconSize={16} />;

function Numero({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <p className="truncate text-[13px] font-semibold text-label-2">{label}</p>
      <p className="big-number mt-0.5 text-label">{value}</p>
    </div>
  );
}

const CUANDO: Record<'vencido' | 'hoy' | 'proximo', string> = { vencido: 'Vencido', hoy: 'Hoy', proximo: 'Esta semana' };

function listasDe(r: ResumenReproduccion) {
  const listas = [];
  if (r.servicios_hoy.length) {
    listas.push(
      <GroupedList key="srv" header="Servicios de hoy">
        {r.servicios_hoy.map((c) => (
          <ListRow key={c.id} href={hrefYegua(c.mare)} leading={<Foto h={c.mare} />} title={c.mare.name}
            subtitle={`${nombrePadrillo(c)} · ${TIPO_SERVICIO_CORTO[c.type]}`} />
        ))}
      </GroupedList>,
    );
  }
  if (r.controles.length) {
    listas.push(
      <GroupedList key="ctl" header="Controles">
        {r.controles.map(({ ciclo, control, cuando }) => (
          <ListRow key={`${ciclo.id}-${control.clave}`} href={hrefYegua(ciclo.mare)} leading={<Foto h={ciclo.mare} />}
            title={ciclo.mare.name}
            subtitle={<>{control.titulo} · {fechaCorta(control.fecha)}</>}
            value={<span className={cuando === 'vencido' ? 'text-sys-orange-text' : undefined}>{CUANDO[cuando]}</span>} />
        ))}
      </GroupedList>,
    );
  }
  if (r.proximas_a_parir.length) {
    listas.push(
      <GroupedList key="pto" header="Próximas a parir">
        {r.proximas_a_parir.map((c) => (
          <ListRow key={c.id} href={hrefYegua(c.mare)} leading={<Foto h={c.mare} />} title={c.mare.name}
            subtitle={`Parto probable ${fechaCorta(c.fecha_probable_parto)}`}
            value={cuandoTexto(c.dias_para_parto)} />
        ))}
      </GroupedList>,
    );
  }
  if (r.ultimos_nacimientos.length) {
    listas.push(
      <GroupedList key="nac" header="Últimos nacimientos">
        {r.ultimos_nacimientos.map((c) => c.parto && (
          <ListRow key={c.id}
            href={c.parto.foal ? `/caballos/${c.parto.foal.id}` : hrefYegua(c.mare)}
            leading={<Foto h={c.mare} />}
            title={c.parto.foal?.name ?? c.mare.name}
            subtitle={c.parto.foal ? `De ${c.mare.name} y ${c.stallion.name}` : c.parto.result === 'aborto' ? 'Aborto' : 'Nació muerto'}
            value={fechaCorta(c.parto.foaling_date)} />
        ))}
      </GroupedList>,
    );
  }
  return listas;
}

export function ReproduccionHoy() {
  const { data: acceso } = useAccesoReproduccion();
  const gestiona = !!acceso?.gestiona;
  const orgId = acceso?.organizaciones[0]?.id ?? null;
  const { data: r } = useResumenReproduccion(orgId, !!acceso?.ve);
  if (!acceso?.ve || !r) return null;

  const listas = listasDe(r);
  // Veterinario: el bloque aparece solo si hay algo que mirar.
  if (!gestiona && listas.length === 0) return null;

  const t = r.resumen;
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="title-2">Reproducción</h2>
        <Link href="/reproduccion" className="text-[17px] text-tint">{gestiona ? 'Ver plantel' : 'Ver todo'}</Link>
      </div>
      {gestiona && (
        <div className="overflow-hidden rounded-[26px] bg-surface">
          <p className="px-4 pt-3 text-[13px] text-label-2">{r.temporada.nombre}</p>
          <div className="grid grid-cols-2 divide-separator sm:grid-cols-4 sm:divide-x">
            <Numero label="Servicios" value={String(t.servicios)} />
            <Numero label="Preñeces" value={String(t.preñeces)} />
            <Numero label="Tasa de preñez" value={t.tasa_preñez == null ? '—' : `${Math.round(t.tasa_preñez)} %`} />
            <Numero label="Nacimientos" value={String(t.nacimientos)} />
          </div>
        </div>
      )}
      {listas.length > 0 ? (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">{listas}</div>
      ) : (
        <p className="flex min-h-[52px] items-center rounded-[26px] bg-surface px-4 text-[17px] text-label-2">Nada pendiente esta semana</p>
      )}
    </section>
  );
}
