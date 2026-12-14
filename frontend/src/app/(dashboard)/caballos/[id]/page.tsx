'use client';

import { use, useState, useRef } from 'react';
import { FilasIdentificacion } from '@/components/identificacion';
import { HojaAuditoriaCaballo } from '@/components/auditoria-caballo';
import { BuscarPersonaPorEmail } from '@/components/buscar-persona-email';
import { useExportarLibreta } from '@/hooks/use-auditoria';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useHorse, useHorseOwnership, useDeleteHorse, useTransferHorse, usePropietarios, useHorseVets, useAssignVet, useRemoveVet, useVeterinarios, useHorseAssignees, useHorseOrgMembers, useAssignMember, useRemoveMember, useHorseDocuments, useUploadDocument, useDeleteDocument, useWeightRecords, useAddWeightRecord, useDeleteWeightRecord, useHorseMovements, type HorseMovement } from '@/hooks/use-horses';
import { useEventsByHorse, useCreateEvent, useUpdateEvent, useDeleteEvent, cargaMedico, puedeModificarEvento, tiposQueCarga } from '@/hooks/use-events';
import { useFinancialSummary } from '@/hooks/use-financial-summary';
import { permisoRutina } from '@/hooks/use-routines';
import { rolVeFinanzas } from '../../../../../../packages/shared/src/permisos';
import { RutinaDeHoy } from '@/components/rutina';
import { useActivityPhotos, useUploadActivityPhoto, useDeleteActivityPhoto, ACTIVITY_TYPES } from '@/hooks/use-activity-photos';
import { conVencimientoAutomatico, hoyISO, resolverLibreta, type HealthStatus } from '../../../../../../packages/shared/src/sanidad';
import { useMedicalRecords, useAddMedicalRecord, useAnularMedicalRecord, useCorregirMedicalRecord, useAuditoriaMedica, usePermisosMedicos, puedeAnularRegistro, formDesdeRegistro, lineasDeAuditoria, horaCorta, TITULO_ACCION_MEDICA, useDownloadMedicalPdf, useDownloadHealthCertificate, RESULTADOS_ANALISIS, ETIQUETA_RESULTADO, type MedicalRecord, type CreateMedicalRecordDto, type ResultadoAnalisis } from '@/hooks/use-medical';
import { usePlanStatus } from '@/hooks/use-plan';
import { useLibretaFotoDisponible } from '@/hooks/use-libreta-foto';
import { LibretaFotoSheet } from '@/components/libreta-foto';
import { useEventComments, useAddEventComment, useDeleteEventComment } from '@/hooks/use-event-comments';
import QRCode from 'react-qr-code';
import { TrainingMetricsPanel } from '@/components/training-metrics-panel';
import PedigreeSection from '@/components/pedigree/PedigreeSection';
import { useAccesoReproduccion, useFichaReproduccion } from '@/hooks/use-reproduccion';
import { FichaReproduccionTab } from '@/components/reproduccion/ficha';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import ConfirmDialog from '@/components/confirm-dialog';
import ImagePicker from '@/components/image-picker';
import { cldTransform } from '@/lib/cloudinary';
import { formatMoney } from '@/lib/currency';
import { X, Trash2, Syringe, ScanText, Home, DoorOpen, RefreshCw, ClipboardList, ShieldCheck, Share2, AlertTriangle, XCircle, CircleDashed, Lock, Wheat, Hammer, Activity, Wrench, Truck, Package, Banknote } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { HorseHead } from '@/components/icons/equine';
import { Avatar } from '@/components/ui/avatar';
import { RoleBadge } from '@/components/ui/role-badge';
import type { Event } from '@/types';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, IconTile, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented, EstadoChip, Switch } from '@/components/nativo/controls';
import { ChevronAtras, IconMas, IconLapiz } from '@/components/nativo/icons';
import { FotoCaballo, chipSanitario, datoCaballo, fechaCorta, fechaLarga, categoriaEvento, TileCategoria } from '@/components/nativo/caballo';

/* ─── Constants ─── */

// Base URL usada para los enlaces públicos (QR, compartir).
// Configurable via NEXT_PUBLIC_PUBLIC_BASE_URL (ej. IP LAN http://192.168.x.x:3005)
// para que el QR sea accesible desde otros dispositivos. Sin la env usa el origin actual.
const PUBLIC_BASE = process.env.NEXT_PUBLIC_PUBLIC_BASE_URL || (typeof window !== 'undefined' ? window.location.origin : '');

const orgRoleLabel: Record<string, string> = {
  jinete: 'Jinete',
  peon: 'Peón',
  encargado: 'Encargado',
};

type OpcionTipo = { value: string; label: string };

const typeOptions: OpcionTipo[] = [
  { value: 'salud', label: 'Salud' },
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'gasto', label: 'Gasto' },
  { value: 'nota', label: 'Nota' },
  { value: 'carrera', label: 'Carrera' },
];

const inputClass =
  'w-full rounded-[12px] border border-transparent bg-fill px-4 py-3 text-[17px] text-label placeholder:text-label-3 transition focus:border-tint focus:outline-none';

const EXPENSE_CATEGORIES: { value: string; label: string; Icon: LucideIcon }[] = [
  { value: 'alimentacion',  label: 'Alimentación', Icon: Wheat },
  { value: 'veterinario',   label: 'Veterinario',  Icon: Syringe },
  { value: 'herradero',     label: 'Herradero',    Icon: Hammer },
  { value: 'entrenamiento', label: 'Entrenamiento',Icon: Activity },
  { value: 'mantenimiento', label: 'Mantenimiento',Icon: Wrench },
  { value: 'transporte',    label: 'Transporte',   Icon: Truck },
  { value: 'otros',         label: 'Otros',        Icon: Package },
];

const CATEGORY_COLORS: Record<string, string> = {
  alimentacion:  'var(--sys-green)',
  veterinario:   'var(--sys-pink)',
  herradero:     'var(--sys-orange)',
  entrenamiento: 'var(--sys-indigo)',
  mantenimiento: 'var(--sys-blue)',
  transporte:    'var(--sys-purple)',
  otros:         'var(--sys-gray)',
};

/* ─── Helpers ─── */

/* ─── Edit Event Modal ─── */

