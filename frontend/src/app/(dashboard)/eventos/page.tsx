'use client';

import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { createPortal } from 'react-dom';
import { useHorses } from '@/hooks/use-horses';
import { useCreateEvent, useAllEvents, useCreateBulkEvent, useUpdateEvent, useDeleteEvent } from '@/hooks/use-events';
import { useAuth } from '@/lib/auth-context';
import ImagePicker from '@/components/image-picker';
import EventCalendar from '@/components/event-calendar';
import ConfirmDialog from '@/components/confirm-dialog';
import { CalendarDays, Filter as FilterIcon, List as ListIcon, Plus } from 'lucide-react';
import { EventsIllustration } from '@/components/illustrations';
import { PageHeader } from '@/components/ui/page-header';
import { SkeletonRow, Spinner } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Button } from '@/components/ui/button';
import { Container } from '@/components/ui/container';
import type { Event } from '@/types';
import { formatMoney } from '@/lib/currency';


const typeOptions = [
  { value: 'salud', label: 'Salud', color: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30', dot: 'bg-red-500' },
  { value: 'entrenamiento', label: 'Entrenamiento', color: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-500/15 dark:text-yellow-300 dark:border-yellow-500/30', dot: 'bg-yellow-500' },
  { value: 'tarea', label: 'Tarea', color: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30', dot: 'bg-teal-500' },
  { value: 'gasto', label: 'Gasto', color: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30', dot: 'bg-purple-500' },
  { value: 'nota', label: 'Nota', color: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-gray-500/15 dark:text-gray-300 dark:border-gray-500/30', dot: 'bg-gray-400' },
];

const typeBadge: Record<string, string> = {
  salud: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  entrenamiento: 'bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-300',
  tarea: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  gasto: 'bg-purple-50 text-purple-700 dark:bg-purple-500/15 dark:text-purple-300',
  nota: 'bg-gray-100 text-gray-700 dark:bg-gray-500/15 dark:text-gray-300',
  carrera: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  aviso: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
};

// Etiquetas para TODOS los tipos canónicos (no todos son creables desde acá,
// pero un evento de cualquier tipo debe mostrar su badge/label correcto).
const typeLabels: Record<string, string> = {
  salud: 'Salud',
  entrenamiento: 'Entrenamiento',
  tarea: 'Tarea',
  gasto: 'Gasto',
  nota: 'Nota',
  carrera: 'Carrera',
  aviso: 'Aviso',
};

// Gating por rol en la UI: jinete solo ve "entrenamiento", peón solo "tarea".
function visibleTypeOptions(role?: string) {
  if (role === 'jinete') return typeOptions.filter((t) => t.value === 'entrenamiento');
  if (role === 'peon') return typeOptions.filter((t) => t.value === 'tarea');
  return typeOptions;
}

function defaultTypeForRole(role?: string) {
  if (role === 'jinete') return 'entrenamiento';
  if (role === 'peon') return 'tarea';
  return 'salud';
}

type ViewMode = 'calendar' | 'list';

function HorseSelector({
  horses,
  selectedIds,
  onChange,
}: {
  horses: { id: string; name: string }[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const filtered = search
    ? horses.filter((h) => h.name.toLowerCase().includes(search.toLowerCase()))
    : horses;

  const toggle = (id: string) => {
    onChange(
      selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id],
    );
  };

  const toggleAll = () => {
    onChange(selectedIds.length === horses.length ? [] : horses.map((h) => h.id));
  };

  const summary =
    selectedIds.length === 0
      ? 'Seleccionar caballos'
      : selectedIds.length === 1
        ? horses.find((h) => h.id === selectedIds[0])?.name ?? '1 caballo'
        : selectedIds.length === horses.length
          ? 'Todos los caballos'
          : `${selectedIds.length} caballos seleccionados`;

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-gray-700">Caballos</label>
      <div ref={ref} className="relative">
        {/* Trigger */}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-between rounded-lg border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm transition hover:bg-gray-100 cursor-pointer"
        >
          <span className={selectedIds.length === 0 ? 'text-gray-400' : 'text-gray-900'}>
            {summary}
          </span>
          <svg
            className={`h-4 w-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`}
            fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
          </svg>
        </button>

        {/* Dropdown */}
        {open && (
          <div className="absolute left-0 right-0 z-20 mt-1 rounded-lg border border-gray-200 bg-[var(--surface-card)] shadow-lg">
            {/* Buscador + seleccionar todos */}
            <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2">
              {horses.length > 5 && (
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar..."
                  className="flex-1 rounded-md border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm focus:border-gray-400 focus:bg-[var(--surface-card)] focus:outline-none"
                  autoFocus
                />
              )}
              {horses.length > 1 && (
                <button
                  type="button"
                  onClick={toggleAll}
                  className="shrink-0 text-xs font-medium cursor-pointer transition whitespace-nowrap"
                  style={{ color: 'var(--color-primary)' }}
                >
                  {selectedIds.length === horses.length ? 'Ninguno' : 'Todos'}
                </button>
              )}
            </div>

            {/* Lista */}
            <div className="max-h-48 overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="px-4 py-3 text-sm text-gray-400">Sin resultados</p>
              ) : (
                filtered.map((h) => (
                  <label
                    key={h.id}
                    className="flex items-center gap-3 px-4 py-2 cursor-pointer hover:bg-gray-50 transition"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(h.id)}
                      onChange={() => toggle(h.id)}
                      className="h-4 w-4 rounded border-gray-300 accent-[var(--color-primary)]"
                    />
                    <span className="text-sm text-gray-900">{h.name}</span>
                  </label>
                ))
              )}
            </div>
          </div>
        )}

        {/* Pills de seleccionados (max 3 visibles) */}
        {selectedIds.length > 0 && selectedIds.length <= 3 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {selectedIds.map((id) => {
              const name = horses.find((h) => h.id === id)?.name ?? '';
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700"
                >
                  {name}
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    className="text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function EditEventModal({ event, onClose }: { event: Event; onClose: () => void }) {
  const { user } = useAuth();
  const options = visibleTypeOptions(user?.role);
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

  const formContent = (
    <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Tipo</label>
        <div className="grid grid-cols-2 gap-2">
          {options.map((t) => (
            <button key={t.value} type="button" onClick={() => setType(t.value)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                type === t.value ? 'border-gray-900 bg-gray-900 text-white font-semibold dark:border-white/25 dark:bg-white/15' : 'border-[var(--surface-card-border)] text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${t.dot}`} />
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Fecha</label>
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
        />
      </div>
      {type === 'gasto' && (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Monto</label>
          <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-white/5">
            <button type="button" onClick={() => setCurrency('ARS')}
              className={currency === 'ARS'
                ? 'flex-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-gray-900 shadow-sm dark:bg-white/10'
                : 'flex-1 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-700'}
            >
              $ ARS
            </button>
            <button type="button" onClick={() => setCurrency('USD')}
              className={currency === 'USD'
                ? 'flex-1 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-gray-900 shadow-sm dark:bg-white/10'
                : 'flex-1 rounded-lg px-3 py-1.5 text-sm font-medium text-gray-500 hover:text-gray-700'}
            >
              USD
            </button>
          </div>
          <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>
      )}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Descripción</label>
        <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm resize-none focus:border-[var(--color-primary)] focus:outline-none"
        />
      </div>
      {updateEvent.isError && <p className="text-xs text-red-600">Error al guardar. Intentá de nuevo.</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={onClose}
          className="flex-1 rounded-lg border border-gray-200 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer"
        >
          Cancelar
        </button>
        <button type="submit" disabled={updateEvent.isPending}
          className="flex-1 rounded-lg bg-clay-500 py-2.5 text-sm font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer"
        >
          {updateEvent.isPending ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );

  const modal = (
    <>
      <div className="fixed inset-0 z-[999] flex flex-col bg-[var(--surface-card)] sm:hidden">
        <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">Editar evento</h2>
          <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{formContent}</div>
      </div>
      <div className="hidden sm:flex fixed inset-0 z-[998] items-center justify-center p-4 bg-[var(--overlay)] backdrop-blur-sm">
        <div className="w-full max-w-lg rounded-2xl bg-[var(--surface-card)] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-6 py-4">
            <h2 className="text-base font-semibold text-gray-900">Editar evento</h2>
            <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="overflow-y-auto flex-1">{formContent}</div>
        </div>
      </div>
    </>
  );

  return createPortal(modal, document.body);
}

function CreateEventModal({ horses, onClose, initialHorseId }: { horses: { id: string; name: string }[]; onClose: () => void; initialHorseId?: string }) {
  const { user } = useAuth();
  const options = visibleTypeOptions(user?.role);
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialHorseId && horses.some((h) => h.id === initialHorseId)
      ? [initialHorseId]
      : horses.length === 1 ? [horses[0].id] : [],
  );
  const [type, setType] = useState(() => defaultTypeForRole(user?.role));
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [amount, setAmount] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);

  const isSingle = selectedIds.length === 1;
  const createSingle = useCreateEvent(selectedIds[0] ?? '');
  const createBulk = useCreateBulkEvent();
  const isPending = isSingle ? createSingle.isPending : createBulk.isPending;
  const isError = isSingle ? createSingle.isError : createBulk.isError;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIds.length) return;
    const amountValue = type === 'gasto' && amount ? amount : undefined;

    if (isSingle) {
      await createSingle.mutateAsync({
        type, description, date, horse_id: selectedIds[0], photos,
        amount: amountValue,
      });
    } else {
      await createBulk.mutateAsync({
        type, description, date, horse_ids: selectedIds,
        amount: amountValue,
      });
    }
    onClose();
  };

  const submitLabel = isPending
    ? 'Creando...'
    : selectedIds.length <= 1
      ? 'Crear evento'
      : `Crear ${selectedIds.length} eventos`;

  const formContent = (
    <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
      {/* Caballos */}
      <HorseSelector horses={horses} selectedIds={selectedIds} onChange={setSelectedIds} />

      {/* Tipo */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Tipo</label>
        <div className="grid grid-cols-2 gap-2">
          {options.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setType(t.value)}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition cursor-pointer ${
                type === t.value ? 'border-gray-900 bg-gray-900 text-white font-semibold dark:border-white/25 dark:bg-white/15' : 'border-[var(--surface-card-border)] text-gray-600 hover:bg-gray-50'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${t.dot}`} />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Fecha */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Fecha</label>
        <input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
        />
      </div>

      {/* Monto (solo gasto) */}
      {type === 'gasto' && (
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-gray-700">Monto ($)</label>
          <input
            type="number"
            required
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none"
          />
        </div>
      )}

      {/* Descripción */}
      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-700">Descripción</label>
        <textarea
          required
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Describí el evento..."
          className="w-full rounded-xl border border-[var(--surface-card-border)] bg-[var(--surface-page)] px-3 py-2 text-sm resize-none focus:border-[var(--color-primary)] focus:outline-none"
        />
      </div>

      {/* Fotos (solo cuando hay 1 caballo seleccionado) */}
      {isSingle && (
        <ImagePicker files={photos} onChange={setPhotos} label="Fotos (opcional)" />
      )}

      {isError && (
        <p className="text-xs text-red-600">Error al crear el evento. Intentá de nuevo.</p>
      )}

      {/* Acciones */}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-lg border border-gray-200 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50 transition cursor-pointer"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={isPending || !selectedIds.length}
          className="flex-1 rounded-lg bg-clay-500 py-2.5 text-sm font-semibold text-white transition hover:bg-clay-600 disabled:opacity-50 cursor-pointer"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );

  const modal = (
    <>
      {/* Mobile: full screen */}
      <div className="fixed inset-0 z-[999] flex flex-col bg-[var(--surface-card)] sm:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-5 py-4">
          <h2 className="text-base font-semibold text-gray-900">Nuevo evento</h2>
          <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {formContent}
        </div>
      </div>

      {/* Desktop: centered modal */}
      <div className="hidden sm:flex fixed inset-0 z-[998] items-center justify-center p-4 bg-[var(--overlay)] backdrop-blur-sm">
        <div className="w-full max-w-lg rounded-2xl bg-[var(--surface-card)] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
          <div className="flex items-center justify-between border-b border-[var(--surface-card-border)] px-6 py-4">
            <h2 className="text-base font-semibold text-gray-900">Nuevo evento</h2>
            <button onClick={onClose} aria-label="Cerrar" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="overflow-y-auto flex-1">
            {formContent}
          </div>
        </div>
      </div>
    </>
  );

  return createPortal(modal, document.body);
}

/**
 * El "+" de la barra de pestañas abre la carga desde cualquier pantalla con
 * /eventos?nuevo=1 (y &caballo=<id> desde la ficha). Se limpia la URL al abrir.
 */
function AbrirCargaDesdeUrl({ onAbrir }: { onAbrir: (horseId?: string) => void }) {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    if (params.get('nuevo') === '1') {
      onAbrir(params.get('caballo') ?? undefined);
      router.replace('/eventos');
    }
  }, [params, router, onAbrir]);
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
  const [showCreate, setShowCreate] = useState(false);
  const [createHorseId, setCreateHorseId] = useState<string | undefined>();
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const deleteEvent = useDeleteEvent();
  const abrirCarga = useCallback((horseId?: string) => { setCreateHorseId(horseId); setShowCreate(true); }, [setCreateHorseId, setShowCreate]);

  const activeFilters = {
    type: filterType || undefined,
    date_from: filterDateFrom || undefined,
    date_to: filterDateTo || undefined,
    horse_id: filterHorseId || undefined,
  };
  const hasFilters = !!(filterType || filterDateFrom || filterDateTo || filterHorseId);

  const { data: allEvents, isLoading: loadingAll, isError: errorAll, refetch: refetchAll } = useAllEvents(activeFilters);
  const displayEvents = allEvents;
  const isLoading = loadingAll;

  if (loadingHorses) return (
    <div className="space-y-5">
      <PageHeader title="Eventos" />
      <div className="space-y-2">{[1,2,3,4,5].map(i => <SkeletonRow key={i} />)}</div>
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Eventos${allEvents?.length ? ` (${allEvents.length})` : ''}`}
        action={
          <div className="flex items-center gap-2">
            {/* Toggle calendario/lista */}
            <div
              role="tablist"
              aria-label="Vista de eventos"
              className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
            >
              <button
                role="tab"
                aria-selected={view === 'list'}
                onClick={() => setView('list')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  view === 'list' ? 'bg-[var(--surface-card)] text-gray-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <ListIcon className="h-3.5 w-3.5" aria-hidden />
                Lista
              </button>
              <button
                role="tab"
                aria-selected={view === 'calendar'}
                onClick={() => setView('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  view === 'calendar' ? 'bg-[var(--surface-card)] text-gray-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                Calendario
              </button>
            </div>

            {can('events', 'create') && (
              <Button onClick={() => setShowCreate(true)} iconLeft={<Plus className="h-4 w-4" />}>
                Nuevo evento
              </Button>
            )}
          </div>
        }
      />

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filterHorseId}
          onChange={(e) => setFilterHorseId(e.target.value)}
          className="rounded-lg border border-gray-200 bg-[var(--surface-card)] px-3 py-2 text-sm text-gray-700 focus:border-gray-400 focus:outline-none"
        >
          <option value="">Todos los caballos</option>
          {horses?.map((h) => (
            <option key={h.id} value={h.id}>{h.name}</option>
          ))}
        </select>

        <select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="rounded-lg border border-gray-200 bg-[var(--surface-card)] px-3 py-2 text-sm text-gray-700 focus:border-gray-400 focus:outline-none"
        >
          <option value="">Todos los tipos</option>
          {filterTypeOptions.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={filterDateFrom}
            onChange={(e) => setFilterDateFrom(e.target.value)}
            className="rounded-lg border border-gray-200 bg-[var(--surface-card)] px-3 py-2 text-sm text-gray-700 focus:border-gray-400 focus:outline-none"
            title="Desde"
          />
          <span className="text-xs text-gray-400">—</span>
          <input
            type="date"
            value={filterDateTo}
            onChange={(e) => setFilterDateTo(e.target.value)}
            className="rounded-lg border border-gray-200 bg-[var(--surface-card)] px-3 py-2 text-sm text-gray-700 focus:border-gray-400 focus:outline-none"
            title="Hasta"
          />
        </div>

        {hasFilters && (
          <button
            onClick={() => { setFilterHorseId(''); setFilterType(''); setFilterDateFrom(''); setFilterDateTo(''); }}
            className="text-xs text-gray-400 hover:text-gray-600 transition cursor-pointer"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Vista calendario */}
      {view === 'calendar' && (
        isLoading
          ? <div className="flex justify-center py-12"><Spinner size="md" /></div>
          : errorAll
            ? <ErrorState onRetry={() => refetchAll()} />
            : <EventCalendar events={displayEvents || []} />
      )}

      {/* Vista lista */}
      {view === 'list' && (
        isLoading ? (
          <div className="space-y-2">{[1,2,3,4,5].map(i => <SkeletonRow key={i} />)}</div>
        ) : errorAll ? (
          <ErrorState onRetry={() => refetchAll()} />
        ) : !displayEvents?.length ? (
          <EmptyState
            icon={hasFilters ? FilterIcon : EventsIllustration}
            illustration={!hasFilters}
            title={hasFilters ? 'No encontramos eventos con esos filtros' : 'Aún no registraste eventos'}
            message={
              hasFilters
                ? 'Probá limpiar los filtros para ver todos los eventos.'
                : 'Los eventos de salud, entrenamiento, gastos y notas que cargues van a aparecer acá.'
            }
            action={
              !hasFilters && can('events', 'create')
                ? { label: 'Crear primer evento', onClick: () => setShowCreate(true) }
                : hasFilters
                  ? { label: 'Limpiar filtros', onClick: () => { setFilterHorseId(''); setFilterType(''); setFilterDateFrom(''); setFilterDateTo(''); } }
                  : undefined
            }
          />
        ) : (
          <Container width="content" className="stagger-children space-y-3">
            {displayEvents.map((event) => (
              <div key={event.id} className="rounded-xl border border-gray-200 bg-[var(--surface-card)] p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${typeBadge[event.type] || typeBadge.nota}`}>
                      {typeLabels[event.type] || typeOptions.find(t => t.value === event.type)?.label || event.type}
                    </span>
                    {event.horse && (
                      <span className="text-xs text-gray-400 font-medium">{event.horse.name}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-gray-400">
                      {new Date(event.date + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                    {(can('events', 'update') || can('events', 'delete')) && (
                      <div className="relative flex gap-1">
                        {can('events', 'update') && (
                          <button
                            onClick={() => setEditingEvent(event)}
                            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 transition cursor-pointer"
                            title="Editar"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125" />
                            </svg>
                          </button>
                        )}
                        {can('events', 'delete') && (
                          <button
                            onClick={() => setDeletingEventId(event.id)}
                            className="rounded-md p-1 text-gray-400 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-500 transition cursor-pointer"
                            title="Eliminar"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                            </svg>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                {event.amount != null && (
                  <p className="text-sm font-semibold text-purple-700 dark:text-purple-300 mb-1">
                    {formatMoney(Number(event.amount), event.currency)}
                  </p>
                )}
                <p className="text-sm text-gray-700 leading-relaxed">{event.description}</p>
                {event.photos && event.photos.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {event.photos.map((photo) =>
                      photo.file_type === 'pdf' ? (
                        <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100 transition"
                        >
                          <svg className="h-4 w-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                          </svg>
                          PDF
                        </a>
                      ) : (
                        <a key={photo.id} href={photo.url} target="_blank" rel="noopener noreferrer">
                          <img src={photo.url} alt="Foto del evento"
                            className="h-16 w-16 rounded-lg object-cover border border-gray-100 hover:opacity-80 transition sm:h-20 sm:w-20"
                          />
                        </a>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
          </Container>
        )
      )}

      {/* Modal crear */}
      <Suspense fallback={null}>
        <AbrirCargaDesdeUrl onAbrir={abrirCarga} />
      </Suspense>
      {showCreate && horses && (
        <CreateEventModal horses={horses} initialHorseId={createHorseId} onClose={() => { setShowCreate(false); setCreateHorseId(undefined); }} />
      )}

      {/* Modal editar */}
      {editingEvent && (
        <EditEventModal event={editingEvent} onClose={() => setEditingEvent(null)} />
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
          }}
          onCancel={() => setDeletingEventId(null)}
        />
      )}
    </div>
  );
}
