'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { fechaCorta, fechaLarga } from '@/components/nativo/caballo';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useConfirm } from '@/lib/confirm-context';
import { getErrorMessage } from '@/lib/errors';
import { cn } from '@/lib/cn';
import { useBorrarControl, useBorrarParto, useBorrarServicio, useCertificar } from '@/hooks/use-reproduccion';
import {
  RESULTADO_CONTROL_TEXTO, RESULTADO_PARTO_TEXTO, TIPO_PERFIL_TEXTO, TIPO_SERVICIO_TEXTO, VENTANA_PARTO,
  type Ciclo, type FichaReproduccion, type TonoEstado,
} from '../../../../packages/shared/src/reproduccion';
import { COLOR_TONO, Certificado, ESTADOS_ABIERTOS, EstadoServicioTag, EstadoYeguaTag, cuandoTexto, dias, nombrePadrillo, precioServicio } from './piezas';
import { NuevoControlSheet, NuevoServicioSheet, PartoSheet } from './modales';

/**
 * Pestaña "Reproducción" de la ficha del caballo (docs/HARAS.md, Pantallas).
 * Yegua: línea de tiempo del ciclo (servicio → controles → gestación → parto →
 * potrillo), controles sugeridos pendientes y ciclos anteriores.
 * Padrillo: sus servicios de la temporada. Nivel 'lectura': sin acciones.
 */

type Hoja = null | { tipo: 'servicio' } | { tipo: 'control'; cicloId: string } | { tipo: 'parto'; cicloId: string };

/* ─── Línea de tiempo ─── */

function Paso({ tono, titulo, detalle, extra, tenue }: {
  tono: TonoEstado; titulo: ReactNode; detalle?: ReactNode; extra?: ReactNode; tenue?: boolean;
}) {
  return (
    <li className="group/paso relative flex gap-3.5 pl-4 pr-4">
      <span className="relative flex w-3 shrink-0 justify-center" aria-hidden="true">
        <span
          className={cn('relative z-10 mt-[7px] h-3 w-3 rounded-full', tenue && 'border-2 bg-surface')}
          style={tenue ? { borderColor: COLOR_TONO[tono] } : { backgroundColor: COLOR_TONO[tono] }}
        />
        <span className="absolute bottom-0 top-[19px] w-[2px] rounded-full bg-separator group-last/paso:hidden" />
      </span>
      <div className="min-w-0 flex-1 pb-5 group-last/paso:pb-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className={cn('text-[17px] font-semibold leading-[22px]', tenue ? 'text-label-2' : 'text-label')}>{titulo}</p>
        </div>
        {detalle && <p className="mt-0.5 text-[15px] leading-5 text-label-2">{detalle}</p>}
        {extra && <div className="mt-2 flex flex-wrap items-center gap-2">{extra}</div>}
      </div>
    </li>
  );
}

const ACCION = 'inline-flex h-[30px] items-center rounded-full px-3 text-[13px] font-semibold transition active:scale-[0.97] disabled:opacity-40';
const ACCION_GRIS = `${ACCION} bg-fill text-label hover:bg-fill-2`;
const ACCION_BORRAR = 'inline-flex h-[30px] items-center text-[13px] font-semibold text-label-2 transition hover:text-sys-red-text';

