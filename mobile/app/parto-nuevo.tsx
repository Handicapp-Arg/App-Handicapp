import { useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Baby } from 'lucide-react-native';

import { SheetHeader, Section, Segmented, Button, HorseGlyph, ios } from '../components/ui';
import { ActionSheet } from '../components/ActionSheet';
import { DatePicker } from '../components/DatePicker';
import { EmptyState } from '../components/EmptyState';
import { useToast } from '../components/Toast';
import { CampoElegir, CampoTexto, SegmentoOpcional } from '../components/caballo/Campos';
import { PuertaReproduccion } from '../components/reproduccion/Puerta';
import {
  ErrorForm, SeccionControl, aDate, hoyISO, mensajeError, useGuardiaDescartar,
} from '../components/reproduccion/formulario';
import { diaCorto } from '../components/hoy/formato';
import { useCrearParto, useServicio, useServiciosRecientes } from '../hooks/use-reproduccion';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';
import { Routes, nav } from '../lib/routes';
import type { ResultadoParto } from '../../packages/shared/src';
import { useScrollHoja } from '../hooks/use-scroll-hoja';

const RESULTADOS: { value: ResultadoParto; label: string }[] = [
  { value: 'vivo', label: 'Vivo' },
  { value: 'muerto', label: 'Muerto' },
  { value: 'aborto', label: 'Aborto' },
];

export default function PartoNuevoSheet() {
  return <PuertaReproduccion carga><Hoja /></PuertaReproduccion>;
}

/**
 * Hoja "Parto": servicio con la yegua preñada, fecha, resultado, sexo, pelaje
 * y nombre del potrillo (opcional). Si nació vivo, el backend crea el potrillo
 * con madre y padre en el pedigrí: la hoja lo muestra y ofrece abrirlo.
 */
function Hoja() {
  const scrollHoja = useScrollHoja();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ servicio_id?: string }>();
  const { c } = useTheme();
  const toast = useToast();
  const { data, isLoading } = useServiciosRecientes();
  const crear = useCrearParto();

  const paramId = typeof params.servicio_id === 'string' ? params.servicio_id : '';
  const [servicioId, setServicioId] = useState(paramId);
  const { data: delParam } = useServicio(paramId || undefined);
  const [fecha, setFecha] = useState(hoyISO());
  const [resultado, setResultado] = useState<ResultadoParto>('vivo');
  const [sexo, setSexo] = useState<'macho' | 'hembra' | ''>('');
  const [pelaje, setPelaje] = useState('');
  const [nombre, setNombre] = useState('');
  const [notas, setNotas] = useState('');
  const [hoja, setHoja] = useState(false);
  const [error, setError] = useState('');
  const [potrillo, setPotrillo] = useState<{ id: string; name: string } | null>(null);

  const prenadas = useMemo(
    () => (data?.ciclos ?? []).filter((x) => x.status === 'preñada' && !x.parto).sort((a, b) => a.dias_para_parto - b.dias_para_parto),
    [data],
  );
  const ciclo = prenadas.find((x) => x.id === servicioId) ?? (delParam?.id === servicioId ? delParam : undefined);

  useEffect(() => {
    if (!servicioId && prenadas.length === 1) setServicioId(prenadas[0].id);
  }, [prenadas.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const sucio = !!(pelaje || nombre || notas || sexo);
  const guardado = useGuardiaDescartar(sucio && !potrillo);
  const puede = !!ciclo && !crear.isPending;

  const guardar = () => {
    if (!ciclo) return;
    setError('');
    crear.mutate({
      servicioId: ciclo.id,
      foaling_date: fecha,
      result: resultado,
      sex: resultado !== 'aborto' && sexo ? sexo : null,
      color: resultado !== 'aborto' ? pelaje.trim() || null : null,
      foal_name: resultado === 'vivo' ? nombre.trim() || null : null,
      notes: notas.trim() || null,
    }, {
      onSuccess: (r) => {
        haptic.success();
        guardado.current = true;
        if (r.parto?.foal) {
          setPotrillo(r.parto.foal);
        } else {
          toast.success(`Parto de ${r.mare.name} registrado`);
          router.back();
        }
      },
      onError: (e) => { haptic.error(); setError(mensajeError(e)); },
    });
  };

  // ─── Nació vivo: el potrillo ya es un caballo más ───
  if (potrillo) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <SheetHeader title="Parto" onCancel={() => router.back()} />
        <View style={st.listo}>
          <View style={[st.circulo, { backgroundColor: c.brandSoft }]}>
            <HorseGlyph size={40} color={c.brand} />
          </View>
          <Text style={[ios.title2, { color: c.text, textAlign: 'center' }]}>Nació {potrillo.name}</Text>
          <Text style={[ios.subhead, { color: c.textMuted, textAlign: 'center', marginTop: 6 }]}>
            Ya está en Caballos, con su madre y su padre en la genealogía.
          </Text>
          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 28 }}>
            <Button
              title={`Abrir a ${potrillo.name}`}
              onPress={() => { router.back(); setTimeout(() => nav.push(router, Routes.caballo(potrillo.id)), 0); }}
            />
            <Button title="Listo" kind="gray" onPress={() => router.back()} />
          </View>
        </View>
      </View>
    );
  }

  const sinNada = !isLoading && prenadas.length === 0 && !ciclo;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {sinNada ? <SheetHeader title="Parto" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} /> : null}
      {sinNada ? (
        <EmptyState icon={Baby} title="Sin yeguas preñadas" message="El parto se carga sobre un servicio con la preñez confirmada." />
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
          <SheetHeader title="Parto" onCancel={() => router.back()} onDone={guardar} doneDisabled={!puede} saving={crear.isPending} />
          <Section style={{ marginTop: 8 }}>
            <CampoElegir
              label="Yegua"
              valor={ciclo ? `${ciclo.mare.name} · ${ciclo.stallion.name}` : undefined}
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
          </Section>

          <SeccionControl header="Resultado">
            <Segmented options={RESULTADOS} value={resultado} onChange={setResultado} />
          </SeccionControl>

          {resultado !== 'aborto' ? (
            <Section header={resultado === 'vivo' ? 'Potrillo' : undefined}>
              <View style={{ padding: 12 }}>
                <SegmentoOpcional
                  opciones={[{ value: 'macho', label: 'Macho' }, { value: 'hembra', label: 'Hembra' }] as const}
                  valor={sexo}
                  onChange={(v) => setSexo(v)}
                />
              </View>
              <CampoTexto value={pelaje} onChangeText={setPelaje} placeholder="Pelaje (opcional)" />
              {resultado === 'vivo' ? (
                <CampoTexto value={nombre} onChangeText={setNombre} placeholder="Nombre (opcional)" autoCapitalize="words" />
              ) : null}
            </Section>
          ) : null}

          <Section footer={resultado === 'vivo' ? 'Se crea el potrillo a nombre del dueño de la yegua.' : undefined}>
            <CampoTexto value={notas} onChangeText={setNotas} placeholder="Notas" multiline />
          </Section>

          <ErrorForm texto={error} />
        </ScrollView>
      )}

      <ActionSheet
        visible={hoja}
        onClose={() => setHoja(false)}
        title="Yegua preñada"
        acciones={prenadas.map((x) => ({
          label: `${x.mare.name} · parto probable ${diaCorto(x.fecha_probable_parto)}`,
          onPress: () => setServicioId(x.id),
        }))}
      />
    </View>
  );
}

const st = StyleSheet.create({
  listo: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingBottom: 60 },
  circulo: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
});
