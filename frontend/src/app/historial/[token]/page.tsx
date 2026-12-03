'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { Lock } from 'lucide-react';
import { formatMoney } from '@/lib/currency';
import { GroupedList, ListRow } from '@/components/nativo/list';
import { TileCategoria, categoriaEvento, fechaCorta, fechaLarga } from '@/components/nativo/caballo';
import { PaginaPublica, EstadoPublico, CargandoPublico } from '@/components/pagina-publica';

interface PublicHistory {
  horse: { name: string; breed?: { name: string }; activity?: { name: string }; birth_date: string | null };
  events: Array<{ id: string; type: string; description: string; amount: number | null; date: string }>;
  weights: Array<{ id: string; weight_kg: number; body_condition: number | null; date: string }>;
  expires_at: string;
}

export default function PublicHistoryPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);

  const { data, isLoading, error } = useQuery<PublicHistory>({
    queryKey: ['public-history', token],
    queryFn: async () => (await api.get(`/horses/shared/${token}`)).data,
    retry: false,
  });

  if (isLoading) return <CargandoPublico />;

  if (error || !data?.horse) {
    return (
      <EstadoPublico
        icon={<Lock className="h-12 w-12 text-label-3" strokeWidth={1.6} aria-hidden />}
        title="Enlace vencido"
        message="Este historial ya no está disponible. Pedile al propietario uno nuevo."
      />
    );
  }

  const { horse, expires_at } = data;
  const events = data.events ?? [];
  const weights = data.weights ?? [];
  const vence = new Date(expires_at);
  const venceTxt = `${fechaCorta(expires_at)}, ${vence.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`;
  const dato = [horse.breed?.name, horse.activity?.name].filter(Boolean).join(' · ');

  return (
    <PaginaPublica className="space-y-6">
      <div className="px-1 pt-3">
        <p className="text-[13px] font-semibold text-label-2">Historial compartido</p>
        <h1 className="large-title mt-0.5">{horse.name}</h1>
        {dato && <p className="mt-0.5 text-[15px] leading-5 text-label-2">{dato}</p>}
      </div>

      <GroupedList footer="El enlace vence solo.">
        {horse.birth_date && <ListRow title="Nacimiento" value={fechaLarga(horse.birth_date)} />}
        <ListRow title="Disponible hasta" value={venceTxt} />
      </GroupedList>

      {weights.length > 0 && (
        <GroupedList header="Peso">
          {weights.map((w) => (
            <ListRow
              key={w.id}
              title={<span className="font-semibold tabular-nums">{Number(w.weight_kg)} kg</span>}
              subtitle={w.body_condition ? `Condición corporal ${w.body_condition}/9` : undefined}
              value={fechaCorta(w.date)}
            />
          ))}
        </GroupedList>
      )}

      {events.length > 0 ? (
        <GroupedList header={`Eventos · ${events.length}`}>
          {events.map((ev) => (
            <li key={ev.id} className="group/row flex gap-3 pl-4">
              <span className="flex shrink-0 pt-3"><TileCategoria type={ev.type} size={30} /></span>
              <div className="flex min-w-0 flex-1 gap-3 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] leading-[22px] text-label">{ev.description}</p>
                  <p className="mt-0.5 text-[13px] text-label-2">{categoriaEvento(ev.type).label}</p>
                </div>
                <div className="shrink-0 text-right">
                  {ev.amount != null && (
                    <p className="text-[15px] font-semibold tabular-nums text-label">{formatMoney(Number(ev.amount))}</p>
                  )}
                  <p className="text-[15px] text-label-2">{fechaCorta(ev.date)}</p>
                </div>
              </div>
            </li>
          ))}
        </GroupedList>
      ) : (
        <p className="py-6 text-center text-[15px] text-label-2">Sin eventos para mostrar.</p>
      )}
    </PaginaPublica>
  );
}