export function LineaCiclo({ ciclo, carga, certifica, onControl, onParto }: {
  ciclo: Ciclo;
  carga: boolean;
  certifica: boolean;
  onControl?: () => void;
  onParto?: () => void;
}) {
  const toast = useToast();
  const confirm = useConfirm();
  const certificar = useCertificar();
  const borrarServicio = useBorrarServicio();
  const borrarControl = useBorrarControl();
  const borrarParto = useBorrarParto();
  const puede = carga && ciclo.puede_modificar;
  const abierto = ESTADOS_ABIERTOS.includes(ciclo.status) && !ciclo.parto;

  const cert = (tipo: 'servicio' | 'control' | 'parto', id: string) =>
    certificar.mutate({ tipo, id }, {
      onSuccess: () => toast.success('Certificado con tu matrícula'),
      onError: (e) => toast.error(getErrorMessage(e, 'No se pudo certificar')),
    });

  const borrar = async (que: string, fn: () => Promise<unknown>, mensaje?: string) => {
    const ok = await confirm({ title: `¿Borrar ${que}?`, message: mensaje, confirmLabel: 'Borrar', danger: true });
    if (!ok) return;
    try { await fn(); toast.info('Borrado'); } catch (e) { toast.error(getErrorMessage(e, 'No se pudo borrar')); }
  };

  const sello = (certificado: boolean, tipo: 'servicio' | 'control' | 'parto', id: string) => (
    <>
      {certificado && <Certificado />}
      {!certificado && certifica && (
        <button type="button" onClick={() => cert(tipo, id)} disabled={certificar.isPending} className={ACCION_GRIS}>Certificar</button>
      )}
    </>
  );

  const pendientes = abierto ? ciclo.controles_sugeridos.filter((s) => !s.hecho) : [];
  const preñez = ciclo.controles.some((c) => c.result === 'preñada') || !!ciclo.parto;
  const gestando = ciclo.status === 'preñada' && !ciclo.parto;
  const pasos: ReactNode[] = [];

  pasos.push(<Paso key="srv" tono="azul"
      titulo={<>Servicio · {fechaCorta(ciclo.service_date)}</>}
      detalle={[nombrePadrillo(ciclo), TIPO_SERVICIO_TEXTO[ciclo.type], ciclo.recipient ? `Receptora ${ciclo.recipient.name}` : null, ciclo.vet_name].filter(Boolean).join(' · ')}
      extra={(ciclo.certificado || certifica || puede) ? (
        <>
          {sello(ciclo.certificado, 'servicio', ciclo.id)}
          {puede && <button type="button" className={ACCION_BORRAR} onClick={() => borrar('el servicio', () => borrarServicio.mutateAsync(ciclo.id), 'Se borran también sus controles y su parto.')}>Borrar</button>}
        </>
      ) : undefined} />);

  for (const c of ciclo.controles) {
    const tono: TonoEstado = c.result === 'preñada' ? 'verde' : c.result === 'dudosa' ? 'naranja' : c.result === 'reabsorcion' ? 'rojo' : 'gris';
    const datos = [
      c.result === 'preñada' && c.embryos && c.embryos > 1 ? `${c.embryos} embriones` : null,
      c.heartbeat === true ? 'con latido' : c.heartbeat === false ? 'sin latido' : null,
      c.vet_name,
    ].filter(Boolean);
    pasos.push(<Paso key={c.id} tono={tono}
        titulo={<>Control día {c.dias_post_servicio} · {RESULTADO_CONTROL_TEXTO[c.result]}</>}
        detalle={[fechaCorta(c.check_date), ...datos, c.notes].filter(Boolean).join(' · ')}
        extra={(c.certificado || certifica || puede) ? (
          <>
            {sello(c.certificado, 'control', c.id)}
            {puede && <button type="button" className={ACCION_BORRAR} onClick={() => borrar('el control', () => borrarControl.mutateAsync(c.id))}>Borrar</button>}
          </>
        ) : undefined}
      />);
  }

  pendientes.forEach((s, i) => {
    pasos.push(<Paso key={s.clave} tono={s.vencido ? 'naranja' : 'gris'} tenue
        titulo={s.titulo}
        detalle={<>{s.vencido ? <span className="text-sys-orange-text">Se pasó la ventana ({fechaCorta(s.desde)} – {fechaCorta(s.hasta)})</span> : <>{fechaCorta(s.fecha)} · ventana {fechaCorta(s.desde)} – {fechaCorta(s.hasta)}</>} · {s.objetivo}</>}
        extra={i === 0 && carga && onControl ? <button type="button" className={ACCION_GRIS} onClick={onControl}>Cargar control</button> : undefined} />);
  });

  if (preñez || gestando) {
    pasos.push(<Paso key="gest" tono={gestando ? 'verde' : 'gris'} tenue={!gestando}
        titulo={gestando ? <>Gestación · {dias(ciclo.dias_post_servicio)}</> : 'Gestación'}
        detalle={<>Parto probable {fechaLarga(ciclo.fecha_probable_parto)}{gestando ? ` (${cuandoTexto(ciclo.dias_para_parto)})` : ''} · ventana {fechaCorta(ciclo.ventana_parto.desde)} – {fechaCorta(ciclo.ventana_parto.hasta)} ({VENTANA_PARTO.desde}–{VENTANA_PARTO.hasta} días)</>}
        extra={gestando && carga && onParto ? <button type="button" className={ACCION_GRIS} onClick={onParto}>Registrar parto</button> : undefined} />);
  }

  if (ciclo.parto) {
    const p = ciclo.parto;
    pasos.push(<Paso key="pto" tono={p.result === 'vivo' ? 'verde' : 'rojo'}
        titulo={<>Parto · {fechaCorta(p.foaling_date)}</>}
        detalle={[RESULTADO_PARTO_TEXTO[p.result], p.sex ? (p.sex === 'hembra' ? 'Hembra' : 'Macho') : null, p.color, p.notes].filter(Boolean).join(' · ')}
        extra={(p.certificado || certifica || puede) ? (
          <>
            {sello(p.certificado, 'parto', p.id)}
            {puede && <button type="button" className={ACCION_BORRAR} onClick={() => borrar('el parto', () => borrarParto.mutateAsync(p.id), p.foal ? `${p.foal.name} queda en Caballos.` : undefined)}>Borrar</button>}
          </>
        ) : undefined} />);
    if (p.foal) {
      pasos.push(<Paso key="foal" tono="verde"
          titulo={<Link href={`/caballos/${p.foal.id}`} className="text-tint hover:underline">{p.foal.name}</Link>}
          detalle="Potrillo · ficha, pedigrí y libreta" />);
    }
  }

  return (
    <ol className="pt-4">{pasos}</ol>
  );
}

