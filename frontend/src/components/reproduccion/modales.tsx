'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Baby } from 'lucide-react';
import { Sheet } from '@/components/nativo/sheet';
import { FormGroup, FormRow, GroupedList, ListRow } from '@/components/nativo/list';
import { Segmented, Switch } from '@/components/nativo/controls';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useConfirm } from '@/lib/confirm-context';
import { getErrorMessage } from '@/lib/errors';
import { useHorses } from '@/hooks/use-horses';
import {
  usePlantel, useServicios, useCrearServicio, useCrearControl, useCrearParto,
  useGuardarPerfil, useActualizarPerfil, useQuitarPerfil,
  useTemporadas, useGuardarTemporada, useBorrarTemporada,
} from '@/hooks/use-reproduccion';
import { fechaCorta } from '@/components/nativo/caballo';
import { hoyISO } from '../../../../packages/shared/src/sanidad';
import {
  TIPO_PERFIL_TEXTO, TIPO_SERVICIO_TEXTO, RESULTADO_CONTROL_TEXTO,
  type Ciclo, type PerfilReproductivo, type ResultadoControl, type ResultadoParto, type TipoPerfil, type TipoServicio,
} from '../../../../packages/shared/src/reproduccion';
import { ESTADOS_ABIERTOS, diasEntre, dias, nombrePadrillo, rango, sumarDias } from './piezas';

/**
 * Altas del módulo reproductivo, en hojas como el resto de la app: Nuevo
 * servicio, Nuevo control, Registrar parto, armar el plantel y la temporada.
 * Se montan solo abiertas (`{open && <X />}`), así cada vez arrancan limpias.
 */

const DE_AFUERA = '__afuera__';

