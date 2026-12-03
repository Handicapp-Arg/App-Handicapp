'use client';

import { hoyISO } from '../../../../../packages/shared/src/sanidad';
import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { GroupedList, ListRow, IconTile } from '@/components/nativo/list';
import { FotoCaballo, TileCategoria, categoriaEvento, CATEGORIA_EVENTO, edadAnios, fechaCorta, fechaLarga } from '@/components/nativo/caballo';
import { IconCaballo } from '@/components/nativo/icons';
import { MarcaPublica, EstadoPublico, CargandoPublico } from '@/components/pagina-publica';

interface PublicPhoto { id: string; url: string; file_type: 'image' | 'video'; }

interface PublicProfile {
  id: string;
  name: string;
  birth_date: string | null;
  image_url: string | null;
  microchip: string | null;
  breed: { name: string } | null;
  activity: { name: string } | null;
  owner: { name: string };
  establishment: { name: string } | null;
  events: Array<{ id: string; type: string; description: string; date: string; amount: number | null; is_public: boolean; photos: PublicPhoto[] }>;
  weights: Array<{ id: string; weight_kg: number; body_condition: number | null; date: string }>;
  medical: Array<{ id: string; type: string; name: string; date: string; next_due: string | null }>;
}

function MediaGrid({ photos }: { photos: PublicPhoto[] }) {
  if (!photos.length) return null;
  const cols = photos.length === 1 ? 'grid-cols-1' : photos.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
  return (
    <div className={`grid ${cols} gap-0.5`}>
      {photos.slice(0, 6).map((p, i) => (
        <div key={p.id} className={`relative bg-black ${photos.length === 1 ? 'aspect-video' : 'aspect-square'}`}>
          {p.file_type === 'video' ? (
            <>
              <video src={p.url} className="h-full w-full object-cover opacity-80" />
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-md">
                  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                </div>
              </div>
            </>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.url} alt="" className="h-full w-full object-cover" loading="lazy" />
          )}
          {i === 5 && photos.length > 6 && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/50">
              <span className="text-[22px] font-bold text-white">+{photos.length - 6}</span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

const MED_COLOR: Record<string, string> = {
  vacuna: 'var(--sys-green)',
  desparasitacion: 'var(--sys-orange)',
  analisis: 'var(--sys-blue)',
  tratamiento: 'var(--sys-pink)',
};
const MED_LABEL: Record<string, string> = {
  vacuna: 'Vacuna', desparasitacion: 'Desparasitación', analisis: 'Análisis', tratamiento: 'Tratamiento',
};

function TileMedico({ type }: { type: string }) {
  return <IconTile color={MED_COLOR[type] ?? 'var(--sys-gray)'}>{CATEGORIA_EVENTO.salud.icon}</IconTile>;
}

export default function PublicProfilePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);

  const { data, isLoading, error } = useQuery<PublicProfile>({
    queryKey: ['public-profile', token],
    queryFn: async () => (await api.get(`/horses/public/${token}`)).data,
    retry: false,
  });

  if (isLoading) return <CargandoPublico />;

  if (error || !data?.name) {
    return (
      <EstadoPublico
        icon={<IconCaballo size={48} className="text-label-3" />}
        title="Caballo no encontrado"
        message="Este código no corresponde a ningún caballo de HandicApp."
      />
    );
  }

  const age = edadAnios(data.birth_date);
  const medical = data.medical ?? [];
  const events = data.events ?? [];
  const weights = data.weights ?? [];
  const upcomingVaccines = medical.filter((m) => m.next_due && String(m.next_due).slice(0, 10) >= hoyISO());
  const publicFeed = events.filter((ev) => ev.is_public && ev.photos?.length > 0);
  const relevantes = events.filter((e) => ['salud', 'entrenamiento'].includes(e.type)).slice(0, 15);
  const lastWeight = weights[0] ?? null;
  const dato = [data.breed?.name, data.activity?.name, age != null ? (age === 1 ? '1 año' : `${age} años`) : null]
    .filter(Boolean).join(' · ');

  return (
    <div className="min-h-dvh bg-grouped">
      <div className="mx-auto max-w-2xl sm:px-6 sm:pt-6">
        {/* Foto a sangre */}
        <div className="relative h-[420px] overflow-hidden sm:h-[380px] sm:rounded-[28px]">
          <FotoCaballo url={data.image_url} name={data.name} iconSize={96} className="absolute inset-0 h-full w-full" />
          <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.38)_0%,rgba(0,0,0,0)_28%,rgba(0,0,0,0)_50%,rgba(0,0,0,0.66)_100%)]" />
          <div className="absolute inset-x-4 top-4 flex items-center justify-between" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
            <MarcaPublica claro />
            <span className="rounded-full bg-black/30 px-3 py-1 text-[13px] font-semibold text-white backdrop-blur-md">Perfil público</span>
          </div>
          <div className="absolute inset-x-5 bottom-5 text-white">
            <h1 className="text-[34px] font-bold leading-[41px] tracking-[-0.025em]">{data.name}</h1>
            {dato && <p className="mt-0.5 text-[15px] leading-5 text-white/85">{dato}</p>}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-2xl space-y-6 px-4 pb-10 pt-6 sm:px-6">
        <GroupedList header="Datos">
          {data.birth_date && <ListRow title="Nacimiento" value={fechaLarga(data.birth_date)} />}
          {data.owner && <ListRow title="Propietario" value={data.owner.name} />}
          {data.establishment && <ListRow title="Establecimiento" value={data.establishment.name} />}
          {data.microchip && <ListRow title="Microchip" value={<span className="font-mono text-[15px]">{data.microchip}</span>} />}
          {lastWeight && (
            <ListRow
              title="Último peso"
              subtitle={fechaCorta(lastWeight.date)}
              value={`${Number(lastWeight.weight_kg)} kg${lastWeight.body_condition ? ` · CC ${lastWeight.body_condition}/9` : ''}`}
            />
          )}
          {!data.birth_date && !data.owner && !data.establishment && !data.microchip && !lastWeight && (
            <ListRow title="Sin datos cargados" />
          )}
        </GroupedList>

        {upcomingVaccines.length > 0 && (
          <GroupedList header="Próximas dosis">
            {upcomingVaccines.map((m) => (
              <ListRow key={m.id} leading={<TileMedico type={m.type} />} title={m.name}
                subtitle={MED_LABEL[m.type] ?? m.type}
                value={<span className="text-sys-orange-text">{fechaCorta(m.next_due)}</span>} />
            ))}
          </GroupedList>
        )}

        {publicFeed.length > 0 && (
          <section>
            <h2 className="mb-2 pl-5 text-[15px] font-semibold leading-5 text-label">Publicaciones</h2>
            <div className="space-y-3">
              {publicFeed.map((ev) => (
                <article key={ev.id} className="overflow-hidden rounded-[26px] bg-surface">
                  <MediaGrid photos={ev.photos} />
                  <div className="flex items-start gap-3 px-4 py-3">
                    <TileCategoria type={ev.type} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[17px] leading-[22px] text-label">{ev.description}</p>
                      <p className="mt-0.5 text-[13px] text-label-2">{categoriaEvento(ev.type).label} · {fechaCorta(ev.date)}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {medical.length > 0 && (
          <GroupedList header={`Historial médico · ${medical.length}`}>
            {medical.map((m) => (
              <ListRow key={m.id} leading={<TileMedico type={m.type} />} title={m.name}
                subtitle={MED_LABEL[m.type] ?? m.type} value={fechaCorta(m.date)} />
            ))}
          </GroupedList>
        )}

        {relevantes.length > 0 && (
          <GroupedList header="Eventos">
            {relevantes.map((ev) => (
              <li key={ev.id} className="group/row flex gap-3 pl-4">
                <span className="flex shrink-0 pt-3"><TileCategoria type={ev.type} size={30} /></span>
                <div className="min-w-0 flex-1 border-b border-separator py-3 pr-4 group-last/row:border-b-0">
                  <p className="text-[17px] leading-[22px] text-label">{ev.description}</p>
                  <p className="mt-0.5 text-[13px] text-label-2">{categoriaEvento(ev.type).label} · {fechaCorta(ev.date)}</p>
                </div>
              </li>
            ))}
          </GroupedList>
        )}

        <p className="px-5 text-center text-[13px] leading-[18px] text-label-3">
          Información provista por el propietario o el establecimiento.
        </p>
      </main>
    </div>
  );
}
