'use client';

import { hoyISO } from '../../../../../packages/shared/src/sanidad';
import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useHorses } from '@/hooks/use-horses';
import { useCreateEvent, useAllEvents, useCreateBulkEvent, useUpdateEvent, useDeleteEvent, cargaMedico, puedeModificarEvento, tiposQueCarga } from '@/hooks/use-events';
import { rolVeFinanzas } from '../../../../../packages/shared/src/permisos';
import { useAuth } from '@/lib/auth-context';
import { accionPrincipal } from '@/lib/navegacion';
import ImagePicker from '@/components/image-picker';
import EventCalendar from '@/components/event-calendar';
import ConfirmDialog from '@/components/confirm-dialog';
import { Filter as FilterIcon, Plus, Search as SearchIcon } from 'lucide-react';
import { EventsIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRow, Spinner } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented } from '@/components/nativo/controls';
import { IconTilde } from '@/components/nativo/icons';
import { TileCategoria, categoriaEvento, fechaCorta, fechaLarga, FotoCaballo } from '@/components/nativo/caballo';
import { cn } from '@/lib/cn';
import type { Event, Horse } from '@/types';
import { formatMoney } from '@/lib/currency';

/** Tipos que se pueden cargar desde acá (el resto solo se muestran). */
const TIPOS_CARGABLES = ['salud', 'entrenamiento', 'tarea', 'gasto', 'nota'] as const;
const typeOptions = TIPOS_CARGABLES.map((value) => ({ value, label: categoriaEvento(value).label }));

// Chips de filtro: lo que el rol ve. Jinete solo "entrenamiento", peón solo "tarea";
// los gastos, solo quien ve finanzas (al resto el servidor ni se los manda).
function visibleTypeOptions(role?: string) {
  if (role === 'jinete') return typeOptions.filter((t) => t.value === 'entrenamiento');
  if (role === 'peon') return typeOptions.filter((t) => t.value === 'tarea');
  return typeOptions.filter((t) => t.value !== 'gasto' || rolVeFinanzas(role ?? ''));
}

/** Categorías de gasto (las mismas que la ficha del caballo). */
const CATEGORIAS_GASTO = [
  { value: 'alimentacion', label: 'Alimentación' },
  { value: 'veterinario', label: 'Veterinario' },
  { value: 'herradero', label: 'Herradero' },
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
  { value: 'transporte', label: 'Transporte' },
  { value: 'otros', label: 'Otros' },
];

type ViewMode = 'calendar' | 'list';
type HorseLite = Pick<Horse, 'id' | 'name' | 'image_url' | 'owner_id' | 'tiene_veterinario' | 'puede_cargar_medico'>;

