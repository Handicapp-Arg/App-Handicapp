'use client';

import { useMemo, useState } from 'react';
import { APPOINTMENT_TYPES, type ServiceAppointment } from '@/hooks/use-agenda';
import { cn } from '@/lib/cn';

const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

/** Color del sistema por tipo de turno (barrita de la fila y puntito del calendario). */
export const COLOR_TURNO: Record<string, string> = {
  veterinario: 'var(--sys-pink)',
  vacuna: 'var(--sys-red)',
  herrador: 'var(--sys-orange)',
  competencia: 'var(--sys-indigo)',
  desparasitacion: 'var(--sys-purple)',
  entrenamiento: 'var(--sys-green)',
  otro: 'var(--sys-gray)',
};

export const colorTurno = (type: string) => COLOR_TURNO[type] ?? COLOR_TURNO.otro;

/** YYYY-MM-DD en horario local (consistente con la agrupación de la lista). */
export function appointmentDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function ChevronMes({ dir }: { dir: 'prev' | 'next' }) {
  return (
    <svg width="11" height="18" viewBox="0 0 11 18" fill="none" aria-hidden="true">
      <path d={dir === 'prev' ? 'M9 2 2 9l7 7' : 'M2 2l7 7-7 7'} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Calendario mensual del sistema: tarjeta radio 26, mes a la izquierda,
 * flechas en tinte, "hoy" en círculo de tinte y puntitos de color por día.
 * Lo comparten la Agenda (turnos) y Eventos.
 */
export function CalendarioMes({
  marcas,
  selectedDate,
  onSelectDate,
  leyenda,
  className,
}: {
  /** dateKey (YYYY-MM-DD) → colores de los puntitos de ese día. */
  marcas: Map<string, string[]>;
  selectedDate: string | null;
  onSelectDate: (key: string | null) => void;
  leyenda?: { label: string; color: string }[];
  className?: string;
}) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const dias = useMemo(() => {
    const first = new Date(year, month, 1);
    const last = new Date(year, month + 1, 0);
    let start = first.getDay() - 1; // lunes = 0
    if (start < 0) start = 6;
    const out: (number | null)[] = [];
    for (let i = 0; i < start; i++) out.push(null);
    for (let d = 1; d <= last.getDate(); d++) out.push(d);
    while (out.length % 7 !== 0) out.push(null);
    return out;
  }, [year, month]);

  const mover = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
    onSelectDate(null);
  };
  const irAHoy = () => {
    setYear(today.getFullYear());
    setMonth(today.getMonth());
    onSelectDate(appointmentDateKey(today));
  };
  const esMesActual = year === today.getFullYear() && month === today.getMonth();
  const keyDe = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const hoyKey = appointmentDateKey(today);

  return (
    <div className={cn('rounded-[26px] bg-surface px-3 pb-3 pt-3.5 sm:px-4', className)}>
      <div className="mb-2 flex items-center justify-between gap-2 pl-2">
        <h2 className="text-[17px] font-semibold leading-[22px] text-label">{MESES[month]} {year}</h2>
        <div className="flex items-center gap-1">
          {!esMesActual && (
            <button type="button" onClick={irAHoy} className="mr-1 text-[15px] text-tint">Hoy</button>
          )}
          <button type="button" onClick={() => mover(-1)} aria-label="Mes anterior"
            className="flex h-9 w-9 items-center justify-center rounded-full text-tint transition hover:bg-fill">
            <ChevronMes dir="prev" />
          </button>
          <button type="button" onClick={() => mover(1)} aria-label="Mes siguiente"
            className="flex h-9 w-9 items-center justify-center rounded-full text-tint transition hover:bg-fill">
            <ChevronMes dir="next" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7" aria-hidden="true">
        {DIAS.map((d, i) => (
          <div key={i} className="py-1 text-center text-[13px] font-semibold text-label-3">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1">
        {dias.map((day, i) => {
          if (day === null) return <div key={`v-${i}`} />;
          const key = keyDe(day);
          const puntos = marcas.get(key) ?? [];
          const sel = selectedDate === key;
          const hoy = key === hoyKey;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(sel ? null : key)}
              aria-pressed={sel}
              aria-label={`${day} de ${MESES[month].toLowerCase()}${puntos.length ? `, ${puntos.length} ${puntos.length === 1 ? 'marca' : 'marcas'}` : ''}`}
              className="flex h-12 flex-col items-center justify-start gap-[3px] pt-1 sm:h-14"
            >
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-[17px] tabular-nums transition',
                  hoy && sel && 'bg-tint font-semibold text-white',
                  hoy && !sel && 'font-semibold text-tint',
                  !hoy && sel && 'bg-label font-semibold text-surface',
                  !hoy && !sel && 'text-label hover:bg-fill',
                )}
              >
                {day}
              </span>
              <span className="flex h-[5px] items-center gap-[3px]">
                {puntos.slice(0, 3).map((c, j) => (
                  <span key={j} className="h-[5px] w-[5px] rounded-full" style={{ backgroundColor: c }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      {leyenda && leyenda.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-separator px-2 pt-2.5">
          {leyenda.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5 text-[13px] text-label-2">
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: l.color }} />
              {l.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

interface AgendaCalendarProps {
  appointments: ServiceAppointment[];
  selectedDate: string | null;
  onSelectDate: (key: string | null) => void;
  className?: string;
}

/** Calendario de la agenda: un puntito por turno, del color de su tipo. */
export default function AgendaCalendar({ appointments, selectedDate, onSelectDate, className }: AgendaCalendarProps) {
  const marcas = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const a of appointments) {
      const key = appointmentDateKey(new Date(a.scheduled_at));
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(colorTurno(a.type));
    }
    return map;
  }, [appointments]);

  const leyenda = Object.entries(APPOINTMENT_TYPES).map(([k, v]) => ({ label: v.label, color: colorTurno(k) }));

  return (
    <CalendarioMes
      marcas={marcas}
      selectedDate={selectedDate}
      onSelectDate={onSelectDate}
      leyenda={leyenda}
      className={className}
    />
  );
}