/* ─── Ciclo anterior (plegado) ─── */

function CicloPlegado({ ciclo, carga, certifica }: { ciclo: Ciclo; carga: boolean; certifica: boolean }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <li className="border-b border-separator last:border-b-0">
      <button type="button" onClick={() => setAbierto((v) => !v)} aria-expanded={abierto}
        className="flex min-h-[52px] w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-[rgba(118,118,128,0.06)]">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] leading-[22px] text-label">{fechaLarga(ciclo.service_date)}</span>
          <span className="block truncate text-[15px] leading-5 text-label-2">
            {[nombrePadrillo(ciclo), ciclo.parto?.foal?.name].filter(Boolean).join(' · ')}
          </span>
        </span>
        <EstadoServicioTag estado={ciclo.status} />
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-label-3 transition-transform', abierto && 'rotate-180')} aria-hidden />
      </button>
      {abierto && <div className="pb-2"><LineaCiclo ciclo={ciclo} carga={carga} certifica={certifica} /></div>}
    </li>
  );
}

/* ─── Pestaña ─── */

export function FichaReproduccionTab({ ficha }: { ficha: FichaReproduccion }) {
  const { user } = useAuth();
  const [hoja, setHoja] = useState<Hoja>(null);
  const carga = ficha.nivel !== 'lectura';
  const certifica = carga && user?.role === 'veterinario' && user.vet_license_status === 'approved';
  const perfil = ficha.perfil;
  const esPadrillo = perfil?.kind === 'padrillo';
  const [actual, ...anteriores] = ficha.ciclos;
  const actualAbierto = actual && ESTADOS_ABIERTOS.includes(actual.status) && !actual.parto;
  const esHembra = ficha.horse.sex === 'hembra';

  return (
    <div className="space-y-6">
      {/* Resumen + acciones */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 px-1">
          <p className="text-[15px] font-semibold text-label-2">
            {perfil ? TIPO_PERFIL_TEXTO[perfil.kind] : 'Reproducción'} · {ficha.temporada.nombre}
          </p>
          {ficha.estado && <EstadoYeguaTag estado={ficha.estado} className="mt-1 text-[17px] text-label" />}
        </div>
        {carga && esHembra && !esPadrillo && (
          <div className="flex flex-wrap gap-2">
            {actualAbierto ? (
              <>
                {/* Preñada: lo que sigue es el parto; si no, el próximo control. */}
                <Button size="sm" variant={actual.status === 'preñada' ? 'outline' : 'primary'} onClick={() => setHoja({ tipo: 'control', cicloId: actual.id })}>Nuevo control</Button>
                <Button size="sm" variant={actual.status === 'preñada' ? 'primary' : 'outline'} onClick={() => setHoja({ tipo: 'parto', cicloId: actual.id })}>Registrar parto</Button>
              </>
            ) : (
              <Button size="sm" onClick={() => setHoja({ tipo: 'servicio' })}>Nuevo servicio</Button>
            )}
          </div>
        )}
      </div>

      {esPadrillo && perfil && (
        <GroupedList header="Padrillo">
          <ListRow title="Disponible para servicios" value={perfil.available_for_service ? 'Sí' : 'No'} chevron={false} />
          {precioServicio(perfil) && <ListRow title="Precio del servicio" value={precioServicio(perfil)} chevron={false} />}
          <ListRow title="Servicios en la temporada" value={String(ficha.servicios_padrillo.length)} chevron={false} />
        </GroupedList>
      )}

      {esPadrillo && (
        <GroupedList header="Servicios de la temporada">
          {ficha.servicios_padrillo.length === 0 ? (
            <ListRow title={<span className="text-label-2">Sin servicios esta temporada</span>} chevron={false} />
          ) : ficha.servicios_padrillo.map((c) => (
            <ListRow key={c.id} href={`/caballos/${c.mare.id}?tab=reproduccion`}
              title={c.mare.name}
              subtitle={[fechaCorta(c.service_date), TIPO_SERVICIO_TEXTO[c.type], c.mare.owner_name].filter(Boolean).join(' · ')}
              trailing={<EstadoServicioTag estado={c.status} />} />
          ))}
        </GroupedList>
      )}

      {!esPadrillo && (
        actual ? (
          <section>
            <h2 className="group-header">{actualAbierto ? 'Ciclo actual' : 'Último ciclo'}</h2>
            <div className="rounded-[26px] bg-surface pb-4">
              <LineaCiclo ciclo={actual} carga={carga} certifica={certifica}
                onControl={() => setHoja({ tipo: 'control', cicloId: actual.id })}
                onParto={() => setHoja({ tipo: 'parto', cicloId: actual.id })} />
            </div>
          </section>
        ) : (
          <div className="rounded-[26px] bg-surface">
            <EmptyState title="Sin servicios" message={carga ? 'Registrá el primer servicio para seguir el ciclo.' : undefined} className="py-10" />
          </div>
        )
      )}

      {!esPadrillo && anteriores.length > 0 && (
        <section>
          <h2 className="group-header">Ciclos anteriores</h2>
          <ul className="overflow-hidden rounded-[26px] bg-surface">
            {anteriores.map((c) => <CicloPlegado key={c.id} ciclo={c} carga={carga} certifica={certifica} />)}
          </ul>
        </section>
      )}

      {hoja?.tipo === 'servicio' && <NuevoServicioSheet onClose={() => setHoja(null)} yeguaId={ficha.horse.id} orgId={ficha.horse.organization_id} />}
      {hoja?.tipo === 'control' && <NuevoControlSheet onClose={() => setHoja(null)} cicloId={hoja.cicloId} />}
      {hoja?.tipo === 'parto' && <PartoSheet onClose={() => setHoja(null)} cicloId={hoja.cicloId} />}
    </div>
  );
}