/** Minúsculas y sin acentos, para buscar "potrero" y encontrar "Potrero". */
function sinAcentos(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

/* ─── Piezas del formulario ─── */

/** Tipo como tiles de color (grilla de 3), igual que la hoja "Nuevo evento" del iPhone. */
function SelectorTipo({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: string) => void }) {
  if (options.length === 1) {
    return (
      <FormGroup header="Tipo">
        <ListRow leading={<TileCategoria type={options[0].value} size={30} />} title={options[0].label} />
      </FormGroup>
    );
  }
  return (
    <section>
      <h3 className="mb-2 pl-5 text-[15px] font-semibold leading-5 text-label">Tipo</h3>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo de evento">
        {options.map((t) => {
          const activo = value === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={activo}
              onClick={() => onChange(t.value)}
              className={cn(
                'flex h-[70px] flex-col items-center justify-center gap-1.5 rounded-[18px] bg-surface text-[13px] font-semibold text-label transition active:scale-[0.97]',
                activo && 'shadow-[inset_0_0_0_2px_var(--tint)]',
              )}
            >
              <TileCategoria type={t.value} size={30} />
              {t.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Caballos como avatares que se tildan (varios a la vez = carga masiva). */
function SelectorCaballos({ horses, selectedIds, onChange }: { horses: HorseLite[]; selectedIds: string[]; onChange: (ids: string[]) => void }) {
  const [search, setSearch] = useState('');
  const filtered = search ? horses.filter((h) => h.name.toLowerCase().includes(search.toLowerCase())) : horses;
  const toggle = (id: string) => onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  const todos = selectedIds.length === horses.length;

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between px-5">
        <h3 className="text-[15px] font-semibold leading-5 text-label">
          {selectedIds.length > 1 ? `Caballos · ${selectedIds.length}` : 'Caballo'}
        </h3>
        {horses.length > 1 && (
          <button type="button" onClick={() => onChange(todos ? [] : horses.map((h) => h.id))} className="text-[15px] text-tint">
            {todos ? 'Ninguno' : 'Todos'}
          </button>
        )}
      </div>
      {horses.length > 5 && (
        <div className="relative mb-2">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-label-3" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar caballo"
            aria-label="Buscar caballo"
            className="h-10 w-full rounded-[12px] bg-fill pl-10 pr-3 text-[17px] text-label outline-none placeholder:text-label-3"
          />
        </div>
      )}
      {filtered.length === 0 ? (
        <p className="px-5 py-3 text-[15px] text-label-2">Sin resultados</p>
      ) : (
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {filtered.map((h) => {
            const activo = selectedIds.includes(h.id);
            return (
              <button key={h.id} type="button" onClick={() => toggle(h.id)} aria-pressed={activo}
                className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
                <span className={cn('relative rounded-full p-[3px] transition', activo ? 'shadow-[inset_0_0_0_2px_var(--tint)]' : '')}>
                  <FotoCaballo url={h.image_url} name={h.name} className="h-14 w-14 rounded-full" iconSize={24} />
                  {activo && (
                    <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-grouped bg-tint text-white">
                      <IconTilde size={12} />
                    </span>
                  )}
                </span>
                <span className={cn('w-full truncate text-center text-[13px]', activo ? 'font-semibold text-label' : 'text-label-2')}>{h.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Descripción: área de texto arriba del grupo "Detalle". */
function CampoDescripcion({ id, value, onChange, placeholder }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="ml-4 border-b border-separator pr-4">
      <label htmlFor={id} className="sr-only">Descripción</label>
      <textarea id={id} required rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field-input" />
    </div>
  );
}

/* ─── Editar ─── */

function EditEventModal({ event, horse, onClose }: { event: Event; horse?: HorseLite; onClose: () => void }) {
  const { user } = useAuth();
  // El tipo actual siempre aparece; cambiarlo pide lo mismo que un alta (salud y gasto dependen del rol).
  const cargables = tiposQueCarga(typeOptions, user?.role, cargaMedico(user?.role, horse));
  const options = typeOptions.filter((o) => o.value === event.type || cargables.some((c) => c.value === o.value));
  const updateEvent = useUpdateEvent();
  const [type, setType] = useState(event.type as string);
  const [description, setDescription] = useState(event.description);
  const [date, setDate] = useState(event.date);
  const [amount, setAmount] = useState(event.amount != null ? String(event.amount) : '');
  const [currency, setCurrency] = useState<'ARS' | 'USD'>(event.currency ?? 'ARS');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateEvent.mutateAsync({
      id: event.id,
      type,
      description,
      date,
      currency,
      amount: type === 'gasto' && amount ? amount : undefined,
    });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title="Editar evento" size="lg" formId="form-editar-evento" confirmLabel="Guardar cambios"
      confirmLoading={updateEvent.isPending} bodyClassName="space-y-5 px-4 pb-6 pt-2 sm:px-5">
      <form id="form-editar-evento" onSubmit={handleSubmit} className="space-y-5">
        <SelectorTipo options={options} value={type} onChange={setType} />
        <FormGroup header="Detalle" footer={updateEvent.isError ? <span className="text-sys-red-text">No se pudo guardar. Intentá de nuevo.</span> : undefined}>
          <CampoDescripcion id="editar-desc" value={description} onChange={setDescription} />
          <FormRow label="Fecha" htmlFor="editar-fecha">
            <input id="editar-fecha" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field-input text-right" />
          </FormRow>
          {type === 'gasto' && (
            <>
              <FormRow label="Moneda">
                <Segmented ariaLabel="Moneda" value={currency} onChange={setCurrency} className="ml-auto w-[132px]"
                  options={[{ value: 'ARS', label: 'ARS' }, { value: 'USD', label: 'USD' }]} />
              </FormRow>
              <FormRow label="Monto" htmlFor="editar-monto">
                <input id="editar-monto" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
                  placeholder="0" className="field-input text-right font-semibold" />
              </FormRow>
            </>
          )}
        </FormGroup>
      </form>
    </Sheet>
  );
}

/* ─── Cargar ─── */

function CreateEventModal({ horses, onClose, initialHorseId, initialType }: { horses: HorseLite[]; onClose: () => void; initialHorseId?: string; initialType?: string }) {
  const { user } = useAuth();
  // Salud: solo en los caballos donde este usuario carga el historial médico
  // (el propietario, solo si no tienen veterinario asignado; el encargado, en ninguno).
  const cargaSaludEn = useCallback((h: HorseLite) => cargaMedico(user?.role, h), [user?.role]);
  const options = tiposQueCarga(typeOptions, user?.role, horses.some(cargaSaludEn));
  const elegiblesPara = (t: string) => (t === 'salud' ? horses.filter(cargaSaludEn) : horses);
  const [type, setType] = useState(() =>
    initialType && options.some((o) => o.value === initialType) ? initialType : options[0]?.value ?? 'nota',
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    const elegibles = elegiblesPara(type);
    return initialHorseId && elegibles.some((h) => h.id === initialHorseId)
      ? [initialHorseId]
      : elegibles.length === 1 ? [elegibles[0].id] : [];
  });
  const elegibles = elegiblesPara(type);
  const cambiarTipo = (t: string) => {
    setType(t);
    // Al pasar a Salud se sueltan los caballos donde no puede cargarla.
    const ids = new Set(elegiblesPara(t).map((h) => h.id));
    setSelectedIds((sel) => sel.filter((id) => ids.has(id)));
  };
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => hoyISO());
  const [eventTime, setEventTime] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'ARS' | 'USD'>('ARS');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);

  const isSingle = selectedIds.length === 1;
  const createSingle = useCreateEvent(selectedIds[0] ?? '');
  const createBulk = useCreateBulkEvent();
  const isPending = isSingle ? createSingle.isPending : createBulk.isPending;
  const isError = isSingle ? createSingle.isError : createBulk.isError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIds.length) return;
    const esGasto = type === 'gasto';
    // Monto, moneda y categoría solo viajan en un gasto (en la carga masiva, el monto es por caballo).
    const plata = {
      amount: esGasto && amount ? amount : undefined,
      currency: esGasto ? currency : undefined,
      expense_category: esGasto && expenseCategory ? expenseCategory : undefined,
      event_time: eventTime || undefined,
    };

    if (isSingle) {
      await createSingle.mutateAsync({ type, description, date, horse_id: selectedIds[0], photos, ...plata });
    } else {
      await createBulk.mutateAsync({ type, description, date, horse_ids: selectedIds, ...plata });
    }
    onClose();
  };

  const titulo = selectedIds.length > 1 ? `${selectedIds.length} eventos` : 'Nuevo evento';

  return (
    <Sheet open onClose={onClose} title={titulo} size="lg" formId="form-nuevo-evento"
      confirmLabel={selectedIds.length > 1 ? `Crear ${selectedIds.length} eventos` : 'Crear evento'}
      confirmDisabled={!selectedIds.length} confirmLoading={isPending} bodyClassName="px-4 pb-6 pt-2 sm:px-5">
      <form id="form-nuevo-evento" onSubmit={handleSubmit} className="space-y-5">
        <SelectorTipo options={options} value={type} onChange={cambiarTipo} />
        <SelectorCaballos horses={elegibles} selectedIds={selectedIds} onChange={setSelectedIds} />
        {elegibles.length < horses.length && (
          <p className="-mt-2 px-5 text-[13px] text-label-2">
            No aparecen los caballos con veterinario asignado: su historial médico lo carga el veterinario.
          </p>
        )}

        <FormGroup header="Detalle" footer={isError ? <span className="text-sys-red-text">No se pudo crear el evento. Intentá de nuevo.</span> : undefined}>
          <CampoDescripcion id="nuevo-desc" value={description} onChange={setDescription} placeholder="Qué pasó" />
          <FormRow label="Fecha" htmlFor="nuevo-fecha">
            <input id="nuevo-fecha" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field-input text-right" />
          </FormRow>
          <FormRow label="Hora" htmlFor="nuevo-hora">
            <input id="nuevo-hora" type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} className="field-input text-right" />
          </FormRow>
          {type === 'gasto' && (
            <>
              <FormRow label="Moneda">
                <Segmented ariaLabel="Moneda" value={currency} onChange={setCurrency} className="ml-auto w-[132px]"
                  options={[{ value: 'ARS', label: 'ARS' }, { value: 'USD', label: 'USD' }]} />
              </FormRow>
              <FormRow label={isSingle ? 'Monto' : 'Monto por caballo'} htmlFor="nuevo-monto">
                <input id="nuevo-monto" type="number" inputMode="decimal" required min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
                  placeholder="0" className="field-input text-right font-semibold" />
              </FormRow>
              <FormRow label="Categoría" htmlFor="nuevo-categoria">
                <select id="nuevo-categoria" value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)} className="field-input text-right">
                  <option value="">Sin categoría</option>
                  {CATEGORIAS_GASTO.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </FormRow>
            </>
          )}
        </FormGroup>

        {/* Fotos: solo con un caballo (la carga masiva no las acepta) */}
        {isSingle && (
          <section className="rounded-[26px] bg-surface p-4">
            <ImagePicker files={photos} onChange={setPhotos} label="Fotos (opcional)" />
          </section>
        )}

        {!selectedIds.length && (
          <p className="px-5 text-[13px] text-label-2">Elegí al menos un caballo.</p>
        )}
      </form>
    </Sheet>
  );
}

/* ─── Detalle ─── */

function DetalleEvento({ event, onClose, onEdit, onDelete }: {
  event: Event;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const cat = categoriaEvento(event.type);
  return (
    <Sheet open onClose={onClose} title={cat.label} size="md" bodyClassName="space-y-5 px-4 pb-6 pt-2 sm:px-5"
      footer={(onEdit || onDelete) ? (
        <>
          {onDelete && <button type="button" onClick={onDelete} className="btn-secondary text-sys-red-text">Eliminar</button>}
          {onEdit && <button type="button" onClick={onEdit} className="btn-primary">Editar</button>}
        </>
      ) : undefined}>
      <div className="flex items-start gap-3 rounded-[26px] bg-surface p-4">
        <TileCategoria type={event.type} />
        <p className="min-w-0 flex-1 whitespace-pre-line text-[17px] leading-[22px] text-label">{event.description}</p>
      </div>
      <GroupedList>
        {event.horse && (
          <ListRow
            href={`/caballos/${event.horse_id}`}
            leading={<FotoCaballo url={event.horse.image_url} name={event.horse.name} className="h-[30px] w-[30px] rounded-full" iconSize={16} />}
            title="Caballo"
            value={event.horse.name}
          />
        )}
        <ListRow title="Fecha" value={fechaLarga(event.date)} />
        {event.amount != null && <ListRow title="Monto" value={<span className="font-semibold text-label">{formatMoney(Number(event.amount), event.currency)}</span>} />}
      </GroupedList>
      {event.photos && event.photos.length > 0 && (
        <section>
          <h3 className="mb-2 pl-5 text-[15px] font-semibold leading-5 text-label">Fotos</h3>
          <div className="grid grid-cols-3 gap-2">
            {event.photos.map((photo) =>
              photo.file_type === 'pdf' ? (
                <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer"
                  className="flex aspect-square flex-col items-center justify-center gap-1 rounded-[18px] bg-surface text-[15px] font-semibold text-tint">
                  PDF
                </a>
              ) : (
                <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[18px] bg-fill">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photo.url} alt="Foto del evento" className="aspect-square w-full object-cover transition hover:opacity-85" />
                </a>
              ),
            )}
          </div>
        </section>
      )}
    </Sheet>
  );
}

/* ─── Fila de la lista ─── */

function FilaEvento({ event, onOpen }: { event: Event; onOpen: () => void }) {
  const cat = categoriaEvento(event.type);
  const sub = [cat.label, event.horse?.name, event.photos?.length ? `${event.photos.length} ${event.photos.length === 1 ? 'foto' : 'fotos'}` : null]
    .filter(Boolean).join(' · ');
  return (
    <li className="group/row">
      <button type="button" onClick={onOpen}
        className="flex w-full items-center gap-3 pl-4 text-left transition hover:bg-[rgba(118,118,128,0.06)] active:bg-fill">
        <span className="flex shrink-0 items-center py-3"><TileCategoria type={event.type} /></span>
        <span className="flex min-w-0 flex-1 items-center gap-3 self-stretch border-b border-separator py-[11px] pr-4 group-last/row:border-b-0">
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[17px] leading-[22px] text-label">{event.description}</span>
            <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-label-2">{sub}</span>
          </span>
          <span className="shrink-0 text-right">
            {event.amount != null && (
              <span className="block text-[17px] font-semibold leading-[22px] tabular-nums text-label">{formatMoney(Number(event.amount), event.currency)}</span>
            )}
            <span className={cn('block tabular-nums', event.amount != null ? 'text-[13px] leading-[18px] text-label-2' : 'text-[15px] text-label-2')}>
              {fechaCorta(event.date)}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}

function ChipFiltro({ activo, onClick, color, children }: { activo: boolean; onClick: () => void; color?: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={activo}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold transition',
        activo ? 'bg-tint text-white' : 'bg-surface text-label hover:bg-fill',
      )}>
      {color && !activo && <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      {children}
    </button>
  );
}

/**
 * El "+" de la barra de pestañas abre la carga desde cualquier pantalla con
 * /eventos?nuevo=1 (y &caballo=<id> desde la ficha, &tipo=<tipo> para arrancar
 * con un tipo, p. ej. el jinete). /eventos?event=<id> (desde Avisos) abre el
 * detalle. Se limpia la URL al abrir.
 */
function AbrirCargaDesdeUrl({ onAbrir, onEvento }: { onAbrir: (horseId?: string, tipo?: string) => void; onEvento: (id: string) => void }) {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    if (params.get('nuevo') === '1') {
      onAbrir(params.get('caballo') ?? undefined, params.get('tipo') ?? undefined);
      router.replace('/eventos');
    } else if (params.get('event')) {
      onEvento(params.get('event')!);
      router.replace('/eventos');
    }
  }, [params, router, onAbrir, onEvento]);
  return null;
}

export default function EventosPage() {
  const { can, user } = useAuth();
  const filterTypeOptions = visibleTypeOptions(user?.role);
  const { data: horses, isLoading: loadingHorses } = useHorses();
  const [view, setView] = useState<ViewMode>('list');
  const [filterHorseId, setFilterHorseId] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [showFiltros, setShowFiltros] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [createHorseId, setCreateHorseId] = useState<string | undefined>();
  const [createType, setCreateType] = useState<string | undefined>();
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const deleteEvent = useDeleteEvent();
  const abrirCarga = useCallback((horseId?: string, tipo?: string) => {
    setCreateHorseId(horseId); setCreateType(tipo); setShowCreate(true);
  }, [setCreateHorseId, setCreateType, setShowCreate]);
  const abrirEvento = useCallback((id: string) => setDetalleId(id), [setDetalleId]);

  const activeFilters = {
    type: filterType || undefined,
    date_from: filterDateFrom || undefined,
    date_to: filterDateTo || undefined,
    horse_id: filterHorseId || undefined,
  };
  const hasFilters = !!(filterType || filterDateFrom || filterDateTo || filterHorseId);
  const nFiltrosHoja = [filterHorseId, filterDateFrom, filterDateTo].filter(Boolean).length;
  const limpiarFiltros = () => { setFilterHorseId(''); setFilterType(''); setFilterDateFrom(''); setFilterDateTo(''); setTexto(''); };

  const { data: allEvents, isLoading, isError: errorAll, refetch: refetchAll } = useAllEvents(activeFilters);
  // Buscador de texto: filtra en el cliente lo que ya está cargado (descripción,
  // caballo y tipo), sin acentos ni mayúsculas.
  const [texto, setTexto] = useState('');
  const displayEvents = useMemo(() => {
    const q = sinAcentos(texto.trim());
    if (!q || !allEvents) return allEvents;
    return allEvents.filter((ev) =>
      sinAcentos(`${ev.description ?? ''} ${ev.horse?.name ?? ''} ${ev.type}`).includes(q));
  }, [allEvents, texto]);

  // Agrupado por mes (más nuevo primero, como llega del backend).
  const meses = useMemo(() => {
    const anioActual = new Date().getFullYear();
    const out: { key: string; label: string; items: Event[] }[] = [];
    for (const ev of displayEvents ?? []) {
      const key = ev.date.slice(0, 7);
      const last = out[out.length - 1];
      if (last?.key === key) { last.items.push(ev); continue; }
      const [y, m] = key.split('-').map(Number);
      out.push({ key, label: `${MESES[m - 1] ?? key}${y !== anioActual ? ` ${y}` : ''}`, items: [ev] });
    }
    return out;
  }, [displayEvents]);

  const detalle = detalleId ? displayEvents?.find((e) => e.id === detalleId) ?? null : null;
  // Los permisos por caballo (`tiene_veterinario`, `puede_cargar_medico`) vienen en el listado de caballos.
  const caballoDe = (ev: Event): HorseLite | undefined => horses?.find((h) => h.id === ev.horse_id) ?? ev.horse;
  // Editar o borrar: salud sigue la regla médica (lo suyo, o el dueño sin veterinario); gasto, solo quien ve finanzas.
  const modificaDetalle = !!detalle && puedeModificarEvento(user, caballoDe(detalle), detalle);
  const veGastos = rolVeFinanzas(user?.role ?? '');
  // Sin ningún tipo cargable (p. ej. todavía sin caballos donde cargar) no hay botón.
  const puedeCrear = can('events', 'create')
    && tiposQueCarga(typeOptions, user?.role, (horses ?? []).some((h) => cargaMedico(user?.role, h))).length > 0;
  // En el celular el "+" de la barra de pestañas ya carga; si el rol no lo tiene, el botón queda visible.
  const tieneMasEnBarra = !!accionPrincipal(user?.role);

  const nCaballos = new Set((displayEvents ?? []).map((e) => e.horse_id)).size;
  const subtitulo = displayEvents?.length
    ? `${displayEvents.length} ${displayEvents.length === 1 ? 'evento' : 'eventos'} · ${nCaballos} ${nCaballos === 1 ? 'caballo' : 'caballos'}`
    : undefined;

  const resumenFiltros = [
    filterHorseId ? horses?.find((h) => h.id === filterHorseId)?.name : null,
    filterDateFrom ? `desde ${fechaCorta(filterDateFrom)}` : null,
    filterDateTo ? `hasta ${fechaCorta(filterDateTo)}` : null,
  ].filter(Boolean).join(' · ');

  if (loadingHorses) return (
    <div className="min-w-0 space-y-5">
      <PageHeader title="Eventos" />
      <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <SkeletonRow key={i} />)}</div>
    </div>
  );

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader
        title="Eventos"
        subtitle={subtitulo}
        action={puedeCrear ? (
          <Button size="sm" className={tieneMasEnBarra ? 'hidden md:inline-flex' : undefined} iconLeft={<Plus className="h-4 w-4" />} onClick={() => abrirCarga()}>
            Nuevo evento
          </Button>
        ) : undefined}
      />

      {/* Vista + filtros */}
      <div className="flex items-center gap-2">
        <Segmented<ViewMode>
          ariaLabel="Vista de eventos"
          value={view}
          onChange={setView}
          className="flex-1 sm:max-w-[280px]"
          options={[{ value: 'list', label: 'Lista' }, { value: 'calendar', label: 'Calendario' }]}
        />
        <button type="button" onClick={() => setShowFiltros(true)} aria-label="Filtrar por caballo y fecha"
          className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold transition',
            nFiltrosHoja ? 'bg-tint-soft text-tint' : 'bg-fill text-label hover:bg-fill-2')}>
          <FilterIcon className="h-4 w-4" aria-hidden />
          Filtros{nFiltrosHoja ? ` · ${nFiltrosHoja}` : ''}
        </button>
      </div>

      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-label-3" aria-hidden />
        <input
          type="search"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Buscar en eventos"
          aria-label="Buscar en eventos"
          className="h-10 w-full rounded-[12px] bg-fill pl-10 pr-3 text-[17px] text-label outline-none placeholder:text-label-3 sm:max-w-[420px]"
        />
      </div>

      {filterTypeOptions.length > 1 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="Filtrar por tipo">
          <ChipFiltro activo={!filterType} onClick={() => setFilterType('')}>Todos</ChipFiltro>
          {filterTypeOptions.map((t) => (
            <ChipFiltro key={t.value} activo={filterType === t.value} color={categoriaEvento(t.value).color} onClick={() => setFilterType(filterType === t.value ? '' : t.value)}>
              {t.label}
            </ChipFiltro>
          ))}
        </div>
      )}

      {resumenFiltros && (
        <p className="flex items-center gap-2 px-1 text-[15px] text-label-2">
          <span className="min-w-0 truncate">{resumenFiltros}</span>
          <button type="button" onClick={limpiarFiltros} className="shrink-0 text-tint">Limpiar</button>
        </p>
      )}

      {/* Vista calendario */}
      {view === 'calendar' && (
        isLoading
          ? <div className="flex justify-center py-12"><Spinner size="md" /></div>
          : errorAll
            ? <ErrorState onRetry={() => refetchAll()} />
            : <EventCalendar events={displayEvents || []} onSelectEvent={(ev) => setDetalleId(ev.id)} />
      )}

      {/* Vista lista */}
      {view === 'list' && (
        isLoading ? (
          <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <SkeletonRow key={i} />)}</div>
        ) : errorAll ? (
          <ErrorState onRetry={() => refetchAll()} />
        ) : !displayEvents?.length ? (
          <EmptyState
            icon={hasFilters || texto ? FilterIcon : EventsIllustration}
            illustration={!hasFilters && !texto}
            title={texto && allEvents?.length ? `Nada coincide con “${texto}”` : hasFilters ? 'Sin eventos con esos filtros' : 'Todavía no hay eventos'}
            message={hasFilters || texto ? 'Probá con otra búsqueda o limpiá los filtros.' : (veGastos ? 'Salud, entrenamiento, gastos y notas van a aparecer acá.' : 'Salud, entrenamiento, tareas y notas van a aparecer acá.')}
            action={
              !hasFilters && !texto && puedeCrear
                ? { label: 'Agregar evento', onClick: () => abrirCarga() }
                : hasFilters || texto
                  ? { label: 'Limpiar filtros', onClick: limpiarFiltros }
                  : undefined
            }
          />
        ) : (
          <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
            {meses.map((mes) => (
              <GroupedList
                key={mes.key}
                header={mes.label}
                headerAction={<span className="text-[15px] text-label-2">{mes.items.length === 1 ? '1 evento' : `${mes.items.length} eventos`}</span>}
              >
                {mes.items.map((event) => (
                  <FilaEvento key={event.id} event={event} onOpen={() => setDetalleId(event.id)} />
                ))}
              </GroupedList>
            ))}
          </div>
        )
      )}

      {/* Filtros: caballo y rango de fechas */}
      <Sheet open={showFiltros} onClose={() => setShowFiltros(false)} title="Filtros" size="sm" onConfirm={() => setShowFiltros(false)} confirmLabel="Listo"
        bodyClassName="space-y-4 px-4 pb-6 pt-2 sm:px-5">
        <FormGroup>
          <FormRow label="Caballo" htmlFor="filtro-caballo">
            <select id="filtro-caballo" value={filterHorseId} onChange={(e) => setFilterHorseId(e.target.value)} className="field-input text-right">
              <option value="">Todos</option>
              {horses?.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </FormRow>
          <FormRow label="Desde" htmlFor="filtro-desde">
            <input id="filtro-desde" type="date" value={filterDateFrom} onChange={(e) => setFilterDateFrom(e.target.value)} className="field-input text-right" />
          </FormRow>
          <FormRow label="Hasta" htmlFor="filtro-hasta">
            <input id="filtro-hasta" type="date" value={filterDateTo} onChange={(e) => setFilterDateTo(e.target.value)} className="field-input text-right" />
          </FormRow>
        </FormGroup>
        {hasFilters && (
          <GroupedList>
            <ListRow title="Limpiar filtros" tint onClick={() => { limpiarFiltros(); setShowFiltros(false); }} />
          </GroupedList>
        )}
      </Sheet>

      {/* Cargar */}
      <Suspense fallback={null}>
        <AbrirCargaDesdeUrl onAbrir={abrirCarga} onEvento={abrirEvento} />
      </Suspense>
      {showCreate && horses && (
        <CreateEventModal
          horses={horses}
          initialHorseId={createHorseId}
          initialType={createType}
          onClose={() => { setShowCreate(false); setCreateHorseId(undefined); setCreateType(undefined); }}
        />
      )}

      {/* Detalle */}
      {detalle && !editingEvent && !deletingEventId && (
        <DetalleEvento
          event={detalle}
          onClose={() => setDetalleId(null)}
          onEdit={can('events', 'update') && modificaDetalle ? () => setEditingEvent(detalle) : undefined}
          onDelete={can('events', 'delete') && modificaDetalle ? () => setDeletingEventId(detalle.id) : undefined}
        />
      )}

      {/* Editar */}
      {editingEvent && (
        <EditEventModal event={editingEvent} horse={caballoDe(editingEvent)} onClose={() => setEditingEvent(null)} />
      )}

      {/* Confirmar eliminar */}
      {deletingEventId && (
        <ConfirmDialog
          title="¿Eliminar evento?"
          message="Se eliminará el evento. Esta acción no se puede deshacer."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => {
            await deleteEvent.mutateAsync(deletingEventId);
            setDeletingEventId(null);
            setDetalleId(null);
          }}
          onCancel={() => setDeletingEventId(null)}
        />
      )}
    </div>
  );
}
