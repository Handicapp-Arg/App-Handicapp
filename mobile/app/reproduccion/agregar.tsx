import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sprout } from 'lucide-react-native';

import { ScreenHeader, HeaderButton } from '../../components/ScreenHeader';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { Section, Row, Segmented, Toggle, ios, ui } from '../../components/ui';
import { OpcionFila } from '../../components/gestion/Campos';
import { CampoTexto } from '../../components/caballo/Campos';
import { PuertaReproduccion } from '../../components/reproduccion/Puerta';
import { FotoCaballo } from '../../components/reproduccion/piezas';
import { useHorses } from '../../hooks/use-horses';
import { useAccesoReproduccion, useAgregarAlPlantel, usePlantel } from '../../hooks/use-reproduccion';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { numeroAR } from '../../lib/currency';
import { TIPO_PERFIL_TEXTO, type TipoPerfil } from '../../../packages/shared/src';

export default function AgregarAlPlantelScreen() {
  return <PuertaReproduccion carga><Pantalla /></PuertaReproduccion>;
}

/**
 * Agregar un caballo del haras al plantel reproductivo: el caballo (de la
 * organización, que no esté ya), el tipo (padrillo para machos; yegua madre o
 * receptora para hembras) y, si es padrillo, si está disponible y un precio
 * informativo del servicio (no se cobra por la app).
 */
function Pantalla() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const toast = useToast();
  const { acceso } = useAccesoReproduccion();
  const { data: horses, isLoading } = useHorses();
  const { data: plantel } = usePlantel();
  const agregar = useAgregarAlPlantel();

  const [horseId, setHorseId] = useState('');
  const [kind, setKind] = useState<TipoPerfil>('yegua');
  const [disponible, setDisponible] = useState(true);
  const [precio, setPrecio] = useState('');
  const [moneda, setMoneda] = useState<'USD' | 'ARS'>('USD');
  const [error, setError] = useState('');

  const candidatos = useMemo(() => {
    const orgs = new Set((acceso?.organizaciones ?? []).map((o) => o.id));
    const ya = new Set([...(plantel?.padrillos ?? []), ...(plantel?.yeguas ?? []), ...(plantel?.receptoras ?? [])].map((p) => p.horse.id));
    return (horses ?? [])
      .filter((h) => h.organization_id && orgs.has(h.organization_id) && !ya.has(h.id) && h.sex !== 'castrado')
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }, [horses, plantel, acceso]);

  const horse = candidatos.find((h) => h.id === horseId);
  const tipos: TipoPerfil[] = horse?.sex === 'macho' ? ['padrillo'] : horse?.sex === 'hembra' ? ['yegua', 'receptora'] : ['padrillo', 'yegua', 'receptora'];

  // El tipo sigue al sexo del caballo elegido.
  useEffect(() => {
    if (horse?.sex === 'macho') setKind('padrillo');
    else if (horse?.sex === 'hembra' && kind === 'padrillo') setKind('yegua');
  }, [horse?.sex]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardar = () => {
    if (!horseId) { setError('Elegí un caballo'); haptic.error(); return; }
    const monto = precio.trim() ? numeroAR(precio) : null;
    if (precio.trim() && !(monto != null && monto >= 0)) { setError('Revisá el precio'); haptic.error(); return; }
    setError('');
    agregar.mutate({
      horse_id: horseId,
      kind,
      available_for_service: kind === 'padrillo' ? disponible : undefined,
      service_price: kind === 'padrillo' ? monto : null,
      service_currency: kind === 'padrillo' && monto != null ? moneda : null,
    }, {
      onSuccess: () => { haptic.success(); toast.success(`${horse?.name ?? 'Caballo'} en el plantel`); router.back(); },
      onError: () => haptic.error(),
    });
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      showsVerticalScrollIndicator={false}
    >
      <ScreenHeader
        title="Agregar al plantel"
        right={<HeaderButton label="Guardar" onPress={guardar} disabled={!horseId || agregar.isPending} />}
      />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 20 }}><Skeleton height={208} borderRadius={ui.groupRadius} /></View>
      ) : candidatos.length === 0 ? (
        <EmptyState icon={Sprout} title="No hay caballos para sumar" message="Todos los caballos del haras ya están en el plantel." />
      ) : (
        <>
          <Section header="Caballo" separatorIndent={72}>
            {candidatos.map((h) => (
              <OpcionFila
                key={h.id}
                title={h.name}
                subtitle={h.sex === 'macho' ? 'Macho' : h.sex === 'hembra' ? 'Hembra' : undefined}
                left={<FotoCaballo uri={h.image_url} />}
                selected={h.id === horseId}
                onPress={() => { setHorseId(h.id); setError(''); }}
              />
            ))}
          </Section>

          {horse ? (
            <Section header="En el plantel como">
              {tipos.length > 1 ? (
                <View style={{ padding: 12 }}>
                  <Segmented
                    options={tipos.map((t) => ({ value: t, label: TIPO_PERFIL_TEXTO[t] }))}
                    value={kind}
                    onChange={setKind}
                  />
                </View>
              ) : (
                <Row title={TIPO_PERFIL_TEXTO[tipos[0]]} />
              )}
            </Section>
          ) : null}

          {horse && kind === 'padrillo' ? (
            <Section header="Servicios" footer="El precio es informativo: no se cobra por la app.">
              <Row title="Disponible para servicios" right={<Toggle value={disponible} onValueChange={setDisponible} />} />
              <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 12 }}>
                <View style={{ flex: 1 }}>
                  <CampoTexto label="Precio" value={precio} onChangeText={setPrecio} placeholder="Opcional" keyboardType="decimal-pad" />
                </View>
                <Segmented
                  options={[{ value: 'USD', label: 'USD' }, { value: 'ARS', label: 'ARS' }] as const}
                  value={moneda}
                  onChange={(v) => setMoneda(v as 'USD' | 'ARS')}
                  height={30}
                  style={{ width: 104 }}
                />
              </View>
            </Section>
          ) : null}

          {error ? <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, paddingTop: 10 }]}>{error}</Text> : null}
        </>
      )}
    </ScrollView>
  );
}
