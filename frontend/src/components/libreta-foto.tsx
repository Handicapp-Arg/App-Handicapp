'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, ImageIcon, ScanText, AlertTriangle, RotateCcw } from 'lucide-react';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, IconTile, FormGroup, FormRow } from '@/components/nativo/list';
import {
  useEstadoIa, useLeerLibretaFoto, useConfirmarLibretaFoto, reducirFoto,
  nivelConfianza, mismoCaballo, TEXTO_CONFIANZA,
  type LecturaLibretaFoto, type RegistroPropuesto, type NivelConfianza,
} from '@/hooks/use-libreta-foto';
import { conVencimientoAutomatico, hoyISO } from '../../../packages/shared/src/sanidad';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import { useConfirm } from '@/lib/confirm-context';
import { getErrorMessage } from '@/lib/errors';

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md), versión web. Misma lógica que
 * la pantalla móvil `caballos/[id]/sanidad-foto`: la app propone, la persona
 * revisa, corrige o descarta cada registro, y recién al guardar se crean.
 */

const TIPOS: { value: RegistroPropuesto['type']; label: string }[] = [
  { value: 'vacuna', label: 'Vacuna' },
  { value: 'desparasitacion', label: 'Desparasitación' },
  { value: 'analisis', label: 'Análisis' },
  { value: 'tratamiento', label: 'Tratamiento' },
  { value: 'sanidad', label: 'Sanidad' },
];

const COLOR_CONFIANZA: Record<NivelConfianza, string> = {
  alta: 'var(--sys-green)', media: 'var(--sys-orange)', baja: 'var(--sys-red)',
};

interface Item {
  clave: string;
  registro: RegistroPropuesto;
  confianza: number;
  avisos: string[];
  descartado: boolean;
}

type Paso = 'elegir' | 'leyendo' | 'revision';

