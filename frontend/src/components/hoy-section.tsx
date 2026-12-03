'use client';

import Link from 'next/link';
import { useHoy, type Hoy, type HoyAtencionFila, type HoyTurno, type HoyBloque } from '@/hooks/use-dashboard';
import { ZONA_HORARIA } from '../../../packages/shared/src/sanidad';
import { FeedRow } from '@/components/feed-row';
import { SkeletonStat } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { GroupedList, ListRow, IconTile } from '@/components/nativo/list';
import { FotoCaballo, fechaCorta } from '@/components/nativo/caballo';
import { IconTilde } from '@/components/nativo/icons';
import { AvanceRutina } from '@/components/avance-rutina';

/**
 * Hoy: los bloques con los que arranca la familia de gestión (docs/adr/0001).
 * Es un estado, no una lista: Requiere atención, Agenda de hoy y el bloque del
 * rol. El backend arma el contenido; acá solo se pinta, igual que en el celular.
 */

/** La hora del turno siempre en horario argentino, sin importar dónde esté el navegador. */
const horaTurno = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONA_HORARIA });

/* ─── piezas ─── */

/** Foto redonda del caballo con el "!" rojo de alerta abajo a la derecha. */
function FotoConAlerta({ url, name, tono = 'alerta' }: { url: string | null; name: string | null; tono?: 'alerta' | 'aviso' }) {
  return (
    <span className="relative inline-flex">
      <FotoCaballo url={url} name={name} className="h-11 w-11 rounded-full" />
      <span
        aria-hidden="true"
        className="absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-surface text-[11px] font-extrabold leading-none text-white"
        style={{ backgroundColor: tono === 'alerta' ? 'var(--sys-red)' : 'var(--sys-orange)' }}
      >
        !
      </span>
    </span>
  );
}

const IconJeringa = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="m18 2 4 4M16 4l4 4M19 5l-8.5 8.5M14 6l4 4-8 8H6v-4l8-8ZM6 18l-3 3M9 9l2 2M7 11l2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const IconRecibo = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z M9 8h6M9 12h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/* ─── Requiere atención ─── */

/** Destino de una fila con nombre: la libreta del caballo o la factura. */
const hrefAtencion = (fila: HoyAtencionFila) =>
  fila.kind === 'factura' ? `/facturacion#factura-${fila.bill_id}` : `/caballos/${fila.horse_id}?tab=medico`;

export function Atencion({ data, titulo = 'Requiere atención' }: { data: Hoy['atencion']; titulo?: string }) {
  const hayFilas = data.filas.length > 0;
  const n = data.sin_cargar_caballos;
  return (
    <GroupedList header={titulo}>
      {!hayFilas && (
        <ListRow
          leading={<IconTile color="var(--sys-green)"><IconTilde size={18} /></IconTile>}
          title={<span className="font-semibold">Está todo al día</span>}
        />
      )}
      {data.filas.slice(0, 3).map((fila) => (
        <ListRow
          key={fila.id}
          href={hrefAtencion(fila)}
          leading={fila.kind === 'factura'
            ? <IconTile color="var(--sys-red)" size={36}>{IconRecibo}</IconTile>
            : <FotoConAlerta url={fila.photo_url} name={fila.horse_name} />}
          title={<span className="font-semibold">{fila.kind === 'factura' ? fila.titulo : (fila.horse_name ?? fila.titulo)}</span>}
          subtitle={<span className="text-sys-red-text">{fila.kind === 'factura' ? fila.detalle : fila.titulo.replace(`${fila.horse_name}, `, '') + (fila.next_due ? ` desde el ${fechaCorta(fila.next_due)}` : '')}</span>}
        />
      ))}
      {data.mas > 0 && <ListRow href="/caballos?atencion=1" title={`y ${data.mas} más`} tint />}
      {n > 0 && (
        // Lleva a su propio filtro: "sin cargar" es información que falta, no una alarma.
        <ListRow
          href="/caballos?sin_cargar=1"
          leading={<IconTile color="var(--sys-orange)" size={36}>{IconJeringa}</IconTile>}
          title={<span className="font-semibold">Vacunas sin cargar</span>}
          subtitle={`Faltan en ${n} caballo${n === 1 ? '' : 's'}`}
        />
      )}
    </GroupedList>
  );
}

/* ─── Agenda de hoy ─── */

function HojaCalendario() {
  const d = new Date();
  const mes = d.toLocaleDateString('es-AR', { month: 'short', timeZone: ZONA_HORARIA }).replace('.', '').toUpperCase();
  const dia = d.toLocaleDateString('es-AR', { day: 'numeric', timeZone: ZONA_HORARIA });
  return (
    <span aria-hidden="true" className="flex h-11 w-11 shrink-0 flex-col items-center overflow-hidden rounded-[10px] border border-separator bg-surface">
      <span className="pt-1 text-[9px] font-bold leading-none text-sys-red-text">{mes}</span>
      <span className="mt-0.5 text-[20px] font-semibold leading-none text-label">{dia}</span>
    </span>
  );
}

