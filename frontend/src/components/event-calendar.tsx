'use client';

import { useMemo, useState } from 'react';
import type { Event } from '@/types';
import { CalendarioMes, appointmentDateKey } from '@/components/agenda-calendar';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { TileCategoria, categoriaEvento } from '@/components/nativo/caballo';

interface EventCalendarProps {
  events: Event[];
  /** Tocar un evento del día (abre su detalle). */
  onSelectEvent?: (event: Event) => void;
}

const LEYENDA = ['salud', 'entrenamiento', 'tarea', 'gasto', 'nota'].map((t) => ({
  label: categoriaEvento(t).label,
  color: categoriaEvento(t).color,
}));

/** Vista calendario de Eventos: mes a la izquierda, eventos del día elegido a la derecha. */
export default function EventCalendar({ events, onSelectEvent }: EventCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(() => appointmentDateKey(new Date()));

  const porDia = useMemo(() => {
    const map = new Map<string, Event[]>();
    for (const ev of events) {
      if (!map.has(ev.date)) map.set(ev.date, []);
      map.get(ev.date)!.push(ev);
    }
    return map;
  }, [events]);

  const marcas = useMemo(() => {
    const map = new Map<string, string[]>();
    porDia.forEach((evs, key) => map.set(key, evs.map((e) => categoriaEvento(e.type).color)));
    return map;
  }, [porDia]);

  const delDia = selectedDate ? porDia.get(selectedDate) ?? [] : [];
  const tituloDia = selectedDate
    ? (() => {
        const s = new Date(`${selectedDate}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
        return s.charAt(0).toUpperCase() + s.slice(1);
      })()
    : '';

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <CalendarioMes marcas={marcas} selectedDate={selectedDate} onSelectDate={setSelectedDate} leyenda={LEYENDA} />

      {!selectedDate ? (
        <p className="px-5 text-[15px] text-label-2">Elegí un día para ver sus eventos.</p>
      ) : delDia.length === 0 ? (
        <GroupedList header={tituloDia}>
          <ListRow title={<span className="text-label-2">Sin eventos este día</span>} />
        </GroupedList>
      ) : (
        <GroupedList header={tituloDia} headerAction={<span className="text-[15px] text-label-2">{delDia.length === 1 ? '1 evento' : `${delDia.length} eventos`}</span>}>
          {delDia.map((ev) => (
            <ListRow
              key={ev.id}
              onClick={onSelectEvent ? () => onSelectEvent(ev) : undefined}
              chevron={!!onSelectEvent}
              leading={<TileCategoria type={ev.type} size={30} />}
              title={ev.description}
              subtitle={[categoriaEvento(ev.type).label, ev.horse?.name, ev.photos?.length ? `${ev.photos.length} ${ev.photos.length === 1 ? 'foto' : 'fotos'}` : null].filter(Boolean).join(' · ')}
            />
          ))}
        </GroupedList>
      )}
    </div>
  );
}