export function LibretaFotoSheet({ open, onClose, horseId, horseName }: {
  open: boolean;
  onClose: () => void;
  horseId: string;
  horseName: string;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const confirmarSalida = useConfirm();
  const { data: estado } = useEstadoIa(open);
  const leer = useLeerLibretaFoto(horseId);
  const confirmar = useConfirmarLibretaFoto(horseId);
  const camaraRef = useRef<HTMLInputElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);

  const [paso, setPaso] = useState<Paso>('elegir');
  const [foto, setFoto] = useState<Blob | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [lectura, setLectura] = useState<LecturaLibretaFoto | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');

  // Cada vez que se abre, arranca de cero.
  useEffect(() => {
    if (!open) return;
    setPaso('elegir'); setFoto(null); setLectura(null); setItems([]); setError('');
  }, [open]);
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);

  const incluidos = items.filter((i) => !i.descartado);
  const incompletos = incluidos.filter((i) => !i.registro.name.trim() || !i.registro.date);
  const puedeGuardar = paso === 'revision' && incluidos.length > 0 && incompletos.length === 0;
  const esVetAprobado = user?.role === 'veterinario' && user?.vet_license_status === 'approved';

  const elegido = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const reducida = await reducirFoto(file);
      setFoto(reducida);
      setVista(URL.createObjectURL(reducida));
      setPaso('leyendo');
      const r = await leer.mutateAsync(reducida);
      setLectura(r);
      setItems(r.propuestas.map((p, i) => ({ clave: String(i), ...p, descartado: false })));
      setPaso('revision');
    } catch (err) {
      setPaso('elegir');
      setError(getErrorMessage(err, 'No pudimos leer la foto. Probá de nuevo o cargalo a mano.'));
    }
  };

  const cambiar = (clave: string, cambio: Partial<RegistroPropuesto>) =>
    setItems((prev) => prev.map((i) => (i.clave === clave ? { ...i, registro: conVencimientoAutomatico(i.registro, cambio) } : i)));
  const alternar = (clave: string) =>
    setItems((prev) => prev.map((i) => (i.clave === clave ? { ...i, descartado: !i.descartado } : i)));

  const cerrar = async () => {
    if (paso === 'revision' && incluidos.length > 0 && !confirmar.isPending) {
      const ok = await confirmarSalida({
        title: '¿Descartar la lectura?',
        message: 'No se guardó ningún registro.',
        confirmLabel: 'Descartar',
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  };

  const guardar = async () => {
    if (!foto || !puedeGuardar) return;
    try {
      const registros = incluidos.map((i) => ({ ...i.registro, name: i.registro.name.trim() }));
      const r = await confirmar.mutateAsync({ foto, registros });
      const n = r.registros.length;
      toast.success(`${n} ${n === 1 ? 'registro cargado' : 'registros cargados'}${r.foto_guardada ? '' : ' (sin la foto)'}`);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'No se pudieron guardar los registros. Probá de nuevo.'));
    }
  };

  const avisoCaballo = lectura?.caballo_en_foto && !mismoCaballo(lectura.caballo_en_foto, horseName)
    ? `La foto dice "${lectura.caballo_en_foto}" y estás cargando a ${horseName}. Revisá que sea el caballo correcto.`
    : null;
  const avisosGenerales = [avisoCaballo, ...(lectura?.avisos ?? [])].filter(Boolean) as string[];

  return (
    <Sheet
      open={open}
      onClose={cerrar}
      title="Cargar desde foto"
      description={horseName}
      size="lg"
      onConfirm={paso === 'revision' && items.length > 0 ? guardar : undefined}
      confirmLabel="Guardar"
      confirmDisabled={!puedeGuardar}
      confirmLoading={confirmar.isPending}
      bodyClassName="space-y-6 px-4 pb-6 pt-2"
    >
      <input ref={camaraRef} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={(e) => { elegido(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={archivoRef} type="file" accept="image/jpeg,image/png,image/webp,image/*" className="hidden"
        onChange={(e) => { elegido(e.target.files?.[0]); e.target.value = ''; }} />

      {paso === 'elegir' && (
        <>
          <div className="flex flex-col items-center px-6 pt-4 text-center">
            <span className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-fill-2 text-label-2">
              <ScanText className="h-8 w-8" strokeWidth={1.8} />
            </span>
            <h3 className="mt-4 text-[20px] font-semibold leading-[25px] text-label">Sacale una foto a la libreta</h3>
            <p className="mt-1 max-w-sm text-[15px] leading-5 text-label-2">
              También sirve un certificado de vacuna o un análisis de AIE. Vas a revisar todo antes de guardar.
            </p>
          </div>
          <GroupedList
            footer={error
              ? <span className="text-sys-red-text">{error}</span>
              : estado?.restantes_hoy != null ? `Te quedan ${estado.restantes_hoy} fotos hoy.` : undefined}
          >
            <ListRow
              leading={<IconTile color="var(--sys-blue)" size={30}><Camera className="h-4 w-4" /></IconTile>}
              title="Sacar foto"
              onClick={() => camaraRef.current?.click()}
            />
            <ListRow
              leading={<IconTile color="var(--sys-gray)" size={30}><ImageIcon className="h-4 w-4" /></IconTile>}
              title="Elegir archivo"
              onClick={() => archivoRef.current?.click()}
            />
          </GroupedList>
          <p className="px-4 text-[13px] leading-[18px] text-label-2">
            La foto se envía a un servicio de inteligencia artificial para leerla. No se guarda nada hasta que confirmes.
          </p>
        </>
      )}

      {paso === 'leyendo' && (
        <div className="flex flex-col items-center py-6 text-center">
          {vista && <img src={vista} alt="Foto del documento" className="h-64 w-48 rounded-2xl bg-fill-2 object-cover" />}
          <span className="mt-6 h-6 w-6 animate-spin rounded-full border-2 border-label-3 border-t-transparent" aria-hidden />
          <p className="mt-3 text-[17px] font-semibold text-label">Leyendo la libreta…</p>
          <p className="text-[15px] text-label-2">Tarda unos segundos.</p>
        </div>
      )}

      {paso === 'revision' && (
        <>
          <div className="flex items-center gap-3.5 px-1">
            {vista && (
              <a href={vista} target="_blank" rel="noreferrer" className="shrink-0">
                <img src={vista} alt="Foto del documento" className="h-[72px] w-14 rounded-[10px] bg-fill-2 object-cover" />
              </a>
            )}
            <div className="min-w-0">
              <p className="text-[17px] font-semibold text-label">
                {items.length === 0 ? 'No encontramos registros' : `${items.length} ${items.length === 1 ? 'registro encontrado' : 'registros encontrados'}`}
              </p>
              <p className="text-[15px] text-label-2">Revisá cada uno. Podés corregirlo o descartarlo.</p>
            </div>
          </div>

          {avisosGenerales.length > 0 && (
            <GroupedList>
              {avisosGenerales.map((a) => (
                <ListRow
                  key={a}
                  leading={<AlertTriangle className="h-5 w-5 text-sys-orange-text" />}
                  title={<span className="whitespace-normal">{a}</span>}
                  chevron={false}
                />
              ))}
            </GroupedList>
          )}

          {items.length === 0 && (
            <div className="flex flex-col items-center text-center">
              <p className="text-[15px] text-label-2">Probá con una foto más cerca y con buena luz, o cargalo a mano.</p>
              <button type="button" className="btn-secondary mt-3 h-11 px-5" onClick={() => setPaso('elegir')}>Otra foto</button>
            </div>
          )}

          {items.map((it, n) => {
            const nivel = nivelConfianza(it.confianza);
            const cabecera = (
              <span className="flex items-center gap-2">
                <span className="font-semibold text-label">Registro {n + 1}</span>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: COLOR_CONFIANZA[nivel] }} aria-hidden />
                <span className="flex-1 truncate text-label-2">{TEXTO_CONFIANZA[nivel]} · {Math.round(it.confianza * 100)}%</span>
                <button type="button" onClick={() => alternar(it.clave)} className={`font-semibold ${it.descartado ? 'text-tint' : 'text-label-2'}`}>
                  {it.descartado ? 'Recuperar' : 'Descartar'}
                </button>
              </span>
            );
            if (it.descartado) {
              return (
                <GroupedList key={it.clave} header={cabecera}>
                  <ListRow
                    leading={<RotateCcw className="h-[18px] w-[18px] text-label-2" />}
                    title={<span className="text-label-2 line-through">{it.registro.name || 'Sin nombre'}</span>}
                    subtitle="Descartado: no se va a guardar"
                    onClick={() => alternar(it.clave)}
                    chevron={false}
                  />
                </GroupedList>
              );
            }
            const id = `lf-${it.clave}`;
            return (
              <FormGroup
                key={it.clave}
                header={cabecera}
                footer={it.avisos.length > 0 ? <span className="text-sys-orange-text">{it.avisos.join(' ')}</span> : undefined}
              >
                <FormRow label="Tipo" htmlFor={`${id}-tipo`}>
                  <select id={`${id}-tipo`} value={it.registro.type} onChange={(e) => cambiar(it.clave, { type: e.target.value as RegistroPropuesto['type'] })} className="field-input text-right">
                    {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </FormRow>
                <FormRow label="Nombre" htmlFor={`${id}-nombre`}>
                  <input id={`${id}-nombre`} type="text" value={it.registro.name} onChange={(e) => cambiar(it.clave, { name: e.target.value })} className="field-input text-right" placeholder="Influenza, AIE…" />
                </FormRow>
                <FormRow label={it.registro.date ? 'Fecha' : <span className="text-sys-orange-text">Fecha (falta)</span>} htmlFor={`${id}-fecha`}>
                  <input id={`${id}-fecha`} type="date" max={hoyISO()} value={it.registro.date} onChange={(e) => cambiar(it.clave, { date: e.target.value })} className="field-input text-right" />
                </FormRow>
                <FormRow label="Vence" htmlFor={`${id}-vence`}>
                  <input id={`${id}-vence`} type="date" value={it.registro.next_due ?? ''} onChange={(e) => cambiar(it.clave, { next_due: e.target.value || undefined })} className="field-input text-right" />
                </FormRow>
                <FormRow label="Laboratorio" htmlFor={`${id}-marca`}>
                  <input id={`${id}-marca`} type="text" value={it.registro.brand ?? ''} onChange={(e) => cambiar(it.clave, { brand: e.target.value || undefined })} className="field-input text-right" placeholder="Marca o laboratorio" />
                </FormRow>
                <FormRow label="Lote o serie" htmlFor={`${id}-lote`}>
                  <input id={`${id}-lote`} type="text" value={it.registro.batch ?? ''} onChange={(e) => cambiar(it.clave, { batch: e.target.value || undefined })} className="field-input text-right" placeholder="Opcional" />
                </FormRow>
                <FormRow label="Notas" htmlFor={`${id}-notas`} stacked>
                  <textarea id={`${id}-notas`} rows={2} value={it.registro.notes ?? ''} onChange={(e) => cambiar(it.clave, { notes: e.target.value || undefined })} className="field-input !min-h-0 resize-none" placeholder="Resultado, protocolo…" />
                </FormRow>
              </FormGroup>
            );
          })}

          {items.length > 0 && (
            <div className="space-y-3">
              <p className={`px-4 text-[13px] leading-[18px] ${error ? 'text-sys-red-text' : 'text-label-2'}`}>
                {error || (esVetAprobado
                  ? 'Quedan en la libreta firmados por vos, con tu matrícula. La foto queda en los documentos del caballo.'
                  : 'Quedan en la libreta como cargados por vos: no cuentan como firmados por un veterinario. La foto queda en los documentos del caballo.')}
              </p>
              {incompletos.length > 0 && (
                <p className="px-4 text-[13px] leading-[18px] text-sys-orange-text">Completá la fecha y el nombre de cada registro, o descartalo.</p>
              )}
              <div className="flex gap-3">
                <button type="button" className="btn-secondary h-[52px] flex-1 text-[17px]" onClick={() => setPaso('elegir')}>Otra foto</button>
                <button type="button" className="btn-primary h-[52px] flex-1 text-[17px]" disabled={!puedeGuardar || confirmar.isPending} onClick={guardar}>
                  {confirmar.isPending ? 'Guardando…' : `Guardar${incluidos.length ? ` (${incluidos.length})` : ''}`}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Sheet>
  );
}
