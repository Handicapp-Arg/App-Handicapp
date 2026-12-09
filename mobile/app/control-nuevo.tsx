import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Stethoscope } from 'lucide-react-native';

import { SheetHeader, Section, Row, Segmented } from '../components/ui';
import { ActionSheet } from '../components/ActionSheet';
import { DatePicker } from '../components/DatePicker';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { CampoElegir, CampoTexto, SegmentoOpcional } from '../components/caballo/Campos';
import { OpcionFila } from '../components/gestion/Campos';
import { Punto } from '../components/reproduccion/piezas';
import { PuertaReproduccion } from '../components/reproduccion/Puerta';
import {
  ErrorForm, aDate, diasEntre, hoyISO, mensajeError, useGuardiaDescartar,
} from '../components/reproduccion/formulario';
import { diaCorto } from '../components/hoy/formato';
import { useCrearControl, useServicio, useServiciosRecientes } from '../hooks/use-reproduccion';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { RESULTADO_CONTROL_TEXTO, type ResultadoControl, type TonoEstado } from '../../packages/shared/src';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

const RESULTADOS = Object.keys(RESULTADO_CONTROL_TEXTO) as ResultadoControl[];
const ABIERTOS = ['servida', 'en_control', 'preñada'];
const TONO_RESULTADO: Record<ResultadoControl, TonoEstado> = { preñada: 'verde', vacia: 'gris', dudosa: 'naranja', reabsorcion: 'rojo' };

export default function ControlNuevoSheet() {
  return <PuertaReproduccion carga><Hoja /></PuertaReproduccion>;
}

/**
 * Hoja "Nuevo control" (ecografía): servicio abierto, fecha (entre el servicio
 * y hoy), resultado y, si está preñada, embriones y latido. Muestra los días
 * post-servicio que dan esa fecha.
 */
function Hoja() {
  const scrollHoja = useScrollHoja();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ servicio_id?: string }>();
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const esVet = user?.role === 'veterinario';
  const { data, isLoading } = useServiciosRecientes();
  const crear = useCrearControl();

  const paramId = typeof params.servicio_id === 'string' ? params.servicio_id : '';
  const [servicioId, setServicioId] = useState(paramId);
  const { data: delParam } = useServicio(paramId || undefined);
  const [fecha, setFecha] = useState(hoyISO());
  const [resultado, setResultado] = useState<ResultadoControl>('preñada');
  const [embriones, setEmbriones] = useState<'1' | '2' | '3'>('1');
  const [latido, setLatido] = useState<'si' | 'no' | ''>('');
  const [vetName, setVetName] = useState('');
  const [notas, setNotas] = useState('');
  const [hoja, setHoja] = useState(false);
  const [error, setError] = useState('');

  const abiertos = useMemo(
    () => (data?.ciclos ?? []).filter((x) => ABIERTOS.includes(x.status) && !x.parto),
    [data],
  );
  const ciclo = abiertos.find((x) => x.id === servicioId) ?? (delParam?.id === servicioId ? delParam : undefined);

  // Con un solo servicio abierto, queda elegido.
  useEffect(() => {
    if (!servicioId && abiertos.length === 1) setServicioId(abiertos[0].id);
  }, [abiertos.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // La fecha no puede quedar antes del servicio.
  useEffect(() => {
    if (ciclo && fecha < ciclo.service_date) setFecha(ciclo.service_date);
  }, [ciclo?.service_date]); // eslint-disable-line react-hooks/exhaustive-deps

  const dias = ciclo ? diasEntre(ciclo.service_date, fecha) : null;
  const sucio = !!(notas || vetName || latido);
  const guardado = useGuardiaDescartar(sucio);
  const puede = !!ciclo && !crear.isPending;

  const guardar = () => {
    if (!ciclo) return;
    setError('');
    const prenada = resultado === 'preñada';
    crear.mutate({
      servicioId: ciclo.id,
      check_date: fecha,
      result: resultado,
      embryos: prenada ? Number(embriones) : null,
      heartbeat: prenada && latido ? latido === 'si' : null,
      vet_name: esVet ? null : vetName.trim() || null,
      notes: notas.trim() || null,
    }, {
      onSuccess: (r) => {
        haptic.success();
        guardado.current = true;
        toast.success(`${r.mare.name}: ${RESULTADO_CONTROL_TEXTO[resultado].toLowerCase()}`);
        router.back();
      },
      onError: (e) => { haptic.error(); setError(mensajeError(e)); },
    });
  };

  const sinNada = !isLoading && abiertos.length === 0 && !ciclo;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {sinNada ? <SheetHeader title="Nuevo control" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} /> : null}
      {sinNada ? (
        <EmptyState icon={Stethoscope} title="Sin servicios abiertos" message="Los controles se cargan sobre un servicio registrado." />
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
          <SheetHeader title="Nuevo control" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} />
          <Section style={{ marginTop: 8 }}>
            <CampoElegir
              label="Servicio"
              valor={ciclo ? `${ciclo.mare.name} · ${diaCorto(ciclo.service_date)}` : undefined}
              placeholder="Elegir"
              onPress={() => setHoja(true)}
            />
            <DatePicker
              label="Fecha"
              value={fecha}
              onChange={setFecha}
              maxDate={aDate(hoyISO())}
              minDate={ciclo ? aDate(ciclo.service_date) : undefined}
            />
            {dias != null ? <Row title="Días post-servicio" value={String(dias)} valueStyle={{ fontVariant: ['tabular-nums'] }} /> : null}
          </Section>

          <Section header="Resultado" separatorIndent={36}>
            {RESULTADOS.map((r) => (
              <OpcionFila
                key={r}
                title={RESULTADO_CONTROL_TEXTO[r]}
                left={<Punto tono={TONO_RESULTADO[r]} size={10} />}
                selected={resultado === r}
                onPress={() => setResultado(r)}
              />
            ))}
          </Section>

          {resultado === 'preñada' ? (
            <Section header="Gestación">
              <View style={{ padding: 12, gap: 12 }}>
                <Segmented
                  options={[{ value: '1', label: 'Un embrión' }, { value: '2', label: 'Mellizos' }, { value: '3', label: 'Trillizos' }] as const}
                  value={embriones}
                  onChange={(v) => setEmbriones(v as '1' | '2' | '3')}
                />
                <SegmentoOpcional
                  opciones={[{ value: 'si', label: 'Con latido' }, { value: 'no', label: 'Sin latido' }] as const}
                  valor={latido}
                  onChange={(v) => setLatido(v)}
                />
              </View>
            </Section>
          ) : null}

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
        visible={hoja}
        onClose={() => setHoja(false)}
        title="Servicio abierto"
        acciones={abiertos.map((x) => ({ label: `${x.mare.name} · ${diaCorto(x.service_date)}`, onPress: () => setServicioId(x.id) }))}
      />
    </View>
  );
}
