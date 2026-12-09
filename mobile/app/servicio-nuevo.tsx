import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sprout } from 'lucide-react-native';

import { SheetHeader, Section } from '../components/ui';
import { ActionSheet, type Accion } from '../components/ActionSheet';
import { DatePicker } from '../components/DatePicker';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { CampoElegir, CampoTexto } from '../components/caballo/Campos';
import { PuertaReproduccion } from '../components/reproduccion/Puerta';
import { ErrorForm, aDate, hoyISO, mensajeError, useGuardiaDescartar } from '../components/reproduccion/formulario';
import { useCrearServicio, usePlantel } from '../hooks/use-reproduccion';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { TIPO_SERVICIO_TEXTO, type TipoServicio } from '../../packages/shared/src';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

const TIPOS = Object.keys(TIPO_SERVICIO_TEXTO) as TipoServicio[];
const AFUERA = '__afuera__';

export default function ServicioNuevoSheet() {
  return <PuertaReproduccion carga><Hoja /></PuertaReproduccion>;
}

/**
 * Hoja "Nuevo servicio": yegua del plantel, padrillo del plantel o "de
 * afuera" por nombre, fecha, tipo, receptora (solo transferencia), veterinario
 * por nombre y notas. Al guardar, el backend agenda los controles sugeridos.
 */
function Hoja() {
  const scrollHoja = useScrollHoja();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mare_id?: string }>();
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const { data: plantel, isLoading } = usePlantel();
  const crear = useCrearServicio();
  const esVet = user?.role === 'veterinario';

  const [mareId, setMareId] = useState(typeof params.mare_id === 'string' ? params.mare_id : '');
  const [stallionId, setStallionId] = useState('');
  const [stallionName, setStallionName] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [tipo, setTipo] = useState<TipoServicio>('monta_natural');
  const [recipientId, setRecipientId] = useState('');
  const [vetName, setVetName] = useState('');
  const [notas, setNotas] = useState('');
  const [hoja, setHoja] = useState<'yegua' | 'padrillo' | 'tipo' | 'receptora' | null>(null);
  const [error, setError] = useState('');

  const yeguas = plantel?.yeguas ?? [];
  const padrillos = plantel?.padrillos ?? [];
  const receptoras = plantel?.receptoras ?? [];

  // Con un solo padrillo en el plantel, queda elegido.
  useEffect(() => {
    if (!stallionId && padrillos.length === 1) setStallionId(padrillos[0].horse.id);
  }, [padrillos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const yegua = yeguas.find((p) => p.horse.id === mareId)?.horse;
  const padrillo = padrillos.find((p) => p.horse.id === stallionId)?.horse;
  const receptora = receptoras.find((p) => p.horse.id === recipientId)?.horse;
  const deAfuera = stallionId === AFUERA;

  const sucio = !!(stallionName || vetName || notas || recipientId);
  const guardado = useGuardiaDescartar(sucio);

  const puede = !!mareId && (deAfuera ? !!stallionName.trim() : !!stallionId)
    && (tipo !== 'transferencia_embrionaria' || !!recipientId) && !crear.isPending;

  const guardar = () => {
    if (!puede) return;
    setError('');
    crear.mutate({
      mare_id: mareId,
      stallion_id: deAfuera ? null : stallionId,
      stallion_name: deAfuera ? stallionName.trim() : null,
      service_date: fecha,
      type: tipo,
      recipient_mare_id: tipo === 'transferencia_embrionaria' ? recipientId : null,
      vet_name: esVet ? null : vetName.trim() || null,
      notes: notas.trim() || null,
    }, {
      onSuccess: (ciclo) => {
        haptic.success();
        guardado.current = true;
        toast.success(`Servicio de ${ciclo.mare.name} registrado`);
        router.back();
      },
      onError: (e) => { haptic.error(); setError(mensajeError(e)); },
    });
  };

  const acciones: Accion[] = useMemo(() => {
    if (hoja === 'yegua') return yeguas.map((p) => ({ label: p.horse.name, onPress: () => setMareId(p.horse.id) }));
    if (hoja === 'receptora') return receptoras.map((p) => ({ label: p.horse.name, onPress: () => setRecipientId(p.horse.id) }));
    if (hoja === 'tipo') return TIPOS.map((t) => ({ label: TIPO_SERVICIO_TEXTO[t], onPress: () => setTipo(t) }));
    if (hoja === 'padrillo') {
      return [
        ...padrillos.map((p) => ({ label: p.horse.name, onPress: () => setStallionId(p.horse.id) })),
        { label: 'Padrillo de afuera', onPress: () => setStallionId(AFUERA) },
      ];
    }
    return [];
  }, [hoja, yeguas, padrillos, receptoras]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {!isLoading && yeguas.length === 0 ? <SheetHeader title="Nuevo servicio" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} /> : null}
      {!isLoading && yeguas.length === 0 ? (
        <EmptyState icon={Sprout} title="Sin yeguas en el plantel" message="Agregá yeguas madre al plantel para registrar servicios." />
      ) : (
        <ScrollView
          {...scrollHoja}
          stickyHeaderIndices={[0]}
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {/* Encabezado fijo dentro de la lista: en iOS 26 la lista de una hoja se
              dibujaba encima de un encabezado hermano (Cancelar / ✓ tapados). */}
          <SheetHeader title="Nuevo servicio" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} />
          <Section style={{ marginTop: 8 }}>
            <CampoElegir label="Yegua" valor={yegua?.name} placeholder="Elegir" onPress={() => setHoja('yegua')} />
            <CampoElegir
              label="Padrillo"
              valor={deAfuera ? 'De afuera' : padrillo?.name}
              placeholder="Elegir"
              onPress={() => setHoja('padrillo')}
            />
            {deAfuera ? (
              <CampoTexto value={stallionName} onChangeText={setStallionName} placeholder="Nombre del padrillo" autoCapitalize="words" />
            ) : null}
          </Section>

          <Section>
            <DatePicker label="Fecha" value={fecha} onChange={setFecha} maxDate={aDate(hoyISO())} />
            <CampoElegir label="Tipo" valor={TIPO_SERVICIO_TEXTO[tipo]} onPress={() => setHoja('tipo')} />
            {tipo === 'transferencia_embrionaria' ? (
              <CampoElegir
                label="Receptora"
                valor={receptora?.name}
                placeholder={receptoras.length ? 'Elegir' : 'Sin receptoras'}
                onPress={() => { if (receptoras.length) setHoja('receptora'); }}
              />
            ) : null}
          </Section>

          <Section>
            {!esVet ? (
              <CampoTexto value={vetName} onChangeText={setVetName} placeholder="Veterinario (opcional)" autoCapitalize="words" />
            ) : null}
            <CampoTexto value={notas} onChangeText={setNotas} placeholder="Notas" multiline />
          </Section>

          <ErrorForm texto={error} />
        </ScrollView>
      )}

      <ActionSheet
        visible={hoja !== null}
        onClose={() => setHoja(null)}
        title={hoja === 'yegua' ? 'Yegua' : hoja === 'padrillo' ? 'Padrillo' : hoja === 'receptora' ? 'Receptora' : 'Tipo de servicio'}
        acciones={acciones}
      />
    </View>
  );
}