function Error({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <p role="alert" className="px-5 text-[15px] leading-5 text-sys-red-text">{msg}</p>;
}

/** Botón de enviar en el celular (en compu manda el ✓ de la hoja). */
function EnviarMovil({ label, loading, disabled }: { label: string; loading?: boolean; disabled?: boolean }) {
  return (
    // El envoltorio lleva el sm:hidden: `.btn-primary` (CSS sin capa) le gana a la utilidad.
    <div className="sm:hidden">
      <button type="submit" disabled={loading || disabled} className="btn-primary h-[52px] w-full text-[17px]">
        {loading ? 'Guardando…' : label}
      </button>
    </div>
  );
}

/** Servicios abiertos (de cualquier temporada): los que pueden recibir un control o un parto. */
export function useCiclosAbiertos(enabled = true) {
  const hoy = hoyISO();
  const { data, isLoading } = useServicios({ desde: sumarDias(hoy, -420), hasta: hoy }, enabled);
  const ciclos = useMemo(
    () => (data?.ciclos ?? []).filter((c) => !c.parto && ESTADOS_ABIERTOS.includes(c.status) && c.puede_modificar),
    [data],
  );
  return { ciclos, isLoading };
}

const opcionCiclo = (c: Ciclo) => `${c.mare.name} · ${nombrePadrillo(c)} · ${fechaCorta(c.service_date)}`;

/* ─────────────────────────── Nuevo servicio ─────────────────────────── */

export function NuevoServicioSheet({ onClose, yeguaId, orgId }: { onClose: () => void; yeguaId?: string; orgId?: string | null }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data: plantel } = usePlantel(orgId);
  const { data: caballos } = useHorses();
  const crear = useCrearServicio();
  const agregar = useGuardarPerfil();
  const hoy = hoyISO();

  const receptoras = plantel?.receptoras ?? [];
  // Igual que en el móvil: quien administra el haras elige también entre los
  // caballos que todavía no están en el plantel; al guardar se suman solos.
  // El veterinario (carga, no gestiona) solo ve el plantel.
  const gestiona = !!plantel?.nivel?.gestiona;
  const enPlantel = useMemo(
    () => new Set([...(plantel?.padrillos ?? []), ...(plantel?.yeguas ?? []), ...(plantel?.receptoras ?? [])].map((p) => p.horse.id)),
    [plantel],
  );
  const fuera = useMemo(
    () => (gestiona ? (caballos ?? []) : [])
      .filter((h) => !enPlantel.has(h.id) && (!orgId || h.organization_id === orgId))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [gestiona, caballos, enPlantel, orgId],
  );
  const yeguas = plantel?.yeguas ?? [];
  const padrillos = (plantel?.padrillos ?? []).filter((p) => p.available_for_service);
  /** Hembras (o sin sexo cargado) y machos del haras que no están en el plantel. */
  const yeguasFuera = fuera.filter((h) => h.sex !== 'macho' && h.sex !== 'castrado');
  const padrillosFuera = fuera.filter((h) => h.sex === 'macho');

  const [mare, setMare] = useState(yeguaId ?? '');
  const [padrillo, setPadrillo] = useState('');
  const [afuera, setAfuera] = useState('');
  const [fecha, setFecha] = useState(hoy);
  const [tipo, setTipo] = useState<TipoServicio>('monta_natural');
  const [receptora, setReceptora] = useState('');
  const [vet, setVet] = useState(user?.role === 'veterinario' ? user.name : '');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);

  // El padrillo por defecto: el único disponible, si hay uno solo.
  const padrilloEf = padrillo || (padrillos.length === 1 ? padrillos[0].horse.id : padrillos.length === 0 ? DE_AFUERA : '');
  const esAfuera = padrilloEf === DE_AFUERA;
  const esTE = tipo === 'transferencia_embrionaria';
  const listo = !!mare && !!padrilloEf && (!esAfuera || afuera.trim().length > 0) && !!fecha && (!esTE || !!receptora);
  const ocupado = crear.isPending || agregar.isPending;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    try {
      // La yegua o el padrillo que no estaban en el plantel entran ahora.
      if (yeguasFuera.some((h) => h.id === mare)) await agregar.mutateAsync({ horse_id: mare, kind: 'yegua' });
      if (!esAfuera && padrillosFuera.some((h) => h.id === padrilloEf)) await agregar.mutateAsync({ horse_id: padrilloEf, kind: 'padrillo' });
      const c = await crear.mutateAsync({
        mare_id: mare,
        stallion_id: esAfuera ? null : padrilloEf,
        stallion_name: esAfuera ? afuera.trim() : null,
        service_date: fecha,
        type: tipo,
        recipient_mare_id: esTE ? receptora : null,
        vet_name: vet.trim() || null,
        notes: notas.trim() || null,
      });
      const p = c.proximo_control;
      toast.success(p ? `Primer control: ${fechaCorta(p.fecha)}` : 'Servicio guardado', { title: `Servicio de ${c.mare.name}` });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el servicio'));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Nuevo servicio" size="lg" formId="form-servicio" confirmLabel="Guardar"
      confirmDisabled={!listo} confirmLoading={ocupado} dismissible={false}>
      <form id="form-servicio" onSubmit={enviar} className="space-y-5">
        <FormGroup footer={yeguas.length + yeguasFuera.length === 0
          ? (gestiona ? 'Cargá la yegua como caballo del haras (hembra) para registrarle servicios.' : 'No hay yeguas en el plantel.')
          : yeguasFuera.length + padrillosFuera.length > 0 ? 'Los que no están en el plantel se suman al guardar.' : undefined}>
          <FormRow label="Yegua" htmlFor="srv-yegua">
            <select id="srv-yegua" className="field-input text-right" value={mare} onChange={(e) => setMare(e.target.value)} required>
              <option value="">Elegir</option>
              {yeguas.map((y) => <option key={y.horse.id} value={y.horse.id}>{y.horse.name}</option>)}
              {yeguasFuera.length > 0 && (
                <optgroup label="Fuera del plantel">
                  {yeguasFuera.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </optgroup>
              )}
            </select>
          </FormRow>
          <FormRow label="Padrillo" htmlFor="srv-padrillo">
            <select id="srv-padrillo" className="field-input text-right" value={padrilloEf} onChange={(e) => setPadrillo(e.target.value)} required>
              <option value="">Elegir</option>
              {padrillos.map((p) => <option key={p.horse.id} value={p.horse.id}>{p.horse.name}</option>)}
              {padrillosFuera.length > 0 && (
                <optgroup label="Fuera del plantel">
                  {padrillosFuera.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </optgroup>
              )}
              <option value={DE_AFUERA}>De afuera…</option>
            </select>
          </FormRow>
          {esAfuera && (
            <FormRow label="Nombre" htmlFor="srv-afuera">
              <input id="srv-afuera" className="field-input text-right" placeholder="Padrillo de afuera" value={afuera}
                onChange={(e) => setAfuera(e.target.value)} maxLength={120} required />
            </FormRow>
          )}
          <FormRow label="Fecha" htmlFor="srv-fecha">
            <input id="srv-fecha" type="date" className="field-input text-right" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} required />
          </FormRow>
          <FormRow label="Tipo" htmlFor="srv-tipo">
            <select id="srv-tipo" className="field-input text-right" value={tipo} onChange={(e) => setTipo(e.target.value as TipoServicio)}>
              {(Object.keys(TIPO_SERVICIO_TEXTO) as TipoServicio[]).map((t) => <option key={t} value={t}>{TIPO_SERVICIO_TEXTO[t]}</option>)}
            </select>
          </FormRow>
          {esTE && (
            <FormRow label="Receptora" htmlFor="srv-receptora">
              <select id="srv-receptora" className="field-input text-right" value={receptora} onChange={(e) => setReceptora(e.target.value)} required>
                <option value="">{receptoras.length ? 'Elegir' : 'Sin receptoras'}</option>
                {receptoras.map((r) => <option key={r.horse.id} value={r.horse.id}>{r.horse.name}</option>)}
              </select>
            </FormRow>
          )}
          <FormRow label="Veterinario" htmlFor="srv-vet">
            <input id="srv-vet" className="field-input text-right" placeholder="Opcional" value={vet} onChange={(e) => setVet(e.target.value)} maxLength={120} />
          </FormRow>
        </FormGroup>
        <FormGroup header="Notas">
          <div className="px-4">
            <textarea aria-label="Notas" className="field-input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" maxLength={2000} />
          </div>
        </FormGroup>
        <p className="px-5 text-[13px] leading-[18px] text-label-2">Se agendan los controles de los días 15, 28 y 45.</p>
        <Error msg={error} />
        <EnviarMovil label="Guardar servicio" loading={ocupado} disabled={!listo} />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── Nuevo control ─────────────────────────── */

const RESULTADOS: readonly ResultadoControl[] = ['preñada', 'vacia', 'dudosa', 'reabsorcion'];

export function NuevoControlSheet({ onClose, cicloId }: { onClose: () => void; cicloId?: string }) {
  const { user } = useAuth();
  const toast = useToast();
  const { ciclos, isLoading } = useCiclosAbiertos();
  const crear = useCrearControl();
  const hoy = hoyISO();

  const [servicio, setServicio] = useState(cicloId ?? '');
  const [fecha, setFecha] = useState(hoy);
  const [resultado, setResultado] = useState<ResultadoControl>('preñada');
  const [embriones, setEmbriones] = useState<'1' | '2' | '3'>('1');
  const [latido, setLatido] = useState<'nd' | 'si' | 'no'>('nd');
  const [vet, setVet] = useState(user?.role === 'veterinario' ? user.name : '');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);

  const servicioEf = servicio || (ciclos.length === 1 ? ciclos[0].id : '');
  const ciclo = ciclos.find((c) => c.id === servicioEf);
  const diasPost = ciclo && fecha ? diasEntre(ciclo.service_date, fecha) : null;
  const preñada = resultado === 'preñada';
  const listo = !!servicioEf && !!fecha && (diasPost == null || diasPost >= 0);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    try {
      const c = await crear.mutateAsync({
        serviceId: servicioEf,
        dto: {
          check_date: fecha,
          result: resultado,
          embryos: preñada ? Number(embriones) : null,
          heartbeat: preñada && latido !== 'nd' ? latido === 'si' : null,
          vet_name: vet.trim() || null,
          notes: notas.trim() || null,
        },
      });
      toast.success(
        preñada ? `Parto probable: ${fechaCorta(c.fecha_probable_parto)}` : RESULTADO_CONTROL_TEXTO[resultado],
        { title: `Control de ${c.mare.name}` },
      );
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar el control'));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Nuevo control" size="lg" formId="form-control" confirmLabel="Guardar"
      confirmDisabled={!listo} confirmLoading={crear.isPending} dismissible={false}>
      <form id="form-control" onSubmit={enviar} className="space-y-5">
        <FormGroup footer={!isLoading && ciclos.length === 0 ? 'No hay servicios abiertos.' : undefined}>
          <FormRow label="Servicio" htmlFor="ctl-servicio">
            <select id="ctl-servicio" className="field-input text-right" value={servicioEf} onChange={(e) => setServicio(e.target.value)} required>
              <option value="">{isLoading ? 'Cargando…' : 'Elegir'}</option>
              {ciclos.map((c) => <option key={c.id} value={c.id}>{opcionCiclo(c)}</option>)}
            </select>
          </FormRow>
          <FormRow label="Fecha" htmlFor="ctl-fecha">
            <input id="ctl-fecha" type="date" className="field-input text-right" value={fecha} min={ciclo?.service_date} max={hoy}
              onChange={(e) => setFecha(e.target.value)} required />
          </FormRow>
          {diasPost != null && (
            <FormRow label="Del servicio">
              <span className="w-full text-right text-[17px] tabular-nums text-label-2">{diasPost >= 0 ? dias(diasPost) : 'Antes del servicio'}</span>
            </FormRow>
          )}
        </FormGroup>

        <FormGroup header="Resultado">
          <div className="p-3">
            <Segmented<ResultadoControl> ariaLabel="Resultado" value={resultado} onChange={setResultado}
              options={RESULTADOS.map((r) => ({ value: r, label: RESULTADO_CONTROL_TEXTO[r] }))} />
          </div>
        </FormGroup>

        {preñada && (
          <FormGroup>
            <FormRow label="Embriones">
              <div className="w-full py-2"><Segmented<'1' | '2' | '3'> ariaLabel="Embriones" value={embriones} onChange={setEmbriones}
                options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} /></div>
            </FormRow>
            <FormRow label="Latido">
              <div className="w-full py-2"><Segmented<'nd' | 'si' | 'no'> ariaLabel="Latido" value={latido} onChange={setLatido}
                options={[{ value: 'nd', label: 'Sin dato' }, { value: 'si', label: 'Sí' }, { value: 'no', label: 'No' }]} /></div>
            </FormRow>
          </FormGroup>
        )}

        <FormGroup>
          <FormRow label="Veterinario" htmlFor="ctl-vet">
            <input id="ctl-vet" className="field-input text-right" placeholder="Opcional" value={vet} onChange={(e) => setVet(e.target.value)} maxLength={120} />
          </FormRow>
          <FormRow label="Notas" htmlFor="ctl-notas" stacked>
            <textarea id="ctl-notas" className="field-input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" maxLength={2000} />
          </FormRow>
        </FormGroup>
        <Error msg={error} />
        <EnviarMovil label="Guardar control" loading={crear.isPending} disabled={!listo} />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── Parto ─────────────────────────── */

export function PartoSheet({ onClose, cicloId }: { onClose: () => void; cicloId?: string }) {
  const toast = useToast();
  const { ciclos: abiertos, isLoading } = useCiclosAbiertos();
  // Primero las preñadas: son las que van a parir.
  const ciclos = useMemo(() => [...abiertos].sort((a, b) => Number(b.status === 'preñada') - Number(a.status === 'preñada') || a.dias_para_parto - b.dias_para_parto), [abiertos]);
  const crear = useCrearParto();
  const hoy = hoyISO();

  const [servicio, setServicio] = useState(cicloId ?? '');
  const [fecha, setFecha] = useState(hoy);
  const [resultado, setResultado] = useState<ResultadoParto>('vivo');
  const [sexo, setSexo] = useState<'' | 'macho' | 'hembra'>('');
  const [pelaje, setPelaje] = useState('');
  const [nombre, setNombre] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [nacido, setNacido] = useState<{ id: string; name: string } | null>(null);

  const servicioEf = servicio || (ciclos.length === 1 ? ciclos[0].id : '');
  const ciclo = ciclos.find((c) => c.id === servicioEf);
  const aborto = resultado === 'aborto';
  const vivo = resultado === 'vivo';
  const listo = !!servicioEf && !!fecha;
  const nombrePorDefecto = ciclo ? `${sexo === 'hembra' ? 'Potranca' : 'Potrillo'} de ${ciclo.mare.name}` : 'Nombre del potrillo';

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    try {
      const c = await crear.mutateAsync({
        serviceId: servicioEf,
        dto: {
          foaling_date: fecha,
          result: resultado,
          sex: aborto ? null : sexo || null,
          color: aborto ? null : pelaje.trim() || null,
          foal_name: vivo ? nombre.trim() || null : null,
          notes: notas.trim() || null,
        },
      });
      if (c.parto?.foal) { setNacido(c.parto.foal); return; }
      toast.info('Parto registrado', { title: c.mare.name });
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo registrar el parto'));
    }
  };

  if (nacido) {
    return (
      <Sheet open onClose={onClose} title="Parto registrado" size="md">
        <div className="flex flex-col items-center px-4 pb-2 pt-4 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-fill text-label">
            <Baby className="h-7 w-7" strokeWidth={1.8} aria-hidden />
          </span>
          <p className="mt-4 text-[22px] font-bold leading-7 text-label">Nació {nacido.name}</p>
          <p className="mt-1.5 max-w-xs text-[15px] leading-5 text-label-2">Ya está en Caballos, con madre y padre en su pedigrí y la libreta vacía.</p>
          <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
            <Link href={`/caballos/${nacido.id}`} className="btn-primary h-11 px-6">Ver ficha de {nacido.name}</Link>
            <button type="button" onClick={onClose} className="btn-secondary h-11 px-6">Listo</button>
          </div>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open onClose={onClose} title="Registrar parto" size="lg" formId="form-parto" confirmLabel="Guardar"
      confirmDisabled={!listo} confirmLoading={crear.isPending} dismissible={false}>
      <form id="form-parto" onSubmit={enviar} className="space-y-5">
        <FormGroup footer={!isLoading && ciclos.length === 0 ? 'No hay servicios abiertos.' : ciclo?.status === 'preñada' ? `Fecha probable: ${fechaCorta(ciclo.fecha_probable_parto)}` : undefined}>
          <FormRow label="Yegua" htmlFor="pto-servicio">
            <select id="pto-servicio" className="field-input text-right" value={servicioEf} onChange={(e) => setServicio(e.target.value)} required>
              <option value="">{isLoading ? 'Cargando…' : 'Elegir'}</option>
              {ciclos.map((c) => <option key={c.id} value={c.id}>{opcionCiclo(c)}</option>)}
            </select>
          </FormRow>
          <FormRow label="Fecha" htmlFor="pto-fecha">
            <input id="pto-fecha" type="date" className="field-input text-right" value={fecha} min={ciclo?.service_date} max={hoy}
              onChange={(e) => setFecha(e.target.value)} required />
          </FormRow>
        </FormGroup>

        <FormGroup header="Resultado">
          <div className="p-3">
            <Segmented<ResultadoParto> ariaLabel="Resultado del parto" value={resultado} onChange={setResultado}
              options={[{ value: 'vivo', label: 'Vivo' }, { value: 'muerto', label: 'Muerto' }, { value: 'aborto', label: 'Aborto' }]} />
          </div>
        </FormGroup>

        {!aborto && (
          <FormGroup>
            <FormRow label="Sexo">
              <div className="w-full py-2"><Segmented<'' | 'macho' | 'hembra'> ariaLabel="Sexo" value={sexo} onChange={setSexo}
                options={[{ value: '', label: 'Sin dato' }, { value: 'macho', label: 'Macho' }, { value: 'hembra', label: 'Hembra' }]} /></div>
            </FormRow>
            <FormRow label="Pelaje" htmlFor="pto-pelaje">
              <input id="pto-pelaje" className="field-input text-right" placeholder="Opcional" value={pelaje} onChange={(e) => setPelaje(e.target.value)} maxLength={60} />
            </FormRow>
            {vivo && (
              <FormRow label="Nombre" htmlFor="pto-nombre">
                <input id="pto-nombre" className="field-input text-right" placeholder={nombrePorDefecto} value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} />
              </FormRow>
            )}
          </FormGroup>
        )}

        <FormGroup header="Notas">
          <div className="px-4">
            <textarea aria-label="Notas" className="field-input" rows={2} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Opcional" maxLength={2000} />
          </div>
        </FormGroup>
        {vivo && <p className="px-5 text-[13px] leading-[18px] text-label-2">El potrillo se crea en Caballos, a nombre del dueño de la yegua.</p>}
        <Error msg={error} />
        <EnviarMovil label="Registrar parto" loading={crear.isPending} disabled={!listo} />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── Plantel ─────────────────────────── */

const TIPOS: readonly TipoPerfil[] = ['padrillo', 'yegua', 'receptora'];
const sexoDe = (k: TipoPerfil) => (k === 'padrillo' ? 'macho' : 'hembra');

/** Agregar un caballo de la organización al plantel, o editar/quitar uno que ya está. */
export function PerfilSheet({ onClose, orgId, perfil, tipo }: { onClose: () => void; orgId: string; perfil?: PerfilReproductivo; tipo?: TipoPerfil }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data: horses } = useHorses();
  const { data: plantel } = usePlantel(orgId);
  const guardar = useGuardarPerfil();
  const actualizar = useActualizarPerfil();
  const quitar = useQuitarPerfil();

  const [kind, setKind] = useState<TipoPerfil>(perfil?.kind ?? tipo ?? 'yegua');
  const [horseId, setHorseId] = useState(perfil?.horse.id ?? '');
  const [disponible, setDisponible] = useState(perfil?.available_for_service ?? true);
  const [precio, setPrecio] = useState(perfil?.service_price != null ? String(perfil.service_price) : '');
  const [moneda, setMoneda] = useState<'USD' | 'ARS'>(perfil?.service_currency ?? 'USD');
  const [error, setError] = useState<string | null>(null);

  const enPlantel = useMemo(
    () => new Set([...(plantel?.padrillos ?? []), ...(plantel?.yeguas ?? []), ...(plantel?.receptoras ?? [])].map((p) => p.horse.id)),
    [plantel],
  );
  // Caballos de la organización, del sexo que corresponde (o sin sexo cargado: el
  // backend los admite) y que todavía no están en el plantel.
  const candidatos = (horses ?? [])
    .filter((h) => h.organization_id === orgId && (!h.sex || h.sex === sexoDe(kind)) && !enPlantel.has(h.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const horseEf = perfil ? perfil.horse.id : candidatos.some((h) => h.id === horseId) ? horseId : '';
  const esPadrillo = kind === 'padrillo';
  const precioNum = precio.trim() ? Number(precio.replace(',', '.')) : null;
  const precioOk = precioNum == null || (Number.isFinite(precioNum) && precioNum >= 0);
  const listo = !!horseEf && precioOk;
  const pending = guardar.isPending || actualizar.isPending;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    const datos = {
      kind,
      available_for_service: esPadrillo ? disponible : true,
      service_price: esPadrillo ? precioNum : null,
      service_currency: esPadrillo && precioNum != null ? moneda : null,
    };
    try {
      if (perfil) await actualizar.mutateAsync({ id: perfil.id, dto: datos });
      else await guardar.mutateAsync({ horse_id: horseEf, ...datos });
      toast.success(perfil ? 'Plantel actualizado' : 'Agregado al plantel');
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar'));
    }
  };

  const sacar = async () => {
    if (!perfil) return;
    const ok = await confirm({
      title: `¿Quitar a ${perfil.horse.name} del plantel?`,
      message: 'Sus servicios y partos no se borran.',
      confirmLabel: 'Quitar',
      danger: true,
    });
    if (!ok) return;
    try {
      await quitar.mutateAsync(perfil.id);
      toast.info(`${perfil.horse.name} salió del plantel`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo quitar'));
    }
  };

  return (
    <Sheet open onClose={onClose} title={perfil ? perfil.horse.name : 'Agregar al plantel'} size="md" formId="form-perfil"
      confirmLabel="Guardar" confirmDisabled={!listo} confirmLoading={pending}>
      <form id="form-perfil" onSubmit={enviar} className="space-y-5">
        <FormGroup header="Tipo">
          <div className="p-3">
            <Segmented<TipoPerfil> ariaLabel="Tipo" value={kind} onChange={(v) => { setKind(v); if (!perfil) setHorseId(''); }}
              options={TIPOS.filter((t) => !perfil || sexoDe(t) === sexoDe(perfil.kind)).map((t) => ({ value: t, label: TIPO_PERFIL_TEXTO[t] }))} />
          </div>
        </FormGroup>
        {!perfil && (
          <FormGroup footer={horses && candidatos.length === 0 ? `No hay ${esPadrillo ? 'machos' : 'hembras'} de la caballeriza fuera del plantel.` : undefined}>
            <FormRow label="Caballo" htmlFor="pf-caballo">
              <select id="pf-caballo" className="field-input text-right" value={horseEf} onChange={(e) => setHorseId(e.target.value)} required>
                <option value="">Elegir</option>
                {candidatos.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </FormRow>
          </FormGroup>
        )}
        {esPadrillo && (
          <FormGroup footer="El precio es informativo: no se cobra por la app.">
            <FormRow label="Disponible">
              <span className="flex w-full justify-end"><Switch checked={disponible} onChange={setDisponible} label="Disponible para servicios" /></span>
            </FormRow>
            <FormRow label="Precio" htmlFor="pf-precio">
              <input id="pf-precio" inputMode="decimal" className="field-input text-right tabular-nums" placeholder="Opcional" value={precio}
                onChange={(e) => setPrecio(e.target.value.replace(/[^\d.,]/g, ''))} aria-invalid={!precioOk} />
            </FormRow>
            <FormRow label="Moneda">
              <div className="ml-auto w-40 py-2"><Segmented<'USD' | 'ARS'> ariaLabel="Moneda" value={moneda} onChange={setMoneda}
                options={[{ value: 'USD', label: 'USD' }, { value: 'ARS', label: 'ARS' }]} /></div>
            </FormRow>
          </FormGroup>
        )}
        {perfil && (
          <GroupedList>
            <ListRow title="Quitar del plantel" destructive onClick={sacar} chevron={false} />
          </GroupedList>
        )}
        <Error msg={error} />
        <EnviarMovil label="Guardar" loading={pending} disabled={!listo} />
      </form>
    </Sheet>
  );
}

/* ─────────────────────────── Temporada ─────────────────────────── */

function nombreTemporada(desde: string, hasta: string) {
  const a = desde.slice(0, 4);
  const b = hasta.slice(0, 4);
  return a === b ? `Temporada ${a}` : `Temporada ${a}/${b.slice(2)}`;
}

export function TemporadaSheet({ onClose, orgId }: { onClose: () => void; orgId: string }) {
  const toast = useToast();
  const { data } = useTemporadas(orgId);
  const guardar = useGuardarTemporada(orgId);
  const borrar = useBorrarTemporada(orgId);
  const vigente = data?.vigente;

  const [desde, setDesde] = useState<string | null>(null);
  const [hasta, setHasta] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const d = desde ?? vigente?.desde ?? '';
  const h = hasta ?? vigente?.hasta ?? '';
  const listo = !!d && !!h && h > d;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    try {
      await guardar.mutateAsync({ name: nombreTemporada(d, h), start_date: d, end_date: h });
      toast.success('Temporada guardada');
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudo guardar la temporada'));
    }
  };

  return (
    <Sheet open onClose={onClose} title="Temporada" size="md" formId="form-temporada" confirmLabel="Guardar"
      confirmDisabled={!listo} confirmLoading={guardar.isPending}>
      <form id="form-temporada" onSubmit={enviar} className="space-y-5">
        <FormGroup footer={vigente?.por_defecto ? 'Sin cargar, vale del 1 de septiembre al 31 de enero.' : 'Guardar otras fechas reemplaza la temporada que se superpone.'}>
          <FormRow label="Desde" htmlFor="tmp-desde">
            <input id="tmp-desde" type="date" className="field-input text-right" value={d} onChange={(e) => setDesde(e.target.value)} required />
          </FormRow>
          <FormRow label="Hasta" htmlFor="tmp-hasta">
            <input id="tmp-hasta" type="date" className="field-input text-right" value={h} min={d} onChange={(e) => setHasta(e.target.value)} required />
          </FormRow>
        </FormGroup>
        {data && data.cargadas.length > 0 && (
          <GroupedList header="Cargadas">
            {data.cargadas.map((t) => (
              <ListRow key={t.id} title={t.name} subtitle={rango(t.start_date, t.end_date)} chevron={false}
                trailing={(
                  <button type="button" onClick={() => borrar.mutate(t.id)} disabled={borrar.isPending}
                    className="text-[15px] text-sys-red-text disabled:opacity-40">Borrar</button>
                )} />
            ))}
          </GroupedList>
        )}
        <Error msg={error} />
        <EnviarMovil label="Guardar" loading={guardar.isPending} disabled={!listo} />
      </form>
    </Sheet>
  );
}
