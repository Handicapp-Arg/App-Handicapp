'use client';

import { useState } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import {
  useAgenda, useCreateAppointment, useUpdateAppointment, useCompleteAppointment, useDeleteAppointment,
  APPOINTMENT_TYPES, AVISOS, AVISO_DEFAULT, type ServiceAppointment,
} from '@/hooks/use-agenda';
import { useHorses } from '@/hooks/use-horses';
import ConfirmDialog from '@/components/confirm-dialog';
import AgendaCalendar, { appointmentDateKey, colorTurno } from '@/components/agenda-calendar';
import { PageHeader } from '@/components/ui/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { SkeletonRow } from '@/components/ui/skeleton';
import { Sheet } from '@/components/nativo/sheet';
import { GroupedList, ListRow, FormGroup, FormRow } from '@/components/nativo/list';
import { Segmented } from '@/components/nativo/controls';
import { IconTilde } from '@/components/nativo/icons';
import { cn } from '@/lib/cn';

const TYPE_OPTIONS = Object.entries(APPOINTMENT_TYPES).map(([value, meta]) => ({ value, label: meta.label }));

function horaDe(iso: string) {
  return new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

/** "Viernes 4 de diciembre" (con año si no es el actual). */
function diaLargo(d: Date) {
  const opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  const s = d.toLocaleDateString('es-AR', opts).replace(',', '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Fila de turno: hora a la izquierda + barrita del color del tipo, título y
 * "Caballo · Tipo · Quién atiende". Tocar la fila edita; el círculo de la
 * derecha marca el turno como hecho.
 */
function FilaTurno({
  appt,
  onComplete,
  onEdit,
}: {
  appt: ServiceAppointment;
  onComplete: (id: string) => void;
  onEdit: (appt: ServiceAppointment) => void;
}) {
  const meta = APPOINTMENT_TYPES[appt.type] ?? APPOINTMENT_TYPES.otro;
  // Mismo subtítulo que la fila del móvil: "Malbec · Dr. García". El
  // profesional es opcional y los turnos viejos lo traen en null.
  const subtitulo = [appt.horse?.name, meta.label, appt.professional?.trim()].filter(Boolean).join(' · ');
  return (
    <li className="group/row flex items-stretch">
      <button
        type="button"
        onClick={() => onEdit(appt)}
        aria-label={`Editar turno: ${appt.title}`}
        className={cn('flex min-w-0 flex-1 items-center gap-3 pl-4 text-left transition hover:bg-[rgba(118,118,128,0.06)] active:bg-fill', appt.completed && 'opacity-55')}
      >
        <span className="flex shrink-0 items-center gap-3 py-3">
          <span className="w-11 text-[15px] font-semibold tabular-nums text-label">{horaDe(appt.scheduled_at)}</span>
          <span aria-hidden="true" className="h-9 w-[3px] rounded-full" style={{ backgroundColor: colorTurno(appt.type) }} />
        </span>
        <span className="min-w-0 flex-1 self-stretch border-b border-separator py-[11px] group-last/row:border-b-0">
          <span className={cn('block truncate text-[17px] leading-[22px] text-label', appt.completed && 'line-through')}>{appt.title}</span>
          {subtitulo && <span className="mt-0.5 block truncate text-[15px] leading-5 text-label-2">{subtitulo}</span>}
          {appt.notes && <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-label-3">{appt.notes}</span>}
        </span>
      </button>
      <span className="flex shrink-0 items-center border-b border-separator pl-1 pr-3 group-last/row:border-b-0">
        {appt.completed ? (
          <span className="flex h-9 w-9 items-center justify-center text-sys-green-text" aria-label="Hecho" role="img">
            <IconTilde size={20} />
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onComplete(appt.id)}
            aria-label="Marcar como hecho"
            title="Marcar como hecho"
            className="group/check flex h-9 w-9 items-center justify-center rounded-full"
          >
            <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full border-2 border-chevron text-transparent transition group-hover/check:border-tint group-hover/check:text-tint">
              <IconTilde size={14} />
            </span>
          </button>
        )}
      </span>
    </li>
  );
}

/** Fecha y hora LOCALES de un ISO, en el formato que piden los inputs date/time. */
function partirFechaLocal(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

/**
 * Una sola hoja para alta y edición: si viene `appt`, el formulario arranca
 * lleno y el submit hace PATCH; si no, POST. Mismos campos y mismas opciones
 * de aviso que el móvil (`AVISOS`). En edición, abajo está "Eliminar turno".
 */
function AppointmentModal({
  horses,
  appt,
  onClose,
  onDelete,
}: {
  horses: { id: string; name: string }[];
  appt?: ServiceAppointment;
  onClose: () => void;
  onDelete?: (id: string) => void;
}) {
  const create = useCreateAppointment();
  const update = useUpdateAppointment();
  const editando = !!appt;
  const inicial = appt ? partirFechaLocal(appt.scheduled_at) : null;

  const [horseId, setHorseId] = useState(appt?.horse_id ?? horses[0]?.id ?? '');
  const [type, setType] = useState(appt?.type ?? 'veterinario');
  const [title, setTitle] = useState(appt?.title ?? '');
  const [date, setDate] = useState(inicial?.date ?? '');
  const [time, setTime] = useState(inicial?.time ?? '09:00');
  const [notes, setNotes] = useState(appt?.notes ?? '');
  const [professional, setProfessional] = useState(appt?.professional ?? '');
  // El aviso arranca en el default del backend: el caso común es querer que
  // avise, no tener que acordarse de pedirlo. Un turno viejo sin el campo
  // (undefined) también cae al default; null es "no avisar" elegido a mano.
  const [aviso, setAviso] = useState<number | null>(
    appt?.remind_hours_before === undefined ? AVISO_DEFAULT : appt.remind_hours_before,
  );

  const pendiente = create.isPending || update.isPending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!horseId || !title || !date) return;
    const scheduled_at = new Date(`${date}T${time}:00`).toISOString();
    const cuerpo = {
      horse_id: horseId,
      type,
      title: title.trim(),
      scheduled_at,
      notes: notes.trim() || null,
      professional: professional.trim() || null,
      remind_hours_before: aviso,
    };
    if (appt) {
      await update.mutateAsync({ id: appt.id, ...cuerpo });
    } else {
      await create.mutateAsync(cuerpo);
    }
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={editando ? 'Editar turno' : 'Nuevo turno'}
      size="lg"
      formId="form-turno"
      confirmLabel={editando ? 'Guardar cambios' : 'Crear turno'}
      confirmDisabled={!title.trim() || !date || !horseId}
      confirmLoading={pendiente}
      bodyClassName="px-4 pb-6 pt-2 sm:px-5"
    >
      <form id="form-turno" onSubmit={handleSubmit} className="space-y-5">
        <FormGroup>
          <div className="ml-4 border-b border-separator pr-4">
            <label htmlFor="turno-titulo" className="sr-only">Título</label>
            <input id="turno-titulo" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Título (ej: Control anual)" className="field-input" />
          </div>
          <FormRow label="Caballo" htmlFor="turno-caballo">
            <select id="turno-caballo" value={horseId} onChange={(e) => setHorseId(e.target.value)} className="field-input text-right">
              {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </FormRow>
          <FormRow label="Tipo" htmlFor="turno-tipo">
            <span aria-hidden="true" className="ml-auto mr-2 h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorTurno(type) }} />
            <select id="turno-tipo" value={type} onChange={(e) => setType(e.target.value)} className="field-input !w-auto text-right">
              {TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </FormRow>
        </FormGroup>

        <FormGroup>
          <FormRow label="Fecha" htmlFor="turno-fecha">
            <input id="turno-fecha" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="field-input text-right" />
          </FormRow>
          <FormRow label="Hora" htmlFor="turno-hora">
            <input id="turno-hora" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field-input text-right" />
          </FormRow>
          {/* Aviso previo: opciones fijas (igual que el móvil). "No avisar" es
              una opción explícita, no la ausencia de elección. */}
          <FormRow label="Avisarme" htmlFor="turno-aviso">
            <select
              id="turno-aviso"
              value={aviso === null ? 'no' : String(aviso)}
              onChange={(e) => setAviso(e.target.value === 'no' ? null : Number(e.target.value))}
              className="field-input text-right"
            >
              {AVISOS.map((a) => <option key={a.label} value={a.horas === null ? 'no' : String(a.horas)}>{a.label}</option>)}
            </select>
          </FormRow>
        </FormGroup>

        <FormGroup footer={(create.isError || update.isError) ? <span className="text-sys-red-text">No se pudo guardar. Intentá de nuevo.</span> : undefined}>
          <FormRow label="Quién atiende" htmlFor="turno-prof">
            <input id="turno-prof" value={professional} maxLength={120} onChange={(e) => setProfessional(e.target.value)} placeholder="Opcional" className="field-input text-right" />
          </FormRow>
          <FormRow label="Notas" htmlFor="turno-notas" stacked>
            <textarea id="turno-notas" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional" className="field-input !min-h-0 !py-0" />
          </FormRow>
        </FormGroup>

        {appt && onDelete && (
          <GroupedList>
            <ListRow title="Eliminar turno" destructive onClick={() => onDelete(appt.id)} />
          </GroupedList>
        )}
      </form>
    </Sheet>
  );
}

export default function AgendaPage() {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [view, setView] = useState<'upcoming' | 'all'>('upcoming');
  const [selectedDate, setSelectedDate] = useState<string | null>(() => appointmentDateKey(new Date()));
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<ServiceAppointment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // En calendario siempre traemos todos los turnos (igual que el móvil).
  const { data: appointments, isLoading } = useAgenda(viewMode === 'list' ? view === 'upcoming' : false);
  const { data: horses } = useHorses();
  const complete = useCompleteAppointment();
  const deleteAppt = useDeleteAppointment();
  const puedeAgendar = !!horses && horses.length > 0;

  const grouped = (appointments ?? []).reduce<{ key: string; label: string; items: ServiceAppointment[] }[]>((acc, a) => {
    const d = new Date(a.scheduled_at);
    const key = appointmentDateKey(d);
    const last = acc[acc.length - 1];
    if (last?.key === key) last.items.push(a);
    else acc.push({ key, label: diaLargo(d), items: [a] });
    return acc;
  }, []);

  const dayAppts = selectedDate
    ? (appointments ?? []).filter((a) => appointmentDateKey(new Date(a.scheduled_at)) === selectedDate)
    : [];

  const pendientes = (appointments ?? []).filter((a) => !a.completed).length;
  const subtitulo = viewMode === 'list' && view === 'upcoming' && appointments
    ? (pendientes === 0 ? 'Sin turnos próximos' : pendientes === 1 ? '1 turno próximo' : `${pendientes} turnos próximos`)
    : undefined;

  const filas = (items: ServiceAppointment[]) => items.map((appt) => (
    <FilaTurno key={appt.id} appt={appt} onComplete={(id) => complete.mutate(id)} onEdit={setEditing} />
  ));

  return (
    <div className="min-w-0 space-y-4">
      <PageHeader
        title="Agenda"
        subtitle={subtitulo}
        action={puedeAgendar ? (
          <Button size="sm" className="hidden md:inline-flex" iconLeft={<Plus className="h-4 w-4" />} onClick={() => setShowCreate(true)}>
            Nuevo turno
          </Button>
        ) : undefined}
      />

      {/* Vista (+ "Nuevo turno" en el celular: el "+" de la barra carga eventos, no turnos) */}
      <div className="flex items-center gap-2">
        <Segmented
          ariaLabel="Vista de agenda"
          value={viewMode}
          onChange={setViewMode}
          className="flex-1 sm:max-w-[280px]"
          options={[{ value: 'list', label: 'Lista' }, { value: 'calendar', label: 'Calendario' }]}
        />
        {puedeAgendar && (
          <button type="button" onClick={() => setShowCreate(true)} aria-label="Nuevo turno"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-soft text-tint transition active:scale-95 md:hidden">
            <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-2">{[1, 2, 3, 4, 5].map((i) => <SkeletonRow key={i} />)}</div>
      ) : viewMode === 'calendar' ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
          <AgendaCalendar
            appointments={appointments ?? []}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />

          {/* Turnos del día elegido */}
          {selectedDate ? (
            <GroupedList
              header={diaLargo(new Date(`${selectedDate}T12:00:00`))}
              headerAction={dayAppts.length > 0 ? <span className="text-[15px] text-label-2">{dayAppts.length === 1 ? '1 turno' : `${dayAppts.length} turnos`}</span> : undefined}
            >
              {dayAppts.length === 0 ? (
                <ListRow
                  title={<span className="text-label-2">Día libre</span>}
                  trailing={puedeAgendar ? (
                    <button type="button" onClick={() => setShowCreate(true)} className="inline-flex h-[34px] items-center rounded-full bg-tint-soft px-3.5 text-[15px] font-semibold text-tint">
                      Agendar
                    </button>
                  ) : undefined}
                />
              ) : filas(dayAppts)}
            </GroupedList>
          ) : (
            <p className="px-5 text-[15px] text-label-2">Elegí un día para ver sus turnos.</p>
          )}
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className="title-2">Turnos</h2>
            <Segmented
              ariaLabel="Qué turnos mostrar"
              value={view}
              onChange={setView}
              className="w-[180px]"
              options={[{ value: 'upcoming', label: 'Próximos' }, { value: 'all', label: 'Todos' }]}
            />
          </div>

          {!appointments?.length ? (
            <EmptyState
              icon={CalendarDays}
              title={view === 'upcoming' ? 'No tenés turnos próximos' : 'Todavía no hay turnos'}
              message={view === 'upcoming' ? 'Vacunas, veterinario o herraje: agendalos y aparecen acá.' : 'Los turnos que cargues aparecen en esta lista.'}
              action={puedeAgendar ? { label: 'Agendar turno', onClick: () => setShowCreate(true) } : undefined}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
              {grouped.map((g) => (
                <GroupedList key={g.key} header={g.label}>
                  {filas(g.items)}
                </GroupedList>
              ))}
            </div>
          )}
        </section>
      )}

      {showCreate && horses && horses.length > 0 && (
        <AppointmentModal horses={horses} onClose={() => setShowCreate(false)} />
      )}

      {/* `key` fuerza un formulario nuevo por turno: el estado inicial se
          toma de `appt` una sola vez en el useState. */}
      {editing && !deletingId && horses && horses.length > 0 && (
        <AppointmentModal key={editing.id} horses={horses} appt={editing} onClose={() => setEditing(null)} onDelete={setDeletingId} />
      )}

      {deletingId && (
        <ConfirmDialog
          title="¿Eliminar turno?"
          message="Se eliminará el turno de la agenda."
          confirmLabel="Eliminar"
          variant="danger"
          onConfirm={async () => { await deleteAppt.mutateAsync(deletingId); setDeletingId(null); setEditing(null); }}
          onCancel={() => setDeletingId(null)}
        />
      )}
    </div>
  );
}