function EditEventModal({ event, tipos, onClose }: { event: Event; tipos: OpcionTipo[]; onClose: () => void }) {
  const updateEvent = useUpdateEvent();
  // El tipo actual siempre aparece; cambiarlo pide lo mismo que un alta.
  const opciones = typeOptions.filter((o) => o.value === event.type || tipos.some((t) => t.value === o.value));
  const [type, setType] = useState(event.type as string);
  const [description, setDescription] = useState(event.description);
  const [date, setDate] = useState(event.date);
  const [amount, setAmount] = useState(event.amount != null ? String(event.amount) : '');
  const [expenseCategory, setExpenseCategory] = useState((event as unknown as { expense_category?: string }).expense_category ?? '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateEvent.mutateAsync({
      id: event.id,
      type,
      description,
      date,
      amount: type === 'gasto' && amount ? amount : undefined,
      expense_category: type === 'gasto' && expenseCategory ? expenseCategory : undefined,
    });
    onClose();
  };

  const inputCls = 'w-full rounded-[12px] border border-transparent bg-fill px-4 py-3 text-[17px] text-label placeholder:text-label-3 transition focus:border-tint focus:outline-none';

  const formContent = (
    <form id="form-editar-evento" onSubmit={handleSubmit} className="space-y-4 rounded-[26px] bg-surface p-4">
      <div className="space-y-1.5">
        <label className="block pl-1 text-[13px] font-medium text-label-2">Tipo</label>
        <div className="grid grid-cols-2 gap-2">
          {opciones.map((opt) => (
            <button key={opt.value} type="button" onClick={() => setType(opt.value)}
              className={`h-9 rounded-full text-[15px] font-medium transition ${
                type === opt.value ? 'bg-tint text-white' : 'bg-fill text-label hover:bg-fill-2'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1.5">
        <label className="block pl-1 text-[13px] font-medium text-label-2">Fecha</label>
        <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
      </div>
      {type === 'gasto' && (
        <>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Monto ($)</label>
            <input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className={inputCls} />
          </div>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Categoría</label>
            <div className="grid grid-cols-3 gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <button key={cat.value} type="button" onClick={() => setExpenseCategory(cat.value)}
                  className={`h-9 rounded-full px-2 text-[13px] font-medium transition ${
                    expenseCategory === cat.value ? 'bg-tint text-white' : 'bg-fill text-label hover:bg-fill-2'
                  }`}
                >
                  <span className="flex items-center justify-center gap-1"><cat.Icon size={13} /> {cat.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      <div className="space-y-1.5">
        <label className="block pl-1 text-[13px] font-medium text-label-2">Descripción</label>
        <textarea required rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={`${inputCls} resize-none`} />
      </div>
      {updateEvent.isError && <p className="text-[13px] text-sys-red-text">Error al guardar. Intentá de nuevo.</p>}
      <button type="submit" disabled={updateEvent.isPending} className="btn-primary h-[52px] w-full text-[17px] sm:hidden">
        {updateEvent.isPending ? 'Guardando…' : 'Guardar'}
      </button>
    </form>
  );

  return (
    <Sheet open onClose={onClose} title="Editar evento" size="md" formId="form-editar-evento" confirmLoading={updateEvent.isPending} bodyClassName="px-4 pb-6 pt-2">
      {formContent}
    </Sheet>
  );
}

/* ─── Event Card ─── */

function EventCommentThread({ eventId, currentUserId }: { eventId: string; currentUserId?: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const { data: comments } = useEventComments(eventId, open);
  const add = useAddEventComment(eventId);
  const del = useDeleteEventComment(eventId);

  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((p) => !p)} className="text-[15px] text-tint">
        {open ? 'Ocultar comentarios' : 'Comentarios'}{comments && comments.length > 0 ? ` (${comments.length})` : ''}
      </button>

      {open && (
        <div className="mt-2 space-y-2.5">
          {comments?.map((c) => (
            <div key={c.id} className="group flex items-start gap-2.5">
              <Avatar name={c.user?.name} size="xs" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-label-2">
                  <span className="font-semibold text-label">{c.user?.name}</span> · {fechaCorta(c.created_at)}
                </p>
                <p className="break-words text-[15px] text-label">{c.text}</p>
              </div>
              {c.user_id === currentUserId && (
                <button type="button" onClick={() => del.mutate(c.id)} aria-label="Borrar comentario"
                  className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full text-label-3 hover:text-sys-red-text group-hover:flex">
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          <form className="flex items-center gap-2"
            onSubmit={async (e) => { e.preventDefault(); if (!text.trim()) return; await add.mutateAsync(text.trim()); setText(''); }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribí un comentario"
              aria-label="Comentario"
              className="h-9 flex-1 rounded-full bg-fill px-4 text-[15px] text-label placeholder:text-label-3 focus:outline-none"
            />
            <button type="submit" disabled={!text.trim() || add.isPending}
              className="h-9 shrink-0 rounded-full bg-tint px-4 text-[15px] font-semibold text-white disabled:opacity-40">
              {add.isPending ? '…' : 'Enviar'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function EventCard({
  event,
  onEdit,
  onDelete,
  onTogglePublic,
  canEditMetrics,
  currentUserId,
}: {
  event: Event;
  onEdit?: (e: Event) => void;
  onDelete?: (id: string) => void;
  onTogglePublic?: (id: string, val: boolean) => void;
  canEditMetrics?: boolean;
  currentUserId?: string;
}) {
  const cat = categoriaEvento(event.type);
  const hasMedia = (event.photos?.length ?? 0) > 0;
  const recurrencia = event.recurrence_type && event.recurrence_type !== 'none'
    ? ({ daily: 'Diario', weekly: 'Semanal', biweekly: 'Quincenal', monthly: 'Mensual' } as Record<string, string>)[event.recurrence_type]
    : null;
  const bajada = [cat.label, fechaCorta(event.date), event.event_time?.slice(0, 5), recurrencia, event.is_public ? 'Público' : null]
    .filter(Boolean).join(' · ');
  const accion = 'flex h-8 w-8 items-center justify-center rounded-full text-label-3 transition hover:bg-fill hover:text-label-2';

  return (
    <article className="rounded-[26px] bg-surface p-4">
      <div className="flex items-start gap-3">
        <TileCategoria type={event.type} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[17px] leading-[22px] text-label">{event.description}</p>
          <p className="mt-0.5 text-[13px] leading-[18px] text-label-2">{bajada}</p>
        </div>
        {event.type === 'gasto' && event.amount != null && (
          <p className="shrink-0 text-[17px] font-semibold tabular-nums text-label">{formatMoney(Number(event.amount), event.currency)}</p>
        )}
      </div>

      {hasMedia && (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pl-12">
          {event.photos!.map((p) => p.file_type === 'video' ? (
            <div key={p.id} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-[12px] bg-fill">
              <video src={p.url} className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white">
                <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              </span>
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.id} src={p.url} alt="" className="h-16 w-16 shrink-0 rounded-[12px] object-cover" loading="lazy" />
          ))}
        </div>
      )}

      {event.type === 'entrenamiento' && (
        <div className="mt-3 pl-12">
          <TrainingMetricsPanel eventId={event.id} canEdit={canEditMetrics ?? false} />
        </div>
      )}

      {(onTogglePublic || onEdit || onDelete) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-separator pl-12 pt-2.5">
          {onTogglePublic ? (
            <span className="flex items-center gap-2.5">
              <Switch checked={event.is_public} onChange={(v) => onTogglePublic(event.id, v)} label="Mostrar en el perfil público" />
              <span className="text-[15px] text-label-2">{event.is_public ? 'En el perfil público' : 'Solo para vos'}</span>
            </span>
          ) : <span />}
          <div className="flex items-center">
            {onEdit && (
              <button type="button" onClick={() => onEdit(event)} className={accion} aria-label="Editar" title="Editar">
                <IconLapiz size={16} />
              </button>
            )}
            {onDelete && (
              <button type="button" onClick={() => onDelete(event.id)} className={`${accion} hover:text-sys-red-text`} aria-label="Eliminar" title="Eliminar">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}
      <div className="pl-12">
        <EventCommentThread eventId={event.id} currentUserId={currentUserId} />
      </div>
    </article>
  );
}

/* ─── Create Event Modal ─── */

type EventMode = 'now' | 'scheduled' | 'recurring';

const RECURRENCE_OPTIONS = [
  { value: 'daily',    label: 'Cada día' },
  { value: 'weekly',   label: 'Cada semana' },
  { value: 'biweekly', label: 'Cada 2 semanas' },
  { value: 'monthly',  label: 'Cada mes' },
];

function CreateEventModal({
  horseId,
  horseName,
  tipos,
  onClose,
}: {
  horseId: string;
  horseName: string;
  /** Tipos que este usuario puede cargar en este caballo (salud y gasto dependen del rol). */
  tipos: OpcionTipo[];
  onClose: () => void;
}) {
  const createEvent = useCreateEvent(horseId);
  const [mode, setMode] = useState<EventMode>('now');
  const [type, setType] = useState(tipos[0]?.value ?? 'nota');
  const [description, setDescription] = useState('');
  const today = hoyISO();
  const [date, setDate] = useState(today);
  const [eventTime, setEventTime] = useState(() => {
    const n = new Date();
    return `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  });
  const [amount, setAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [isPublic, setIsPublic] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState('weekly');
  const [recurrenceEnd, setRecurrenceEnd] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!description.trim()) { setError('La descripción es obligatoria'); return; }
    if (mode === 'recurring' && !recurrenceEnd) { setError('Seleccioná hasta cuándo se repite'); return; }
    setError('');
    await createEvent.mutateAsync({
      type,
      description,
      date: mode === 'now' ? today : date,
      horse_id: horseId,
      amount: type === 'gasto' && amount ? amount : undefined,
      expense_category: type === 'gasto' && expenseCategory ? expenseCategory : undefined,
      is_public: isPublic,
      event_time: mode !== 'now' ? eventTime : undefined,
      recurrence_type: mode === 'recurring' ? recurrenceType : undefined,
      recurrence_end: mode === 'recurring' ? recurrenceEnd : undefined,
      photos: photos.length > 0 ? photos : undefined,
    });
    onClose();
  };

  const formContent = (
    <div className="space-y-4">
      {/* Modo */}
      <Segmented<EventMode>
        ariaLabel="Cuándo"
        value={mode}
        onChange={setMode}
        options={[{ value: 'now', label: 'Ahora' }, { value: 'scheduled', label: 'Programar' }, { value: 'recurring', label: 'Repetir' }]}
      />
      {mode === 'now' && <p className="-mt-1 pl-1 text-[13px] text-label-2">Queda con la fecha y hora de ahora.</p>}

      {/* Tipo */}
      <div className="space-y-1.5">
        <label className="block pl-1 text-[13px] font-medium text-label-2">Tipo</label>
        <div className="grid grid-cols-4 gap-2">
          {tipos.map((opt) => (
            <button key={opt.value} type="button" onClick={() => setType(opt.value)}
              className={`h-9 rounded-full text-[15px] font-medium transition ${
                type === opt.value ? 'bg-tint text-white' : 'bg-fill text-label hover:bg-fill-2'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Descripción */}
      <div className="space-y-1.5">
        <label className="block pl-1 text-[13px] font-medium text-label-2">Descripción</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)}
          rows={3} className={inputClass} placeholder="Detalle del evento..." />
      </div>

      {/* Fecha + Hora (scheduled / recurring) */}
      {mode !== 'now' && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Fecha</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Hora</label>
            <input type="time" value={eventTime} onChange={(e) => setEventTime(e.target.value)} className={inputClass} />
          </div>
        </div>
      )}

      {/* Recurrencia */}
      {mode === 'recurring' && (
        <div className="space-y-3 rounded-[18px] bg-fill p-3">
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Frecuencia</label>
            <div className="grid grid-cols-2 gap-2">
              {RECURRENCE_OPTIONS.map((opt) => (
                <button key={opt.value} type="button" onClick={() => setRecurrenceType(opt.value)}
                  className={`h-9 rounded-full text-[15px] font-medium transition ${
                    recurrenceType === opt.value ? 'bg-tint text-white' : 'bg-fill text-label hover:bg-fill-2'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Repetir hasta</label>
            <input type="date" value={recurrenceEnd} onChange={(e) => setRecurrenceEnd(e.target.value)}
              min={date} className={inputClass} />
          </div>
        </div>
      )}

      {/* Monto + Categoría */}
      {type === 'gasto' && (
        <>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Monto</label>
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label className="block pl-1 text-[13px] font-medium text-label-2">Categoría</label>
            <div className="grid grid-cols-3 gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <button key={cat.value} type="button" onClick={() => setExpenseCategory(cat.value)}
                  className={`h-9 rounded-full px-2 text-[13px] font-medium transition ${
                    expenseCategory === cat.value ? 'bg-tint text-white' : 'bg-fill text-label hover:bg-fill-2'
                  }`}
                >
                  <span className="flex items-center justify-center gap-1"><cat.Icon size={13} /> {cat.label}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Fotos */}
      <ImagePicker files={photos} onChange={setPhotos} label="Fotos (opcional)" />

      {/* Publicar */}
      <div className="flex items-center justify-between gap-3 pl-1">
        <span className="text-[17px] text-label">Mostrar en el perfil público</span>
        <Switch checked={isPublic} onChange={setIsPublic} label="Mostrar en el perfil público" />
      </div>

      {error && <p className="text-[13px] text-sys-red-text">{error}</p>}
      {createEvent.isError && <p className="text-[13px] text-sys-red-text">Error al crear el evento</p>}
    </div>
  );

  const submitLabel = mode === 'recurring'
    ? (createEvent.isPending ? 'Creando...' : 'Crear serie')
    : (createEvent.isPending ? 'Creando...' : 'Crear evento');

  return (
    <Sheet open onClose={onClose} title="Nuevo evento" description={horseName} size="md" formId="form-nuevo-evento" confirmLoading={createEvent.isPending} bodyClassName="px-4 pb-6 pt-2">
      <form id="form-nuevo-evento" onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-[26px] bg-surface p-4">{formContent}</div>
        <button type="submit" disabled={createEvent.isPending} className="btn-primary h-[52px] w-full text-[17px]">{submitLabel}</button>
      </form>
    </Sheet>
  );
}

/* ─── Movement Row ─── */

const MOVEMENT_ICONS: Record<string, React.ReactNode> = {
  created: <HorseHead size={16} />,
  transfer_ownership: <RefreshCw className="h-4 w-4" />,
  establishment_in: <Home className="h-4 w-4" />,
  establishment_out: <DoorOpen className="h-4 w-4" />,
  vet_assigned: <Syringe className="h-4 w-4" />,
  vet_removed: <X className="h-4 w-4" />,
};

function MovementRow({ movement }: { movement: HorseMovement }) {
  return (
    <div className="flex items-start gap-3 px-2 py-2">
      <IconTile color="var(--sys-gray)" size={30}>
        {MOVEMENT_ICONS[movement.type] ?? <ClipboardList className="h-4 w-4" />}
      </IconTile>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] leading-5 text-label">{movement.description}</p>
        <p className="text-[13px] text-label-2">
          {[movement.actor?.name, fechaLarga(movement.created_at)].filter(Boolean).join(' · ')}
        </p>
      </div>
    </div>
  );
}

/* ─── Sanidad ─── */

const medicalTypeLabel: Record<string, string> = {
  vacuna: 'Vacuna', desparasitacion: 'Desparasitación', analisis: 'Análisis', tratamiento: 'Tratamiento', sanidad: 'Sanidad',
};
/** Color del sistema por tipo de registro (como en Ajustes). */
const medicalTypeColor: Record<string, string> = {
  vacuna: 'var(--sys-pink)', desparasitacion: 'var(--sys-orange)', analisis: 'var(--sys-blue)',
  tratamiento: 'var(--sys-red)', sanidad: 'var(--sys-green)',
};

/* ─── Libreta sanitaria (semáforo) ───
   El criterio (enfermedades, vigencias, semáforo) es el compartido con el
   móvil y el backend (packages/shared/src/sanidad). */

const HEALTH_STATUS_STYLE: Record<HealthStatus, { color: string; tono: 'ok' | 'alerta' | 'aviso' | 'neutro'; label: string; Icon: typeof ShieldCheck }> = {
  verde: { color: 'var(--sys-green)', tono: 'ok', label: 'Vigente', Icon: ShieldCheck },
  amarillo: { color: 'var(--sys-orange)', tono: 'aviso', label: 'Por vencer', Icon: AlertTriangle },
  rojo: { color: 'var(--sys-red)', tono: 'alerta', label: 'Vencida', Icon: XCircle },
  // Nunca se cargó: información que falta, no una alarma. Gris, no rojo.
  sin_datos: { color: 'var(--sys-gray)', tono: 'neutro', label: 'Sin cargar', Icon: CircleDashed },
};

/** Resultado de un análisis: positivo en rojo, negativo en verde, pendiente en naranja. */
const RESULTADO_CLASE: Record<ResultadoAnalisis, string> = {
  positivo: 'text-sys-red-text',
  negativo: 'text-sys-green-text',
  pendiente: 'text-sys-orange-text',
};

function HealthBook({ records, canEdit, onCertify }: {
  records: MedicalRecord[];
  canEdit: boolean;
  onCertify: (diseaseName: string) => void;
}) {
  const rows = resolverLibreta(records);
  return (
    <GroupedList header="Libreta sanitaria">
      {rows.map((row) => {
        const st = HEALTH_STATUS_STYLE[row.status];
        const StatusIcon = st.Icon;
        const detalle = row.next_due
          ? `${row.status === 'rojo' ? 'Venció' : 'Vence'} el ${fechaLarga(row.next_due)}`
          : row.status === 'rojo' ? 'Fecha ilegible' : 'Nunca se cargó';
        return (
          <ListRow
            key={row.key}
            leading={<IconTile color={st.color} size={30}><StatusIcon className="h-[17px] w-[17px]" /></IconTile>}
            title={<span className="font-semibold">{row.name}</span>}
            subtitle={<span className={row.status === 'rojo' ? 'text-sys-red-text' : undefined}>{detalle}</span>}
            chevron={false}
            trailing={
              <span className="flex shrink-0 items-center gap-2">
                {/* En celular el subtítulo ya dice el estado: el chip solo suma ruido y corta la fecha. */}
                <span className="hidden sm:contents"><EstadoChip tono={st.tono}>{st.label}</EstadoChip></span>
                {canEdit && (
                  <button type="button" onClick={() => onCertify(row.name)} className="text-[15px] font-semibold text-tint">Agregar</button>
                )}
              </span>
            }
          />
        );
      })}
    </GroupedList>
  );
}

interface MedicalSectionProps {
  records: MedicalRecord[];
  canEdit: boolean;
  showForm: boolean;
  form: CreateMedicalRecordDto;
  onOpenForm: () => void;
  onCloseForm: () => void;
  onFormChange: (partial: Partial<CreateMedicalRecordDto>) => void;
  onSubmit: () => Promise<void>;
  onAnular: (id: string, motivo: string) => Promise<unknown>;
  anulando: boolean;
  /** Registro que se está corrigiendo con la hoja de carga (null = alta). */
  editando: MedicalRecord | null;
  onCorregir: (rec: MedicalRecord) => void;
  /** Por qué este usuario solo lee el historial (si no puede cargar). */
  motivoSoloLectura?: string;
  onCertify: (diseaseName: string) => void;
  isPending: boolean;
  horseId: string;
  horseName: string;
}

function MedicalSection({ records, canEdit, showForm, form, onOpenForm, onCloseForm, onFormChange, onSubmit, onAnular, anulando, editando, onCorregir, motivoSoloLectura, onCertify, isPending, horseId, horseName }: MedicalSectionProps) {
  const [aAnular, setAAnular] = useState<MedicalRecord | null>(null);
  const [detalleId, setDetalleId] = useState<string | null>(null);
  // Se busca por id: así el detalle se refresca solo después de corregir o anular.
  const detalle = detalleId ? records.find((r) => r.id === detalleId) ?? null : null;
  const [motivo, setMotivo] = useState('');
  const vigentes = records.filter((r) => !r.voided_at).length;
  const { download: downloadPdf, loading: pdfLoading } = useDownloadMedicalPdf(horseId, horseName);
  const { download: downloadCert, loading: certLoading } = useDownloadHealthCertificate(horseId, horseName);
  const { user } = useAuth();
  // Qué registros puede corregir o anular lo decide el backend (`editables`).
  const { data: permisos } = usePermisosMedicos(horseId);
  const { data: planStatus } = usePlanStatus();
  // Gating (doble condición): vet con matrícula aprobada + feature del plan.
  const isApprovedVet = user?.role === 'veterinario' && user?.vet_license_status === 'approved';
  // Con cobros apagados (v1) el backend habilita todas las features pagas.
  const hasLibretaFeature = planStatus?.cobros_activos === false
    || (planStatus?.features?.includes('libreta_digital') ?? false);
  const canCertify = isApprovedVet && hasLibretaFeature;
  const fotoDisponible = useLibretaFotoDisponible() && canEdit;
  const [fotoAbierta, setFotoAbierta] = useState(false);

  return (
    <div className="space-y-6">
      <HealthBook records={records} canEdit={canEdit} onCertify={onCertify} />

      {fotoDisponible && (
        <GroupedList footer="Sacale una foto a la libreta en papel o a un certificado: la app propone los registros y vos los revisás.">
          <ListRow
            leading={<IconTile color="var(--sys-blue)" size={30}><ScanText className="h-4 w-4" /></IconTile>}
            title="Cargar desde foto"
            onClick={() => setFotoAbierta(true)}
            tint
          />
        </GroupedList>
      )}
      <LibretaFotoSheet open={fotoAbierta} onClose={() => setFotoAbierta(false)} horseId={horseId} horseName={horseName} />

      <GroupedList footer={isApprovedVet && !canCertify ? 'El certificado oficial necesita un plan con libreta digital y la matrícula aprobada.' : undefined}>
        {isApprovedVet && (
          <ListRow
            leading={<IconTile color="var(--sys-green)" size={30}>{canCertify ? <ShieldCheck className="h-4 w-4" /> : <Lock className="h-4 w-4" />}</IconTile>}
            title={certLoading ? 'Emitiendo…' : 'Emitir certificado sanitario'}
            onClick={canCertify && !certLoading ? downloadCert : undefined}
            disabled={!canCertify || certLoading}
            chevron={false}
            tint={canCertify}
          />
        )}
        {/* Siempre: la libreta en PDF lleva la identificación aunque no haya registros. */}
        <ListRow
          leading={<IconTile color="var(--sys-blue)" size={30}><ClipboardList className="h-4 w-4" /></IconTile>}
          title={pdfLoading ? 'Generando…' : 'Libreta sanitaria en PDF'}
          subtitle="Microchip, RENSPA, dueño y registros vigentes"
          onClick={!pdfLoading ? downloadPdf : undefined}
          disabled={pdfLoading}
          chevron={false}
          tint
        />
      </GroupedList>

      <Sheet
        open={showForm}
        onClose={onCloseForm}
        title={editando ? 'Corregir registro' : 'Registro sanitario'}
        description={horseName}
        size="md"
        formId="form-registro-sanitario"
        confirmLoading={isPending}
        bodyClassName="px-4 pb-6 pt-2"
      >
        <form id="form-registro-sanitario" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-4">
          {fotoDisponible && !editando && (
            <GroupedList>
              <ListRow
                leading={<IconTile color="var(--sys-blue)" size={30}><ScanText className="h-4 w-4" /></IconTile>}
                title="Cargar desde foto"
                subtitle="Libreta, certificado o análisis de AIE"
                onClick={() => { onCloseForm(); setFotoAbierta(true); }}
                tint
              />
            </GroupedList>
          )}
          <FormGroup footer={editando ? 'La corrección queda en el historial.' : undefined}>
            <FormRow label="Tipo" htmlFor="med-tipo">
              <select id="med-tipo" value={form.type} onChange={(e) => onFormChange({ type: e.target.value as MedicalRecord['type'] })} className="field-input text-right">
                <option value="vacuna">Vacuna</option>
                <option value="desparasitacion">Desparasitación</option>
                <option value="analisis">Análisis</option>
                <option value="tratamiento">Tratamiento</option>
                <option value="sanidad">Sanidad</option>
              </select>
            </FormRow>
            <FormRow label="Nombre" htmlFor="med-nombre">
              <input id="med-nombre" type="text" value={form.name} onChange={(e) => onFormChange({ name: e.target.value })} className="field-input text-right" placeholder="Influenza, AIE…" required />
            </FormRow>
            <FormRow label="Fecha" htmlFor="med-fecha">
              <input id="med-fecha" type="date" value={form.date} onChange={(e) => onFormChange({ date: e.target.value })} className="field-input text-right" required />
            </FormRow>
            <FormRow label="Próxima dosis" htmlFor="med-proxima">
              <input id="med-proxima" type="date" value={form.next_due ?? ''} onChange={(e) => onFormChange({ next_due: e.target.value || undefined })} className="field-input text-right" />
            </FormRow>
            {form.type === 'analisis' ? (
              <>
                <FormRow label="Resultado" htmlFor="med-resultado">
                  <select id="med-resultado" value={form.result ?? ''} onChange={(e) => onFormChange({ result: (e.target.value || undefined) as CreateMedicalRecordDto['result'] })} className="field-input text-right">
                    <option value="">Sin cargar</option>
                    {RESULTADOS_ANALISIS.map((r) => <option key={r} value={r}>{ETIQUETA_RESULTADO[r]}</option>)}
                  </select>
                </FormRow>
                <FormRow label="Laboratorio" htmlFor="med-laboratorio">
                  <input id="med-laboratorio" type="text" value={form.laboratory ?? ''} onChange={(e) => onFormChange({ laboratory: e.target.value || undefined })} className="field-input text-right" placeholder="Opcional" />
                </FormRow>
                <FormRow label="N.º de protocolo" htmlFor="med-protocolo">
                  <input id="med-protocolo" type="text" value={form.protocol_number ?? ''} onChange={(e) => onFormChange({ protocol_number: e.target.value || undefined })} className="field-input text-right" placeholder="Opcional" />
                </FormRow>
              </>
            ) : (
              <>
                <FormRow label="Marca" htmlFor="med-marca">
                  <input id="med-marca" type="text" value={form.brand ?? ''} onChange={(e) => onFormChange({ brand: e.target.value || undefined })} className="field-input text-right" placeholder="Opcional" />
                </FormRow>
                <FormRow label="Lote" htmlFor="med-lote">
                  <input id="med-lote" type="text" value={form.batch ?? ''} onChange={(e) => onFormChange({ batch: e.target.value || undefined })} className="field-input text-right" placeholder="Opcional" />
                </FormRow>
              </>
            )}
            <FormRow label="Notas" htmlFor="med-notas" stacked>
              <textarea id="med-notas" rows={2} value={form.notes ?? ''} onChange={(e) => onFormChange({ notes: e.target.value || undefined })} className="field-input !min-h-0 resize-none" placeholder="Opcional" />
            </FormRow>
          </FormGroup>
          <button type="submit" disabled={isPending} className="btn-primary h-[52px] w-full text-[17px] sm:hidden">
            {isPending ? 'Guardando…' : 'Guardar'}
          </button>
        </form>
      </Sheet>

      <GroupedList
        header={`Registros${vigentes ? ` · ${vigentes}` : ''}`}
        headerAction={canEdit ? <button type="button" onClick={onOpenForm} className="text-[15px] text-tint">Agregar</button> : undefined}
        footer={!canEdit ? motivoSoloLectura : undefined}
      >
        {records.length === 0 ? (
          <ListRow title={<span className="text-label-2">Sin registros todavía</span>} chevron={false} />
        ) : records.map((rec) => {
          const anulado = !!rec.voided_at;
          const extra = [
            rec.next_due && !anulado ? `Próxima ${fechaCorta(rec.next_due)}` : null,
            rec.type === 'analisis'
              ? [rec.laboratory, rec.protocol_number ? `Prot. ${rec.protocol_number}` : null].filter(Boolean).join(' · ') || null
              : null,
            rec.brand ? `${rec.brand}${rec.batch ? ` · ${rec.batch}` : ''}` : null,
            rec.recorder?.name ?? null,
          ].filter(Boolean).join(' · ');
          const resultado = rec.type === 'analisis' && rec.result && !anulado ? rec.result : null;
          return (
            <ListRow
              key={rec.id}
              onClick={() => setDetalleId(rec.id)}
              className={anulado ? 'opacity-70' : undefined}
              leading={<IconTile color={anulado ? 'var(--sys-gray)' : (medicalTypeColor[rec.type] ?? 'var(--sys-gray)')} size={30}><Syringe className="h-4 w-4" /></IconTile>}
              title={<span className={anulado ? 'text-label-2 line-through' : undefined}>{rec.name}</span>}
              subtitle={
                <>
                  <span className={anulado ? 'line-through' : undefined}>
                    {resultado && <span className={`font-medium ${RESULTADO_CLASE[resultado]}`}>{ETIQUETA_RESULTADO[resultado]} · </span>}
                    {[medicalTypeLabel[rec.type] ?? rec.type, extra].filter(Boolean).join(' · ')}
                  </span>
                  {anulado ? (
                    <span className="block whitespace-normal text-sys-red-text">
                      Anulado{rec.voider?.name ? ` por ${rec.voider.name}` : ''} el {fechaCorta(rec.voided_at!)}{rec.void_reason ? `: ${rec.void_reason}` : ''}
                    </span>
                  ) : rec.notes && <span className="block italic">{rec.notes}</span>}
                </>
              }
              chevron
              trailing={
                <span className="flex shrink-0 items-center gap-2">
                  {anulado
                    ? <EstadoChip tono="neutro">Anulado</EstadoChip>
                    : <span className="text-[15px] text-label-2">{fechaCorta(rec.date)}</span>}
                </span>
              }
            />
          );
        })}
      </GroupedList>

      <DetalleRegistroMedico
        rec={detalle}
        horseId={horseId}
        puedeModificar={!!detalle && puedeAnularRegistro(permisos, detalle)}
        onClose={() => setDetalleId(null)}
        onCorregir={(rec) => { setDetalleId(null); onCorregir(rec); }}
        onAnular={(rec) => { setDetalleId(null); setMotivo(''); setAAnular(rec); }}
      />

      <Sheet
        open={!!aAnular}
        onClose={() => setAAnular(null)}
        title="Anular registro"
        description={aAnular ? `${aAnular.name} · ${fechaCorta(aAnular.date)}` : undefined}
        size="md"
        formId="form-anular-registro"
        confirmLabel="Anular"
        confirmLoading={anulando}
        destructive
        bodyClassName="px-4 pb-6 pt-2"
      >
        <form
          id="form-anular-registro"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!aAnular || motivo.trim().length < 3) return;
            try { await onAnular(aAnular.id, motivo.trim()); setAAnular(null); } catch { /* el toast ya avisó */ }
          }}
          className="space-y-4"
        >
          <FormGroup footer="Queda tachado en el historial y deja de contar para la libreta.">
            <FormRow label="Motivo" htmlFor="anular-motivo" stacked>
              <textarea
                id="anular-motivo"
                rows={3}
                required
                minLength={3}
                maxLength={500}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                className="field-input !min-h-0 resize-none"
                placeholder="Ej.: cargado en el caballo equivocado"
                autoFocus
              />
            </FormRow>
          </FormGroup>
          <button type="submit" disabled={anulando || motivo.trim().length < 3} className="btn-primary h-[52px] w-full !bg-[var(--sys-red)] text-[17px] text-white hover:brightness-95 sm:hidden">
            {anulando ? 'Anulando…' : 'Anular'}
          </button>
        </form>
      </Sheet>
    </div>
  );
}

/**
 * Detalle de un registro sanitario: sus datos, el historial de cambios
 * (alta, correcciones, anulación) y, para quien puede, Corregir y Anular.
 */
function DetalleRegistroMedico({ rec, horseId, puedeModificar, onClose, onCorregir, onAnular }: {
  rec: MedicalRecord | null;
  horseId: string;
  puedeModificar: boolean;
  onClose: () => void;
  onCorregir: (rec: MedicalRecord) => void;
  onAnular: (rec: MedicalRecord) => void;
}) {
  const { data: historial, isLoading } = useAuditoriaMedica(horseId, rec?.id);
  if (!rec) return null;
  const anulado = !!rec.voided_at;
  const datos: [string, string | null | undefined][] = [
    ['Tipo', medicalTypeLabel[rec.type] ?? rec.type],
    ['Fecha', fechaLarga(rec.date)],
    ['Próxima dosis', rec.next_due && !anulado ? fechaLarga(rec.next_due) : null],
    ['Laboratorio', rec.laboratory],
    ['N.º de protocolo', rec.protocol_number],
    ['Marca', rec.brand],
    ['Lote', rec.batch],
    ['Cargó', rec.recorder?.name],
    ['Origen', rec.source === 'foto' ? 'Leído de una foto' : null],
  ];
  const resultado = rec.type === 'analisis' ? rec.result ?? null : null;
  return (
    <Sheet open onClose={onClose} title={rec.name} description={anulado ? 'Anulado' : undefined} size="md" bodyClassName="space-y-6 px-4 pb-6 pt-2">
      {anulado && (
        <GroupedList>
          <ListRow
            title={<span className="text-sys-red-text">Anulado{rec.voider?.name ? ` por ${rec.voider.name}` : ''} el {fechaCorta(rec.voided_at!)}</span>}
            subtitle={rec.void_reason ? <span className="whitespace-normal">{rec.void_reason}</span> : undefined}
            chevron={false}
          />
        </GroupedList>
      )}

      <GroupedList>
        {resultado && (
          <ListRow title="Resultado" value={<span className={`font-medium ${RESULTADO_CLASE[resultado]} ${anulado ? 'line-through' : ''}`}>{ETIQUETA_RESULTADO[resultado]}</span>} chevron={false} />
        )}
        {datos.filter(([, v]) => v).map(([label, v]) => (
          <ListRow key={label} title={label} value={<span className={anulado ? 'line-through' : undefined}>{v}</span>} chevron={false} />
        ))}
        {rec.document?.url && (
          <ListRow title="Ver foto del documento" onClick={() => window.open(rec.document!.url, '_blank', 'noopener,noreferrer')} tint />
        )}
        {rec.notes && (
          <ListRow title="Notas" subtitle={<span className="whitespace-normal">{rec.notes}</span>} chevron={false} />
        )}
      </GroupedList>

      {puedeModificar && (
        <GroupedList footer="No se borra nada: las correcciones y la anulación quedan en el historial.">
          <ListRow title="Corregir" tint chevron={false} onClick={() => onCorregir(rec)} />
          <ListRow title="Anular registro" destructive chevron={false} onClick={() => onAnular(rec)} />
        </GroupedList>
      )}

      <GroupedList header="Historial de cambios">
        {isLoading ? (
          <ListRow title={<span className="text-label-2">Cargando…</span>} chevron={false} />
        ) : !historial?.length ? (
          <ListRow title={<span className="text-label-2">Sin cambios registrados</span>} chevron={false} />
        ) : historial.map((h) => {
          const lineas = lineasDeAuditoria(h, fechaCorta);
          return (
            <li key={h.id} className="border-b border-separator px-4 py-[11px] last:border-b-0">
              <div className="flex items-baseline justify-between gap-3">
                <span className={`text-[17px] leading-[22px] ${h.action === 'anulacion' ? 'text-sys-red-text' : 'text-label'}`}>
                  {TITULO_ACCION_MEDICA[h.action]}
                </span>
                <span className="shrink-0 text-[15px] leading-5 text-label-2">{fechaCorta(h.created_at)} · {horaCorta(h.created_at)}</span>
              </div>
              <p className="mt-0.5 text-[15px] leading-5 text-label-2">{h.user_name ?? 'Usuario eliminado'}{h.user_vet_license ? ` · Mat. ${h.user_vet_license}` : ''}</p>

              {lineas.length > 0 && (
                <ul className="mt-1.5 space-y-0.5">
                  {lineas.map((l) => (
                    <li key={l.campo} className="text-[15px] leading-5 text-label">
                      <span className="text-label-2">{l.campo}: </span>
                      {h.action === 'anulacion'
                        ? l.despues
                        : <><span className="text-label-2 line-through">{l.antes ?? 'vacío'}</span> → {l.despues ?? 'vacío'}</>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </GroupedList>
    </Sheet>
  );
}

/* ─── Main Page ─── */

function PedigreeSectionWrapper({ horse, isOwner, isAdmin }: { horse: import('@/types').Horse; isOwner: boolean; isAdmin: boolean }) {
  const canEdit = isOwner || isAdmin;
  return <PedigreeSection horse={horse} canEdit={canEdit} />;
}

/* ─── Financial Dashboard ─── */

function FinancialDashboard({
  financial,
  onExportCSV,
}: {
  financial: import('@/hooks/use-financial-summary').FinancialSummary | undefined;
  onExportCSV: () => void;
}) {
  if (!financial) {
    return <div className="h-40 animate-pulse rounded-[26px] bg-surface" aria-busy="true" />;
  }

  if (financial.total === 0 && financial.monthly.length === 0) {
    return (
      <div className="rounded-[26px] bg-surface px-6 py-10 text-center">
        <Banknote className="mx-auto h-10 w-10 text-label-3" strokeWidth={1.5} />
        <p className="mt-3 text-[17px] font-semibold text-label">Sin gastos todavía</p>
        <p className="mt-1 text-[15px] text-label-2">Los gastos que cargues aparecen acá por categoría.</p>
      </div>
    );
  }

  const maxMonthly = Math.max(...financial.monthly.map((m) => m.total), 1);
  const maxCategory = Math.max(...financial.by_category.map((c) => c.total), 1);
  const colorDe = (c?: string | null) => CATEGORY_COLORS[c ?? ''] ?? 'var(--sys-gray)';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[26px] bg-surface p-4">
          <p className="text-[15px] font-semibold text-label-2">Total</p>
          <p className="big-number mt-2 truncate text-label">{formatMoney(financial.total)}</p>
        </div>
        <div className="rounded-[26px] bg-surface p-4">
          <p className="text-[15px] font-semibold text-label-2">Promedio mensual</p>
          <p className="big-number mt-2 truncate text-label">{formatMoney(financial.average_monthly)}</p>
        </div>
      </div>

      {financial.by_category.length > 0 && (
        <GroupedList header="Por categoría">
          {financial.by_category.map((c) => {
            const cat = EXPENSE_CATEGORIES.find((x) => x.value === c.category);
            const CatIcon = cat?.Icon ?? Package;
            const pct = financial.total ? (c.total / financial.total) * 100 : 0;
            return (
              <ListRow
                key={c.category}
                leading={<IconTile color={colorDe(c.category)} size={30}><CatIcon size={16} /></IconTile>}
                title={cat?.label ?? c.category}
                subtitle={
                  <span className="mt-1 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
                      <span className="block h-full rounded-full" style={{ width: `${(c.total / maxCategory) * 100}%`, backgroundColor: colorDe(c.category) }} />
                    </span>
                    <span className="w-11 shrink-0 text-right tabular-nums">{pct.toFixed(0)} %</span>
                  </span>
                }
                value={formatMoney(c.total)}
                chevron={false}
              />
            );
          })}
        </GroupedList>
      )}

      {financial.monthly.length > 0 && (
        <section>
          <h3 className="group-header mb-2 pl-5">Mes a mes</h3>
          <div className="space-y-2.5 rounded-[26px] bg-surface p-4">
            {financial.monthly.slice(0, 12).map((m) => {
              const [year, month] = m.month.split('-');
              const label = new Date(Number(year), Number(month) - 1).toLocaleDateString('es-AR', { month: 'short', year: '2-digit' }).replace('.', '');
              return (
                <div key={m.month} className="flex items-center gap-3">
                  <span className="w-14 shrink-0 text-[13px] text-label-2">{label}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-fill">
                    <span className="block h-full rounded-full bg-[var(--sys-blue)]" style={{ width: `${(m.total / maxMonthly) * 100}%` }} />
                  </span>
                  <span className="w-24 shrink-0 text-right text-[13px] font-semibold tabular-nums text-label">{formatMoney(m.total)}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {financial.recent_expenses.length > 0 && (
        <GroupedList header="Últimos gastos">
          {financial.recent_expenses.map((exp) => {
            const cat = EXPENSE_CATEGORIES.find((x) => x.value === exp.expense_category);
            const CatIcon = cat?.Icon ?? Package;
            return (
              <ListRow
                key={exp.id}
                leading={<IconTile color={colorDe(exp.expense_category)} size={30}><CatIcon size={16} /></IconTile>}
                title={exp.description}
                subtitle={[cat?.label, fechaCorta(exp.date)].filter(Boolean).join(' · ')}
                value={<span className="font-semibold text-label">{formatMoney(exp.amount, exp.currency === 'USD' ? 'USD' : 'ARS')}</span>}
                chevron={false}
              />
            );
          })}
        </GroupedList>
      )}

      <GroupedList>
        <ListRow title="Exportar gastos (CSV)" onClick={onExportCSV} chevron={false} tint />
      </GroupedList>
    </div>
  );
}

const CONTENT_TABS = ['ficha', 'historial', 'medico', 'reproduccion', 'rutina', 'finanzas', 'fotos', 'galeria'] as const;
type ContentTab = (typeof CONTENT_TABS)[number];

export default function HorseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { user, can } = useAuth();
  const toast = useToast();

  const { data: horse, isLoading, error } = useHorse(id);
  const { data: ownership } = useHorseOwnership(id);
  const { data: events } = useEventsByHorse(id);
  // Solo propietario, establecimiento y admin ven la plata: el resto ni la pide (daría 403).
  const { data: financial } = useFinancialSummary(id, rolVeFinanzas(user?.role ?? ''));
  // Solo el admin ve el listado entero de personas; el resto busca por email exacto.
  const esAdmin = user?.role === 'admin';
  const { data: propietarios } = usePropietarios(esAdmin);
  const { data: vets } = useHorseVets(id);
  const { data: veterinarios } = useVeterinarios(esAdmin);
  const assignVet = useAssignVet(id);
  const removeVet = useRemoveVet(id);
  const { data: assignees } = useHorseAssignees(id);
  const assignMember = useAssignMember(id);
  const removeMember = useRemoveMember(id);
  const { data: documents } = useHorseDocuments(id);
  const uploadDoc = useUploadDocument(id);
  const deleteDoc = useDeleteDocument(id);
  const { data: weightRecords } = useWeightRecords(id);
  const addWeight = useAddWeightRecord(id);
  const deleteWeight = useDeleteWeightRecord(id);
  const { data: activityPhotos } = useActivityPhotos(id);
  const uploadActivityPhoto = useUploadActivityPhoto(id);
  const { data: movements } = useHorseMovements(id);
  const deleteActivityPhoto = useDeleteActivityPhoto(id);
  const { data: medicalRecords } = useMedicalRecords(id);
  // La reproducción es del haras y del veterinario: sin acceso (`ve`) no se pide la ficha (daría 403) ni hay pestaña.
  const { data: accesoRepro, isLoading: cargandoAccesoRepro } = useAccesoReproduccion(!!user && user.role !== 'jinete' && user.role !== 'peon');
  const { data: fichaRepro, isLoading: cargandoFichaRepro } = useFichaReproduccion(id, accesoRepro?.ve === true);
  const cargandoRepro = cargandoAccesoRepro || cargandoFichaRepro;
  const addMedical = useAddMedicalRecord(id);
  const anularMedical = useAnularMedicalRecord(id);
  const corregirMedical = useCorregirMedicalRecord(id);
  const deleteHorse = useDeleteHorse();
  const deleteEvent = useDeleteEvent();
  const updateEvent = useUpdateEvent();
  const transferHorse = useTransferHorse();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [editingEvent, setEditingEvent] = useState<Event | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferOwnerId, setTransferOwnerId] = useState('');
  const [transferOwnerName, setTransferOwnerName] = useState('');
  const [transferError, setTransferError] = useState('');
  const [showAssignVet, setShowAssignVet] = useState(false);
  const [selectedVetId, setSelectedVetId] = useState('');
  const [selectedVetName, setSelectedVetName] = useState('');
  const cerrarTransfer = () => { setShowTransfer(false); setTransferOwnerId(''); setTransferOwnerName(''); setTransferError(''); };
  const cerrarAssignVet = () => { setShowAssignVet(false); setSelectedVetId(''); setSelectedVetName(''); assignVet.reset(); };
  const [showAssignTeam, setShowAssignTeam] = useState(false);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const docInputRef = useRef<HTMLInputElement>(null);
  const activityPhotoInputRef = useRef<HTMLInputElement>(null);
  const [activityPhotoType, setActivityPhotoType] = useState('otro');
  const [showAddWeight, setShowAddWeight] = useState(false);
  const [newWeight, setNewWeight] = useState('');
  const [newWeightDate, setNewWeightDate] = useState(() => hoyISO());
  const [newBodyCondition, setNewBodyCondition] = useState('');
  const [newWeightNotes, setNewWeightNotes] = useState('');
  const [showQR, setShowQR] = useState(false);
  const [showMas, setShowMas] = useState(false);
  // Desde Hoy (?tab=medico) o un aviso (?tab=reproduccion) se cae directo en la pestaña.
  // El ?tab= manda cada vez que cambia (ajuste de estado en el render, sin efecto).
  const tabParam = useSearchParams().get('tab');
  const [contentTab, setContentTab] = useState<ContentTab>(() =>
    CONTENT_TABS.includes(tabParam as ContentTab) ? (tabParam as ContentTab) : 'ficha');
  const [tabParamVisto, setTabParamVisto] = useState(tabParam);
  if (tabParam !== tabParamVisto) {
    setTabParamVisto(tabParam);
    if (CONTENT_TABS.includes(tabParam as ContentTab)) setContentTab(tabParam as ContentTab);
  }
  const [showAddMedical, setShowAddMedical] = useState(false);
  const [medicalEditando, setMedicalEditando] = useState<MedicalRecord | null>(null);
  const [medicalForm, setMedicalForm] = useState<CreateMedicalRecordDto>({
    type: 'vacuna', name: '', date: hoyISO(),
  });

  const canEdit = can('horses', 'update');
  // El propietario no ve el equipo del caballo: lo arma quien gestiona el lugar.
  const veEquipo = !!user && user.role !== 'propietario';
  const { data: orgMembers } = useHorseOrgMembers(id, canEdit && veEquipo);

  const canDelete = can('horses', 'delete');
  const canCreateEvent = can('events', 'create');
  const canEditEvent = can('events', 'update');
  const canDeleteEvent = can('events', 'delete');
  const isOwner = horse && user && horse.owner_id === user.id;
  const [verAuditoria, setVerAuditoria] = useState(false);
  const { exportar, cargando: exportando } = useExportarLibreta(id, horse?.name ?? '');
  // La auditoría la ven los propietarios (principal o copropietarios) y el admin.
  const veAuditoria = !!user && (user.role === 'admin' || !!isOwner
    || (ownership ?? []).some((o) => o.user_id === user.id));
  const exportaLibreta = !!user && user.role !== 'jinete' && user.role !== 'peon';

  const handleShare = async () => {
    try {
      const { data } = await api.post(`/horses/${id}/share`);
      const link = `${PUBLIC_BASE}/historial/${data.token}`;
      await navigator.clipboard.writeText(link);
      toast.success('Enlace copiado al portapapeles', { title: 'Válido 72 horas' });
    } catch {
      toast.error('No se pudo generar el enlace.');
    }
  };

  const handleExportCSV = async () => {
    const token = localStorage.getItem('token');
    const baseUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api');
    const url = `${baseUrl}/horses/${id}/expenses/export`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gastos-${horse?.name ?? id}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const handleTransfer = async () => {
    if (!transferOwnerId) return;
    setTransferError('');
    try {
      await transferHorse.mutateAsync({ id, new_owner_id: transferOwnerId });
      cerrarTransfer();
    } catch {
      setTransferError('No se pudo transferir el caballo. Verificá que el propietario exista.');
    }
  };

  /* ─── Loading ─── */
  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-fill border-t-tint" />
      </div>
    );
  }

  /* ─── Error / Not Found ─── */
  if (error || !horse) {
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-[17px] text-label-2">No se encontró el caballo</p>
        <Link href="/caballos" className="text-sm font-medium text-[var(--color-primary)] hover:underline">
          Volver a caballos
        </Link>
      </div>
    );
  }

  const sortedEvents = events
    ? [...events].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    : [];

  const galleryEvents = sortedEvents.filter((ev) => (ev.photos?.length ?? 0) > 0);


  const chip = chipSanitario(horse.health);
  const dato = datoCaballo(horse);
  const verFinanzas = horse.puede_ver_finanzas ?? rolVeFinanzas(user?.role ?? '');
  // Historial médico (libreta y eventos de salud): cargan veterinario, establecimiento y admin;
  // el propietario solo si el caballo no tiene veterinario; encargado, jinete y peón leen.
  const puedeMedico = cargaMedico(user?.role, horse);
  const motivoSoloLectura = puedeMedico ? undefined
    : user?.role === 'propietario'
      ? 'Este caballo tiene veterinario asignado: el historial médico lo carga el veterinario.'
      : 'Tu rol solo ve el historial médico.';
  const tiposEvento = tiposQueCarga(typeOptions, user?.role, puedeMedico);
  const rutina = permisoRutina(user?.role, horse);
  const numeroYDato = [horse.internal_number ? `N.º ${horse.internal_number}` : null, dato].filter(Boolean).join(' · ');
  const debeDueno = (horse.owner_balance?.saldos ?? []).filter((s) => s.debe > 0).map((s) => formatMoney(s.debe, s.currency)).join(' + ');
  // Pestaña Reproducción: si está en el plantel o tiene servicios (como yegua o como padrillo).
  const verRepro = !!fichaRepro && (!!fichaRepro.perfil || fichaRepro.ciclos.length > 0 || fichaRepro.servicios_padrillo.length > 0);
  const tabActiva: ContentTab =
    (contentTab === 'finanzas' && !verFinanzas) || (contentTab === 'reproduccion' && !verRepro && !cargandoRepro) ? 'ficha' : contentTab;
  const enFotos = tabActiva === 'fotos' || tabActiva === 'galeria';
  const puedeVerVets = isOwner || user?.role === 'admin';
  const cerrarMas = () => setShowMas(false);
  const fotosCount = (activityPhotos?.length ?? 0) + galleryEvents.length;

  return (
    <div className="pb-8">

      {/* Confirmación eliminar caballo */}
      {confirmDelete && (
        <ConfirmDialog
          title={`¿Eliminar a ${horse.name}?`}
          message="Esta acción no se puede deshacer. Se eliminarán todos los eventos asociados."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => {
            await deleteHorse.mutateAsync(horse.id);
            router.push('/caballos');
          }}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {showCreateEvent && (
        <CreateEventModal horseId={horse.id} horseName={horse.name} tipos={tiposEvento} onClose={() => setShowCreateEvent(false)} />
      )}

      {editingEvent && <EditEventModal event={editingEvent} tipos={tiposEvento} onClose={() => setEditingEvent(null)} />}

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

      {/* ─── Más (hoja de acciones): reemplaza los cinco botones de colores ─── */}
      <Sheet open={showMas} onClose={cerrarMas} title={horse.name} size="sm" bodyClassName="space-y-4 px-4 pb-6 pt-2">
        <GroupedList>
          <ListRow title="Compartir historial" subtitle="Copia un enlace válido 72 horas" chevron={false} tint
            onClick={() => { cerrarMas(); handleShare(); }} />
          {horse.public_token && (
            <ListRow title="Código QR" subtitle="Perfil público permanente" chevron={false} tint
              onClick={() => { cerrarMas(); setShowQR(true); }} />
          )}
          {isOwner && (
            <ListRow title="Transferir" subtitle="Pasarlo a otro propietario" chevron={false} tint
              onClick={() => { cerrarMas(); setShowTransfer(true); }} />
          )}
        </GroupedList>
        {canDelete && (
          <GroupedList>
            <ListRow title="Eliminar caballo" chevron={false} destructive
              onClick={() => { cerrarMas(); setConfirmDelete(true); }} />
          </GroupedList>
        )}
      </Sheet>

      {/* ─── Registrar peso ─── */}
      <Sheet
        open={showAddWeight}
        onClose={() => setShowAddWeight(false)}
        title="Agregar peso"
        size="sm"
        confirmDisabled={!newWeight || addWeight.isPending}
        confirmLoading={addWeight.isPending}
        onConfirm={async () => {
          if (!newWeight) return;
          await addWeight.mutateAsync({
            weight_kg: newWeight,
            body_condition: newBodyCondition ? parseInt(newBodyCondition) : undefined,
            date: newWeightDate,
            notes: newWeightNotes || undefined,
          });
          setNewWeight(''); setNewBodyCondition(''); setNewWeightNotes('');
          setShowAddWeight(false);
        }}
        bodyClassName="px-4 pb-6 pt-2"
      >
        <FormGroup>
          <FormRow label="Peso (kg)" htmlFor="peso-kg">
            <input id="peso-kg" type="number" step="0.1" min="1" inputMode="decimal" value={newWeight} onChange={(e) => setNewWeight(e.target.value)} placeholder="450" className="field-input text-right" />
          </FormRow>
          <FormRow label="Condición" htmlFor="peso-cc">
            <input id="peso-cc" type="number" min="1" max="9" value={newBodyCondition} onChange={(e) => setNewBodyCondition(e.target.value)} placeholder="1 a 9" className="field-input text-right" />
          </FormRow>
          <FormRow label="Fecha" htmlFor="peso-fecha">
            <input id="peso-fecha" type="date" value={newWeightDate} onChange={(e) => setNewWeightDate(e.target.value)} className="field-input text-right" />
          </FormRow>
          <FormRow label="Notas" htmlFor="peso-notas" stacked>
            <textarea id="peso-notas" rows={2} value={newWeightNotes} onChange={(e) => setNewWeightNotes(e.target.value)} placeholder="Opcional" className="field-input !min-h-0 resize-none" />
          </FormRow>
        </FormGroup>
      </Sheet>

      {/* ─── Asignar veterinario ─── */}
      <Sheet
        open={showAssignVet}
        onClose={cerrarAssignVet}
        title="Asignar veterinario"
        description={`Va a poder ver y cargar los registros de ${horse.name}.`}
        size="sm"
        confirmDisabled={!selectedVetId || assignVet.isPending}
        confirmLoading={assignVet.isPending}
        onConfirm={async () => {
          if (!selectedVetId) return;
          await assignVet.mutateAsync(selectedVetId);
          cerrarAssignVet();
        }}
        bodyClassName="px-4 pb-6 pt-2"
      >
        {!esAdmin ? (
          <FormGroup footer={assignVet.isError
            ? <span className="text-sys-red-text">No se pudo asignar el veterinario.</span>
            : 'Escribí el email con el que el veterinario se registró en HandicApp.'}>
            <BuscarPersonaPorEmail
              id="vet-email"
              role="veterinario"
              value={selectedVetId ? { id: selectedVetId, name: selectedVetName } : null}
              onChange={(p) => { setSelectedVetId(p?.id ?? ''); setSelectedVetName(p?.name ?? ''); }}
              descartar={(p) => (vets?.some((a) => a.user_id === p.id) ? 'Ya está asignado a este caballo.' : null)}
            />
          </FormGroup>
        ) : !veterinarios?.length ? (
          <p className="px-4 py-6 text-center text-[15px] text-label-2">No hay veterinarios registrados.</p>
        ) : (
          <FormGroup footer={assignVet.isError ? <span className="text-sys-red-text">No se pudo asignar el veterinario.</span> : undefined}>
            <FormRow label="Veterinario" htmlFor="vet-sel">
              <select id="vet-sel" value={selectedVetId} onChange={(e) => setSelectedVetId(e.target.value)} className="field-input text-right">
                <option value="">Elegir</option>
                {veterinarios
                  .filter((v) => !vets?.some((assigned) => assigned.user_id === v.id))
                  .map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </select>
            </FormRow>
          </FormGroup>
        )}
      </Sheet>

      {/* ─── Asignar equipo ─── */}
      <Sheet
        open={showAssignTeam}
        onClose={() => setShowAssignTeam(false)}
        title="Asignar al equipo"
        description="Jinetes y peones solo ven los caballos que les asignes."
        size="sm"
        confirmDisabled={!selectedMemberId || assignMember.isPending}
        confirmLoading={assignMember.isPending}
        onConfirm={async () => {
          if (!selectedMemberId) return;
          await assignMember.mutateAsync(selectedMemberId);
          setShowAssignTeam(false);
          setSelectedMemberId('');
        }}
        bodyClassName="px-4 pb-6 pt-2"
      >
        {!orgMembers?.length ? (
          <p className="px-4 py-6 text-center text-[15px] text-label-2">No hay jinetes, peones ni encargados en la organización de este caballo.</p>
        ) : (
          <FormGroup footer={assignMember.isError ? <span className="text-sys-red-text">No se pudo asignar la persona.</span> : undefined}>
            <FormRow label="Persona" htmlFor="miembro-sel">
              <select id="miembro-sel" value={selectedMemberId} onChange={(e) => setSelectedMemberId(e.target.value)} className="field-input text-right">
                <option value="">Elegir</option>
                {orgMembers
                  .filter((m) => !assignees?.some((a) => a.user_id === m.user_id))
                  .map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.name} · {orgRoleLabel[m.role_in_org] ?? m.role_in_org}</option>
                  ))}
              </select>
            </FormRow>
          </FormGroup>
        )}
      </Sheet>

      {/* ─── Transferir ─── */}
      <Sheet
        open={showTransfer}
        onClose={cerrarTransfer}
        title={`Transferir a ${horse.name}`}
        description="No se puede deshacer y queda en el historial."
        size="sm"
        confirmDisabled={!transferOwnerId || transferHorse.isPending}
        confirmLoading={transferHorse.isPending}
        onConfirm={handleTransfer}
        bodyClassName="px-4 pb-6 pt-2"
      >
        <FormGroup footer={transferError
          ? <span className="text-sys-red-text">{transferError}</span>
          : !esAdmin ? 'Escribí el email con el que el nuevo dueño se registró en HandicApp.' : undefined}>
          {esAdmin ? (
            <FormRow label="Nuevo dueño" htmlFor="transfer-sel">
              <select id="transfer-sel" value={transferOwnerId} onChange={(e) => setTransferOwnerId(e.target.value)} className="field-input text-right">
                <option value="">Elegir</option>
                {propietarios?.filter((p) => p.id !== horse?.owner_id).map((p) => (
                  <option key={p.id} value={p.id}>{p.name} · {p.email}</option>
                ))}
              </select>
            </FormRow>
          ) : (
            <BuscarPersonaPorEmail
              id="transfer-email"
              role="propietario"
              value={transferOwnerId ? { id: transferOwnerId, name: transferOwnerName } : null}
              onChange={(p) => { setTransferOwnerId(p?.id ?? ''); setTransferOwnerName(p?.name ?? ''); setTransferError(''); }}
              descartar={(p) => (p.id === horse.owner_id ? 'Ese email es el del dueño actual.' : null)}
            />
          )}
        </FormGroup>
      </Sheet>

      {/* ─── Código QR ─── */}
      {horse.public_token && (
        <Sheet open={showQR} onClose={() => setShowQR(false)} title="Código QR" size="sm" bodyClassName="px-4 pb-6 pt-2">
          <div className="flex flex-col items-center gap-4 rounded-[26px] bg-surface p-6">
            <div className="rounded-[18px] bg-white p-3">
              <QRCode value={`${PUBLIC_BASE}/caballo/${horse.public_token}`} size={200} fgColor="#000000" bgColor="#ffffff" />
            </div>
            <div className="text-center">
              <p className="text-[17px] font-semibold text-label">Escaneá para ver a {horse.name}</p>
              <p className="mt-0.5 text-[15px] text-label-2">El perfil es público y permanente</p>
            </div>
          </div>
          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                const svg = document.querySelector('#qr-modal svg') as SVGElement;
                if (!svg) return;
                const svgData = new XMLSerializer().serializeToString(svg);
                const canvas = document.createElement('canvas');
                canvas.width = 400; canvas.height = 400;
                const ctx = canvas.getContext('2d')!;
                const img = new window.Image();
                img.onload = () => {
                  ctx.fillStyle = '#ffffff';
                  ctx.fillRect(0, 0, 400, 400);
                  ctx.drawImage(img, 0, 0, 400, 400);
                  const a = document.createElement('a');
                  a.download = `qr-${horse.name}.png`;
                  a.href = canvas.toDataURL();
                  a.click();
                };
                img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
              }}
              className="btn-primary h-[52px] w-full text-[17px]"
            >
              Descargar QR
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(`${PUBLIC_BASE}/caballo/${horse.public_token}`);
                toast.success('Enlace copiado');
              }}
              className="btn-secondary h-[52px] w-full text-[17px]"
            >
              Copiar enlace
            </button>
          </div>
          <div id="qr-modal" className="hidden">
            <QRCode value={`${PUBLIC_BASE}/caballo/${horse.public_token}`} size={400} fgColor="#000000" bgColor="#ffffff" />
          </div>
        </Sheet>
      )}

      {/* ─── Foto a sangre con botones de vidrio ─── */}
      <div className="relative -mx-4 h-[420px] overflow-hidden bg-fill sm:-mx-6 md:mx-0 md:mt-2 md:h-[380px] md:rounded-[28px]">
        <FotoCaballo
          url={horse.image_url ? cldTransform(horse.image_url, { width: 1200 }) : null}
          name={horse.name}
          iconSize={96}
          className="absolute inset-0 h-full w-full"
        />
        <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.28)_0%,rgba(0,0,0,0)_28%,rgba(0,0,0,0)_50%,rgba(0,0,0,0.66)_100%)]" />

        <div className="absolute inset-x-4 top-[max(12px,env(safe-area-inset-top))] flex items-center justify-between">
          <Link href="/caballos" aria-label="Volver a Caballos" className="glass-button">
            <ChevronAtras className="h-[17px] w-[10px]" />
          </Link>
          <div className="flex items-center gap-2">
            {canEdit && (
              <Link href={`/caballos?edit=${horse.id}`} className="glass flex h-11 items-center rounded-full px-4 text-[17px] font-semibold text-label">
                Editar
              </Link>
            )}
            <button type="button" onClick={() => setShowMas(true)} aria-label="Más acciones" className="glass-button">
              <IconMas size={22} />
            </button>
          </div>
        </div>

        <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3 text-white">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-1.5">
              {chip && <EstadoChip tono={chip.tono} vidrio>{chip.label}</EstadoChip>}
            </div>
            <h1 className="truncate text-[34px] font-bold leading-[41px] tracking-[-0.02em]">{horse.name}</h1>
            {numeroYDato && <p className="truncate text-[15px] text-white/85">{numeroYDato}</p>}
          </div>
          <button
            type="button"
            onClick={() => setContentTab('fotos')}
            className="glass flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[15px] font-semibold text-label"
          >
            Fotos{fotosCount > 0 && <span className="text-label-2">{fotosCount}</span>}
          </button>
        </div>
      </div>

      {/* ─── Pestañas ─── */}
      <div className="mt-4 space-y-6">
        <Segmented<ContentTab>
          ariaLabel="Secciones del caballo"
          value={enFotos ? 'fotos' : tabActiva}
          onChange={(v) => setContentTab(v)}
          scroll
          options={[
            { value: 'ficha', label: 'Ficha' },
            { value: 'historial', label: 'Historial' },
            { value: 'medico', label: 'Sanidad' },
            ...(verRepro ? [{ value: 'reproduccion' as const, label: 'Reproducción' }] : []),
            { value: 'rutina', label: 'Rutina' },
            ...(verFinanzas ? [{ value: 'finanzas' as const, label: 'Finanzas' }] : []),
            ...(enFotos ? [{ value: 'fotos' as const, label: 'Fotos' }] : []),
          ]}
        />

        {/* ─── Ficha ─── */}
        {tabActiva === 'ficha' && (
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <div className="space-y-6">
              <GroupedList header="Datos">
                {horse.internal_number && <ListRow title="Número" value={horse.internal_number} chevron={false} />}
                {horse.breed && <ListRow title="Raza" value={horse.breed.name} chevron={false} />}
                {horse.activity && <ListRow title="Actividad" value={horse.activity.name} chevron={false} />}
                {horse.birth_date && <ListRow title="Nacimiento" value={fechaLarga(horse.birth_date)} chevron={false} />}
                {horse.color && <ListRow title="Pelaje" value={horse.color} chevron={false} />}
                {horse.owner && <ListRow title="Propietario" value={horse.owner.name} chevron={false} />}
                {horse.establishment && <ListRow title="Establecimiento" value={horse.establishment.name} chevron={false} />}
                {horse.field_name && <ListRow title="Campo" value={horse.field_name} chevron={false} />}
                {horse.lot_name && <ListRow title="Lote" value={horse.lot_name} chevron={false} />}
                <ListRow title="Cargado" value={fechaLarga(horse.created_at)} chevron={false} />
              </GroupedList>

              {/* Quien gestiona la caballeriza: cómo ubicar al dueño y si está al día. */}
              {horse.owner_contact && (
                <GroupedList header="Dueño">
                  <ListRow
                    leading={<Avatar name={horse.owner_contact.name ?? '?'} size="sm" />}
                    title={horse.owner_contact.name ?? 'Sin nombre'}
                    subtitle={[horse.owner_contact.phone, horse.owner_contact.email].filter(Boolean).join(' · ') || undefined}
                    chevron={false}
                  />
                  {horse.owner_balance && (
                    <ListRow
                      href="/facturacion"
                      title="Cuenta corriente"
                      value={debeDueno
                        ? <span className="font-semibold tabular-nums text-label">Debe {debeDueno}</span>
                        : <span className="font-semibold text-sys-green-text">Al día</span>}
                    />
                  )}
                </GroupedList>
              )}

              <GroupedList header="Identificación oficial" footer="Abre la consulta de SENASA con el RENSPA ya copiado.">
                <FilasIdentificacion microchip={horse.microchip} renspa={horse.renspa} renspaCaballeriza={horse.organizacion_renspa} />
              </GroupedList>

              {ownership && ownership.length > 0 && (
                <GroupedList header="Tenencia">
                  {ownership.map((o) => (
                    <ListRow
                      key={o.id}
                      leading={<Avatar name={o.user?.name} size="sm" />}
                      title={o.user?.name ?? 'Sin nombre'}
                      value={o.percentage != null ? `${Number(o.percentage)} %` : undefined}
                      chevron={false}
                    />
                  ))}
                </GroupedList>
              )}

              <GroupedList
                header="Peso y condición"
                headerAction={canEdit ? <button type="button" onClick={() => setShowAddWeight(true)} className="text-[15px] text-tint">Agregar</button> : undefined}
              >
                {!weightRecords?.length ? (
                  <ListRow title={<span className="text-label-2">Sin registros de peso</span>} chevron={false} />
                ) : weightRecords.slice(0, 6).map((r, i) => (
                  <ListRow
                    key={r.id}
                    title={<span className={i === 0 ? 'font-semibold' : undefined}>{Number(r.weight_kg)} kg</span>}
                    subtitle={r.body_condition ? `Condición ${r.body_condition} de 9` : undefined}
                    chevron={false}
                    trailing={
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-[15px] text-label-2">{fechaCorta(r.date)}</span>
                        {canEdit && (
                          <button type="button" onClick={() => deleteWeight.mutate(r.id)} aria-label="Borrar registro" className="flex h-7 w-7 items-center justify-center rounded-full text-label-3 hover:bg-fill hover:text-sys-red-text">
                            <X className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    }
                  />
                ))}
              </GroupedList>
            </div>

            <div className="space-y-6">
              {puedeVerVets && (
                <GroupedList
                  header="Veterinarios"
                  headerAction={<button type="button" onClick={() => { setSelectedVetId(''); setShowAssignVet(true); }} className="text-[15px] text-tint">Asignar</button>}
                >
                  {!vets?.length ? (
                    <ListRow title={<span className="text-label-2">Sin veterinarios asignados</span>} chevron={false} />
                  ) : vets.map((v) => (
                    <ListRow
                      key={v.id}
                      leading={<Avatar name={v.user?.name} size="sm" />}
                      title={v.user?.name}
                      subtitle={v.user?.email}
                      chevron={false}
                      trailing={<button type="button" onClick={() => removeVet.mutate(v.user_id)} className="shrink-0 text-[15px] text-sys-red-text">Quitar</button>}
                    />
                  ))}
                </GroupedList>
              )}

              {veEquipo && (canEdit || (assignees && assignees.length > 0)) && (
                <GroupedList
                  header="Equipo"
                  headerAction={canEdit ? <button type="button" onClick={() => { setSelectedMemberId(''); setShowAssignTeam(true); }} className="text-[15px] text-tint">Asignar</button> : undefined}
                  footer={!assignees?.length ? 'Jinetes y peones solo ven los caballos que les asignes.' : undefined}
                >
                  {!assignees?.length ? (
                    <ListRow title={<span className="text-label-2">Sin personas asignadas</span>} chevron={false} />
                  ) : assignees.map((m) => (
                    <ListRow
                      key={m.id}
                      leading={<Avatar name={m.user?.name} size="sm" />}
                      title={m.user?.name}
                      subtitle={<RoleBadge role={m.user?.role ?? m.role ?? 'assignee'} size="sm" />}
                      chevron={false}
                      trailing={canEdit ? (
                        <button type="button" onClick={() => removeMember.mutate(m.user_id)} className="shrink-0 text-[15px] text-sys-red-text">Quitar</button>
                      ) : undefined}
                    />
                  ))}
                </GroupedList>
              )}

              <GroupedList
                header="Archivo"
                headerAction={canEdit ? (
                  <>
                    <input ref={docInputRef} type="file" accept=".pdf,image/*" className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        await uploadDoc.mutateAsync({ file, name: file.name });
                        e.target.value = '';
                      }}
                    />
                    <button type="button" onClick={() => docInputRef.current?.click()} className="text-[15px] text-tint">
                      {uploadDoc.isPending ? 'Subiendo…' : 'Subir'}
                    </button>
                  </>
                ) : undefined}
              >
                {!documents?.length ? (
                  <ListRow title={<span className="text-label-2">Sin documentos</span>} chevron={false} />
                ) : documents.map((doc) => (
                  <ListRow
                    key={doc.id}
                    leading={<IconTile color="var(--sys-blue)" size={30}><ClipboardList className="h-4 w-4" /></IconTile>}
                    title={<a href={doc.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{doc.name}</a>}
                    chevron={false}
                    trailing={canEdit ? (
                      <button type="button" onClick={() => deleteDoc.mutate(doc.id)} aria-label="Borrar documento" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-label-3 hover:bg-fill hover:text-sys-red-text">
                        <X className="h-4 w-4" />
                      </button>
                    ) : undefined}
                  />
                ))}
              </GroupedList>

              {movements && movements.length > 0 && (
                <section>
                  <h3 className="group-header mb-2 pl-5">Movimientos</h3>
                  <div className="space-y-1 rounded-[26px] bg-surface p-2">
                    {movements.map((m) => <MovementRow key={m.id} movement={m} />)}
                  </div>
                </section>
              )}

              {(exportaLibreta || veAuditoria) && (
                <GroupedList footer={exportaLibreta ? 'Libreta sanitaria con identificación, RENSPA y firmantes, para SENASA u otro sistema.' : undefined}>
                  {exportaLibreta && (
                    <ListRow
                      leading={<IconTile color="var(--sys-green)" size={30}><Share2 className="h-4 w-4" /></IconTile>}
                      title="Exportar libreta"
                      chevron={false}
                      trailing={
                        <span className="flex shrink-0 items-center gap-3">
                          {(['json', 'csv'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => exportar(f)}
                              disabled={!!exportando}
                              className="text-[15px] font-semibold text-tint disabled:opacity-50"
                            >
                              {exportando === f ? 'Preparando…' : f.toUpperCase()}
                            </button>
                          ))}
                        </span>
                      }
                    />
                  )}
                  {veAuditoria && (
                    <ListRow
                      leading={<IconTile color="var(--sys-gray)" size={30}><ShieldCheck className="h-4 w-4" /></IconTile>}
                      title="Auditoría"
                      subtitle="Quién cambió qué, cuándo y desde dónde"
                      onClick={() => setVerAuditoria(true)}
                    />
                  )}
                </GroupedList>
              )}
              {veAuditoria && (
                <HojaAuditoriaCaballo horseId={id} horseName={horse.name} open={verAuditoria} onClose={() => setVerAuditoria(false)} />
              )}
            </div>

            <div className="lg:col-span-2">
              <PedigreeSectionWrapper horse={horse} isOwner={!!isOwner} isAdmin={user?.role === 'admin'} />
            </div>
          </div>
        )}

        {/* ─── Historial ─── */}
        {tabActiva === 'historial' && (
          <section>
            <div className="mb-2.5 flex items-baseline justify-between px-1">
              <h2 className="title-2">Historial</h2>
              {canCreateEvent && tiposEvento.length > 0 && (
                <button type="button" onClick={() => setShowCreateEvent(true)} className="text-[17px] text-tint">Agregar</button>
              )}
            </div>
            {sortedEvents.length === 0 ? (
              <div className="rounded-[26px] bg-surface px-6 py-10 text-center">
                <p className="text-[17px] font-semibold text-label">Sin eventos todavía</p>
                <p className="mt-1 text-[15px] text-label-2">Lo que cargues de {horse.name} aparece acá.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {sortedEvents.map((ev) => {
                  // Salud: la regla médica (lo suyo, o el dueño sin veterinario). Gasto: solo quien ve finanzas.
                  const modifica = puedeModificarEvento(user, horse, ev);
                  return (
                  <EventCard
                    key={ev.id}
                    event={ev}
                    onEdit={canEditEvent && modifica ? setEditingEvent : undefined}
                    onDelete={canDeleteEvent && modifica ? setDeletingEventId : undefined}
                    onTogglePublic={isOwner ? (eid, val) => updateEvent.mutate({ id: eid, is_public: val }) : undefined}
                    canEditMetrics={canEditEvent}
                    currentUserId={user?.id}
                  />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ─── Sanidad ─── */}
        {tabActiva === 'medico' && (
          <MedicalSection
            records={medicalRecords ?? []}
            canEdit={puedeMedico}
            showForm={showAddMedical}
            form={medicalForm}
            onOpenForm={() => setShowAddMedical(true)}
            onCloseForm={() => { setShowAddMedical(false); setMedicalEditando(null); setMedicalForm({ type: 'vacuna', name: '', date: hoyISO() }); }}
            onFormChange={(f) => setMedicalForm((prev) => conVencimientoAutomatico(prev, f))}
            onSubmit={async () => {
              try {
                if (medicalEditando) await corregirMedical.mutateAsync({ original: medicalEditando, form: medicalForm });
                else await addMedical.mutateAsync(medicalForm);
              } catch { return; /* el toast ya avisó; la hoja queda abierta */ }
              setShowAddMedical(false);
              setMedicalEditando(null);
              setMedicalForm({ type: 'vacuna', name: '', date: hoyISO() });
            }}
            onAnular={(rid, motivo) => anularMedical.mutateAsync({ id: rid, motivo })}
            anulando={anularMedical.isPending}
            editando={medicalEditando}
            onCorregir={(rec) => { setMedicalEditando(rec); setMedicalForm(formDesdeRegistro(rec)); setShowAddMedical(true); }}
            motivoSoloLectura={motivoSoloLectura}
            onCertify={(name) => { setMedicalEditando(null); setMedicalForm({ type: 'sanidad', name, date: hoyISO() }); setShowAddMedical(true); }}
            isPending={addMedical.isPending || corregirMedical.isPending}
            horseId={id}
            horseName={horse.name}
          />
        )}

        {/* ─── Reproducción (haras): ciclo de la yegua o servicios del padrillo ─── */}
        {tabActiva === 'reproduccion' && (verRepro && fichaRepro
          ? <FichaReproduccionTab ficha={fichaRepro} />
          : <div className="flex justify-center py-12"><div className="h-6 w-6 animate-spin rounded-full border-[3px] border-fill border-t-tint" /></div>)}

        {/* ─── Rutina (toda la lógica en useRoutine) ─── */}
        {tabActiva === 'rutina' && (
          <RutinaDeHoy
            horseId={horse.id}
            puedeTildar={rutina.puedeTildar}
            tareasPermitidas={rutina.tareas}
            motivoSoloLectura={user?.role === 'propietario' && !rutina.puedeTildar
              ? 'La rutina la carga el equipo del establecimiento donde está. Cada tilde muestra quién la hizo y a qué hora.'
              : undefined}
          />
        )}

        {/* ─── Finanzas ─── */}
        {tabActiva === 'finanzas' && verFinanzas && (
          <FinancialDashboard financial={financial} onExportCSV={handleExportCSV} />
        )}

        {/* ─── Fotos: verificadas + de los eventos ─── */}
        {enFotos && (
          <div className="space-y-6">
            <section>
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3 px-1">
                <h2 className="title-2">Fotos verificadas</h2>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Tipo de actividad"
                    value={activityPhotoType}
                    onChange={(e) => setActivityPhotoType(e.target.value)}
                    className="h-[34px] rounded-full bg-fill px-3 text-[15px] text-label focus:outline-none"
                  >
                    {Object.entries(ACTIVITY_TYPES).map(([v, m]) => <option key={v} value={v}>{m.label}</option>)}
                  </select>
                  <input ref={activityPhotoInputRef} type="file" accept="image/*" capture="environment" className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      await uploadActivityPhoto.mutateAsync({ file, activity_type: activityPhotoType });
                      e.target.value = '';
                    }}
                  />
                  <button type="button" onClick={() => activityPhotoInputRef.current?.click()} className="h-[34px] rounded-full bg-tint px-3.5 text-[15px] font-semibold text-white">
                    {uploadActivityPhoto.isPending ? 'Subiendo…' : 'Sacar foto'}
                  </button>
                </div>
              </div>
              {!activityPhotos?.length ? (
                <p className="flex min-h-[52px] items-center rounded-[26px] bg-surface px-4 text-[17px] text-label-2">Sin fotos todavía</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
                  {activityPhotos.map((p) => {
                    const meta = ACTIVITY_TYPES[p.activity_type] ?? ACTIVITY_TYPES.otro;
                    return (
                      <figure key={p.id} className="group relative">
                        <a href={p.url} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-[14px] bg-fill">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={meta.label} className="h-full w-full object-cover" />
                        </a>
                        <button type="button" onClick={() => deleteActivityPhoto.mutate(p.id)} aria-label="Borrar foto"
                          className="absolute right-1.5 top-1.5 hidden h-6 w-6 items-center justify-center rounded-full bg-black/50 text-white group-hover:flex">
                          <X className="h-3.5 w-3.5" />
                        </button>
                        <figcaption className="mt-1 truncate text-center text-[11px] leading-[13px] text-label-2">
                          {meta.label} · {fechaCorta(p.taken_at)}{p.photographer?.name ? ` · ${p.photographer.name}` : ''}
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              )}
            </section>

            <section>
              <div className="mb-2.5 flex items-baseline justify-between px-1">
                <h2 className="title-2">De los eventos</h2>
                {isOwner && galleryEvents.length > 0 && <span className="text-[13px] text-label-2">Compartí para publicarlas</span>}
              </div>
              {galleryEvents.length === 0 ? (
                <p className="flex min-h-[52px] items-center rounded-[26px] bg-surface px-4 text-[17px] text-label-2">Sin fotos en los eventos</p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {galleryEvents.map((ev) => {
                    const cat = categoriaEvento(ev.type);
                    const fotos = ev.photos!;
                    return (
                      <div key={ev.id} className="overflow-hidden rounded-[26px] bg-surface">
                        <div className={`grid ${fotos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-0.5`}>
                          {fotos.slice(0, 4).map((p, i) => (
                            <div key={p.id} className={`relative bg-fill ${fotos.length === 1 ? 'aspect-video' : 'aspect-square'}`}>
                              {p.file_type === 'video'
                                ? <video src={p.url} className="h-full w-full object-cover" />
                                // eslint-disable-next-line @next/next/no-img-element
                                : <img src={p.url} alt="" className="h-full w-full object-cover" />}
                              {i === 3 && fotos.length > 4 && (
                                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-[20px] font-bold text-white">+{fotos.length - 4}</span>
                              )}
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between gap-2 px-4 py-3">
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold text-label">{cat.label}</p>
                            <p className="text-[13px] text-label-2">{fechaCorta(ev.date)}{ev.is_public ? ' · Publicado' : ''}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
