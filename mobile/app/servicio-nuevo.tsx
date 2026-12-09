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
import { useAgregarAlPlantel, useCrearServicio, usePlantel } from '../hooks/use-reproduccion';
import { useHorses } from '../hooks/use-horses';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { TIPO_SERVICIO_TEXTO, type TipoServicio } from '../../packages/shared/src';

const TIPOS = Object.keys(TIPO_SERVICIO_TEXTO) as TipoServicio[];
const AFUERA = '__afuera__';

export default function ServicioNuevoSheet() {
  return <PuertaReproduccion carga><Hoja /></PuertaReproduccion>;
}

/**
 * Hoja "Nuevo servicio": yegua y padrillo del plantel o de los caballos del
 * haras que todavía no están en él (al guardar se suman solos: así se le da
 * servicio a una yegua recién llegada sin pasar antes por el plantel), o
 * padrillo "de afuera" por nombre, fecha, tipo, receptora (solo transferencia), veterinario
 * por nombre y notas. Al guardar, el backend agenda los controles sugeridos.
 */
function Hoja() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mare_id?: string }>();
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const { data: plantel, isLoading } = usePlantel();
  const crear = useCrearServicio();
  const agregar = useAgregarAlPlantel();
  const { data: caballos } = useHorses();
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

  const receptoras = plantel?.receptoras ?? [];
  // Quien administra el haras puede sumar al plantel; el veterinario, no.
  const gestiona = !!plantel?.nivel?.gestiona;
  const enPlantel = useMemo(() => new Set([
    ...(plantel?.yeguas ?? []), ...(plantel?.padrillos ?? []), ...(plantel?.receptoras ?? []),
  ].map((p) => p.horse.id)), [plantel]);
  const fuera = useMemo(
    () => (gestiona ? (caballos ?? []).filter((h) => !enPlantel.has(h.id)) : []),
    [gestiona, caballos, enPlantel],
  );
  /** Plantel primero; después las hembras (o sin sexo cargado) del haras. */
  const yeguas = useMemo(() => [
    ...(plantel?.yeguas ?? []).map((p) => ({ horse: p.horse, nueva: false })),
    ...fuera.filter((h) => h.sex !== 'macho' && h.sex !== 'castrado').map((h) => ({ horse: h, nueva: true })),
  ], [plantel, fuera]);
  const padrillos = useMemo(() => [
    ...(plantel?.padrillos ?? []).map((p) => ({ horse: p.horse, nueva: false })),
    ...fuera.filter((h) => h.sex === 'macho').map((h) => ({ horse: h, nueva: true })),
  ], [plantel, fuera]);

  // Con un solo padrillo en el plantel, queda elegido.
  const delPlantel = plantel?.padrillos ?? [];
  useEffect(() => {
    if (!stallionId && delPlantel.length === 1) setStallionId(delPlantel[0].horse.id);
  }, [delPlantel.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const yeguaSel = yeguas.find((p) => p.horse.id === mareId);
  const padrilloSel = padrillos.find((p) => p.horse.id === stallionId);
  const yegua = yeguaSel?.horse;
  const padrillo = padrilloSel?.horse;
  const receptora = receptoras.find((p) => p.horse.id === recipientId)?.horse;
  const deAfuera = stallionId === AFUERA;

  const sucio = !!(stallionName || vetName || notas || recipientId);
  const guardado = useGuardiaDescartar(sucio);

  const ocupado = crear.isPending || agregar.isPending;
  const puede = !!mareId && (deAfuera ? !!stallionName.trim() : !!stallionId)
    && (tipo !== 'transferencia_embrionaria' || !!recipientId) && !ocupado;

  const guardar = async () => {
    if (!puede) return;
    setError('');
    // La yegua o el padrillo que no estaban en el plantel entran ahora.
    try {
      if (yeguaSel?.nueva) await agregar.mutateAsync({ horse_id: mareId, kind: 'yegua' });
      if (!deAfuera && padrilloSel?.nueva) await agregar.mutateAsync({ horse_id: stallionId, kind: 'padrillo' });
    } catch (e) {
      haptic.error();
      setError(mensajeError(e));
      return;
    }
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
      <SheetHeader title="Nuevo servicio" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={ocupado} />
      {!isLoading && yeguas.length === 0 ? (
        <EmptyState icon={Sprout} title="Sin yeguas" message="Cargá la yegua como caballo del haras (hembra) para registrarle servicios." />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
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