export function AgendaDeHoy({ turnos, esVeterinario }: { turnos: HoyTurno[]; esVeterinario: boolean }) {
  if (turnos.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-[26px] bg-surface py-3.5 pl-4 pr-3.5">
        <HojaCalendario />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-semibold leading-[22px] text-label">Agenda de hoy</p>
          <p className="text-[15px] leading-5 text-label-2">No hay turnos</p>
        </div>
        <Link href="/agenda" className="inline-flex h-[34px] items-center rounded-full bg-tint-soft px-3.5 text-[15px] font-semibold text-tint">
          Agendar
        </Link>
      </div>
    );
  }
  return (
    <GroupedList header="Agenda de hoy" headerAction={<Link href="/agenda" className="text-[15px] text-tint">Agenda</Link>}>
      {turnos.map((t) => {
        // "Malbec · Dr. García": el caballo siempre, quien atiende si está cargado.
        const bajada = [t.horse_name, t.professional, esVeterinario ? t.caballeriza : null].filter(Boolean).join(' · ');
        return (
          <ListRow
            key={t.id}
            href="/agenda"
            className={t.completed ? 'opacity-55' : undefined}
            leading={
              <span className="flex items-center gap-3">
                <span className="w-11 text-[15px] font-semibold tabular-nums text-label">{horaTurno(t.scheduled_at)}</span>
                <span aria-hidden="true" className="h-9 w-[3px] rounded-full bg-[var(--sys-red)]" />
              </span>
            }
            title={<span className={t.completed ? 'line-through' : undefined}>{t.title}</span>}
            subtitle={bajada}
            trailing={t.completed ? <span className="text-sys-green-text"><IconTilde size={18} /></span> : undefined}
          />
        );
      })}
    </GroupedList>
  );
}

/* ─── Bloque del rol ─── */

function Numero({ label, value, alerta }: { label: string; value: number; alerta?: boolean }) {
  return (
    <div className="min-w-0 px-4 py-3.5">
      <p className="truncate text-[13px] font-semibold text-label-2">{label}</p>
      <p className={`big-number mt-0.5 ${alerta && value > 0 ? 'text-sys-red-text' : 'text-label'}`}>{value}</p>
    </div>
  );
}

export function BloqueDelRol({ bloque }: { bloque: NonNullable<HoyBloque> }) {
  if (bloque.tipo === 'supervision') {
    const ultimas = bloque.feed.slice(0, 5);
    const numeros = (
        <div className="grid grid-cols-3 divide-x divide-separator">
          <Numero label="Caballos" value={bloque.horses_total} />
          <Numero label="Actividad hoy" value={bloque.activity_today} />
          <Numero label="Alertas" value={bloque.alerts_count} alerta />
        </div>
    );
    return (
      <section>
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="title-2">Supervisión</h2>
          <Link href="/supervision" className="text-[17px] text-tint">Ver todo</Link>
        </div>
        {/* Rutina del día: anillos por categoría con los números abajo (sin rutina, solo los números). */}
        <AvanceRutina
          compacto
          pie={numeros}
          sinDatos={<div className="overflow-hidden rounded-[26px] bg-surface">{numeros}</div>}
        />
        <div className="mt-3 overflow-hidden rounded-[26px] bg-surface">
          {ultimas.length === 0
            ? <p className="px-4 py-4 text-[15px] text-label-2">Sin actividad todavía</p>
            : (
              <ul>
                {ultimas.map((item, i) => (
                  <li key={`${item.horse_id}-${item.at}-${i}`} className="border-b border-separator last:border-b-0">
                    <FeedRow item={item} alert={item.is_alert} compact />
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>
    );
  }

  return (
    <GroupedList header="Vencimientos próximos" footer={bloque.items.length ? undefined : 'Nada vence en los próximos 15 días.'}>
      {bloque.items.length === 0 ? (
        <ListRow leading={<IconTile color="var(--sys-green)"><IconTilde size={18} /></IconTile>} title="Sin vencimientos cerca" />
      ) : bloque.items.map((it) => (
        <ListRow
          key={`${it.horse_id}-${it.name}`}
          href={`/caballos/${it.horse_id}?tab=medico`}
          leading={<FotoConAlerta url={it.photo_url} name={it.horse_name} tono="aviso" />}
          title={<span className="font-semibold">{it.horse_name}</span>}
          subtitle={<span className="text-sys-orange-text">{it.name} vence el {fechaCorta(it.next_due)}</span>}
        />
      ))}
    </GroupedList>
  );
}

/* ─── Sección ─── */

export function HoySection() {
  const { data, isLoading, isError, refetch } = useHoy();

  if (isLoading) {
    return <div className="grid gap-3 sm:grid-cols-2">{[1, 2].map((i) => <SkeletonStat key={i} />)}</div>;
  }
  if (isError || !data) return <ErrorState onRetry={() => refetch()} />;

  // El encargado abre la app para saber qué pasó en la caballeriza: su bloque va primero.
  const rolPrimero = data.role === 'encargado' && data.bloque;

  return (
    <div className="space-y-7">
      {rolPrimero && data.bloque && <BloqueDelRol bloque={data.bloque} />}
      <Atencion data={data.atencion} titulo={data.role === 'veterinario' ? 'Vencido o por vencer' : 'Requiere atención'} />
      <AgendaDeHoy turnos={data.agenda_hoy} esVeterinario={data.role === 'veterinario'} />
      {!rolPrimero && data.bloque && <BloqueDelRol bloque={data.bloque} />}
    </div>
  );
}

