import { View, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter, type Router } from 'expo-router';
import { CheckCircle2, Info } from 'lucide-react-native';

import { useHorseRecordDetail } from '../../../hooks/use-horse-records';
import { useTheme } from '../../../lib/theme';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Section, Row, Segmented, IconTile, ui } from '../../../components/ui';
import { Skeleton } from '../../../components/Skeleton';
import { ErrorState } from '../../../components/ErrorState';

const SEX_LABEL: Record<string, string> = { macho: 'macho', hembra: 'hembra', castrado: 'castrado' };

/** Las tres caras de un registro del padrón. El orden es el del lienzo. */
type PadronTab = 'pedigree' | 'progenie' | 'datos';
const TABS: { key: PadronTab; label: string }[] = [
  { key: 'pedigree', label: 'Pedigrí' },
  { key: 'progenie', label: 'Hijos' },
  { key: 'datos', label: 'Datos' },
];

/**
 * Control segmentado del padrón (Pedigrí · Hijos · Datos). Vive acá y lo
 * importan las otras dos pantallas del registro: una sola definición.
 */
export function PadronTabs({ id, active }: { id: string; active: PadronTab }) {
  const router = useRouter();
  const ir = (key: PadronTab) => {
    if (key === active) return;
    // `replace` y no `push`: moverse entre caras de un mismo registro no es
    // entrar más hondo, así que no debe apilar pantallas para volver.
    const destino = key === 'datos' ? `/padron/${id}` : `/padron/${id}/${key}`;
    (router as Router).replace(destino as never);
  };
  return (
    <Segmented
      options={TABS.map((t) => ({ value: t.key, label: t.label }))}
      value={active}
      onChange={ir}
      style={{ marginHorizontal: ui.inset, marginBottom: 4 }}
    />
  );
}

/** Esqueleto con la silueta del contenido real. */
function DatosSkeleton() {
  const { c } = useTheme();
  return (
    <View style={{ paddingTop: 8 }}>
      <Skeleton height={36} borderRadius={999} style={{ marginHorizontal: ui.inset }} />
      <View style={{ marginHorizontal: ui.inset, marginTop: 20, backgroundColor: c.surface, borderRadius: ui.groupRadius, padding: 16, gap: 18 }}>
        {[1, 2, 3, 4, 5].map((i) => (
          <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Skeleton width={90} height={15} />
            <Skeleton width={120} height={15} />
          </View>
        ))}
      </View>
    </View>
  );
}

export default function PadronRegistroScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const { c } = useTheme();

  const { data: detail, isLoading, isError, refetch } = useHorseRecordDetail(id);

  const vitals = detail
    ? [
        detail.birth_year != null ? String(detail.birth_year) : null,
        detail.sex ? SEX_LABEL[detail.sex] : null,
        detail.breed,
      ].filter(Boolean).join(' · ')
    : '';

  const filas: [string, string | null | undefined][] = detail
    ? [
        ['Nro. de registro', detail.registration_number],
        ['Raza', detail.breed],
        ['Pelo', detail.color],
        ['País', detail.country_code],
        ['Padre', detail.sire_name],
        ['Madre', detail.dam_name],
      ]
    : [];
  const visibles = filas.filter(([, v]) => !!v);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 40 }}
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader title={detail?.name ?? 'Registro'} subtitle={vitals || 'Padrón'} />

      {isLoading ? (
        <DatosSkeleton />
      ) : isError || !detail ? (
        <ErrorState onRetry={refetch} />
      ) : (
        <View style={{ paddingTop: 8 }}>
          <PadronTabs id={id} active="datos" />

          <Section>
            {visibles.length > 0
              ? visibles.map(([label, value]) => <Row key={label} title={label} value={value ?? undefined} />)
              : [<Row key="vacio" title="El registro no trae más datos que el nombre." titleStyle={{ color: c.textMuted }} numberOfLines={2} />]}
          </Section>

          <Section>
            {detail.verified_owner ? (
              <Row
                title="Propietario verificado"
                subtitle={detail.verified_owner.name}
                left={<IconTile color={c.sys.green}><CheckCircle2 size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
              />
            ) : (
              <Row
                title="Sin propietario verificado"
                subtitle="Si es tuyo, vinculalo desde la ficha del caballo."
                left={<IconTile color={c.sys.gray}><Info size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
              />
            )}
          </Section>
        </View>
      )}
    </ScrollView>
  );
}
