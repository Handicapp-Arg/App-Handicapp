import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CircleCheck } from 'lucide-react-native';
import {
  useBulkBill, CATEGORIAS, labelCategoria, noDisponible, AVISO_NO_DISPONIBLE,
  type CategoriaFactura, type EmisionMasiva,
} from '../../hooks/use-billing';
import { useHorses } from '../../hooks/use-horses';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { formatMoney, numeroAR } from '../../lib/currency';
import { diaISO } from '../../lib/fechas';
import { mensajeDelServidor } from '../../lib/errores';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SoloParaRol } from '../../components/SoloParaRol';
import { DatePicker } from '../../components/DatePicker';
import { ActionSheet, type Accion } from '../../components/ActionSheet';
import { FotoCaballo } from '../../components/campo/piezas';
import { EmptyState } from '../../components/EmptyState';
import { CampoFila } from '../../components/caballo/CampoFila';
import { useToast } from '../../components/Toast';
import { Section, Row, Card, Button, Segmented, ios, ui } from '../../components/ui';

const MONEDAS: Record<'ARS' | 'USD', string> = { ARS: 'Pesos ($)', USD: 'Dólares (US$)' };

type Alcance = 'todos' | 'elegir';

/** Tilde de selección neutra (como `SelectorCaballo`): relleno del color del texto si está elegido, aro gris si no. */
function Tilde({ on }: { on: boolean }) {
  const { c } = useTheme();
  return (
    <View
      style={[st.tilde, on ? { backgroundColor: c.text, borderColor: c.text } : { borderColor: c.borderStrong }]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {on ? <Check size={15} color={c.bg} strokeWidth={3} /> : null}
    </View>
  );
}

/** Cómo terminó: cuántas se enviaron, el total y los que quedaron afuera con su motivo. */
function Resultado({ r, onListo }: { r: EmisionMasiva; onListo: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const n = r.creadas.length;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Cobro a varios" />
        <Card style={st.hero}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <CircleCheck size={18} color={c.success} strokeWidth={2.4} />
            <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>
              {n === 1 ? '1 factura enviada' : `${n} facturas enviadas`}
            </Text>
          </View>
          <Text style={[ios.largeTitle, { color: c.text, marginTop: 4, fontVariant: ['tabular-nums'] }]} numberOfLines={1} adjustsFontSizeToFit>
            {formatMoney(r.total, r.currency)}
          </Text>
          <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>Ya están en la cuenta de cada propietario.</Text>
        </Card>

        {r.omitidos.length > 0 ? (
          <Section header={r.omitidos.length === 1 ? '1 caballo quedó afuera' : `${r.omitidos.length} caballos quedaron afuera`}>
            {r.omitidos.map((o) => (
              <Row key={o.horse_id} title={o.horse_name} titleStyle={{ fontWeight: '600' }} subtitle={o.motivo} />
            ))}
          </Section>
        ) : null}
      </ScrollView>
      <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
        <Button title="Listo" onPress={onListo} />
      </View>
    </View>
  );
}

/**
 * Cobro a varios (`POST /billing/bulk`): la misma factura (pensión, gastos
 * comunes) para todos los caballos del establecimiento o para una selección.
 * El servidor genera una por caballo, a nombre de su dueño y ya enviada.
 */
function CobroAVariosPantalla() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const { data: horses, isLoading } = useHorses();
  const emitir = useBulkBill();

  // Facturables: caballos de otros dueños que están en el establecimiento (el
  // mismo criterio que el alta individual y que el servidor).
  const facturables = useMemo(
    () => (horses ?? [])
      .filter((h) => h.owner_id !== user?.id && (h.establishment_id || h.organization_id))
      .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [horses, user?.id],
  );

  const [concepto, setConcepto] = useState('');
  const [categoria, setCategoria] = useState<CategoriaFactura | null>(null);
  const [monto, setMonto] = useState('');
  const [moneda, setMoneda] = useState<'ARS' | 'USD'>('ARS');
  const [fecha, setFecha] = useState(() => diaISO(new Date()));
  const [alcance, setAlcance] = useState<Alcance>('todos');
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(() => new Set());
  const [notas, setNotas] = useState('');
  const [hoja, setHoja] = useState<'categoria' | 'moneda' | null>(null);
  const [resultado, setResultado] = useState<EmisionMasiva | null>(null);
  const montoRef = useRef<TextInput>(null);

  const porCaballo = numeroAR(monto);
  const montoOk = Number.isFinite(porCaballo) && porCaballo > 0;
  const cantidad = alcance === 'todos' ? facturables.length : elegidos.size;
  const total = montoOk ? Math.round(porCaballo * cantidad * 100) / 100 : 0;
  const puede = !!concepto.trim() && montoOk && cantidad > 0 && !emitir.isPending;
  const sucio = !resultado && (!!concepto.trim() || !!monto.trim() || elegidos.size > 0 || !!notas.trim());

  useEffect(() => {
    const quitar = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (!sucio) return;
      e.preventDefault();
      Alert.alert('¿Descartar el cobro?', 'Vas a perder lo que cargaste.', [
        { text: 'Seguir', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return quitar;
  }, [navigation, sucio]);

  const alternar = (id: string) => {
    setElegidos((prev) => {
      const s = new Set(prev);
      if (s.has(id)) s.delete(id); else s.add(id);
      return s;
    });
  };

  const enviar = async () => {
    try {
      const r = await emitir.mutateAsync({
        concept: concepto.trim(),
        category: categoria ?? undefined,
        amount: Math.round(porCaballo * 100) / 100,
        date: fecha,
        currency: moneda,
        ...(alcance === 'todos' ? { all_horses: true } : { horse_ids: [...elegidos] }),
        notes: notas.trim() || undefined,
      });
      haptic.success();
      setResultado(r);
    } catch (err) {
      haptic.error();
      if (noDisponible(err)) toast.info(AVISO_NO_DISPONIBLE);
      else toast.error(mensajeDelServidor(err, 'No se pudo emitir el cobro. Probá de nuevo.'));
    }
  };

  const confirmar = () => {
    if (!puede) return;
    haptic.medium();
    Alert.alert(
      `Cobrar ${formatMoney(total, moneda)}`,
      `${concepto.trim()}: ${formatMoney(porCaballo, moneda)} por caballo, ${cantidad === 1 ? '1 caballo' : `${cantidad} caballos`}. Se envía una factura por caballo a su propietario.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cobrar', onPress: () => { void enviar(); } },
      ],
    );
  };

  if (resultado) return <Resultado r={resultado} onListo={() => router.back()} />;

  const sinCaballos = !isLoading && facturables.length === 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 24 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader title="Cobro a varios" />

        {sinCaballos ? (
          <EmptyState
            icon={CircleCheck}
            title="Sin caballos para cobrar"
            message="Acá aparecen los caballos de propietarios que están en tu establecimiento."
          />
        ) : (
          <>
            <Section style={{ marginTop: 8 }}>
              <CampoFila
                value={concepto}
                onChange={setConcepto}
                placeholder="Concepto (ej: pensión de diciembre)"
                maxLength={200}
                returnKeyType="next"
                onSubmitEditing={() => montoRef.current?.focus()}
                blurOnSubmit={false}
              />
              <Row
                title="Categoría"
                value={labelCategoria(categoria) ?? 'Sin definir'}
                valueStyle={categoria ? undefined : { color: c.textFaint }}
                chevron
                onPress={() => setHoja('categoria')}
              />
              <CampoFila
                ref={montoRef}
                label="Monto por caballo"
                value={monto}
                onChange={setMonto}
                placeholder="0"
                keyboardType="decimal-pad"
                returnKeyType="done"
              />
              <Row title="Moneda" value={MONEDAS[moneda]} chevron onPress={() => setHoja('moneda')} />
              <DatePicker label="Fecha" value={fecha} onChange={setFecha} />
            </Section>

            <View style={st.alcance}>
              <Text style={[ios.subhead, st.rotulo, { color: c.text }]} accessibilityRole="header">A quiénes</Text>
              <Segmented
                options={[{ value: 'todos', label: 'Todos los caballos' }, { value: 'elegir', label: 'Elegir' }] as const}
                value={alcance}
                onChange={setAlcance}
              />
            </View>

            {alcance === 'todos' ? (
              <Text style={[ios.footnote, st.nota, { color: c.textMuted }]}>
                {facturables.length === 1 ? '1 caballo de propietario' : `${facturables.length} caballos de propietarios`}. Los propios del establecimiento no se cobran.
              </Text>
            ) : (
              <Section style={{ marginTop: 10 }} separatorIndent={68}>
                {facturables.map((h) => {
                  const on = elegidos.has(h.id);
                  return (
                    <Row
                      key={h.id}
                      title={h.name}
                      subtitle={h.owner?.name ?? undefined}
                      left={<FotoCaballo uri={h.image_url} nombre={h.name} size={40} />}
                      right={<Tilde on={on} />}
                      onPress={() => alternar(h.id)}
                      accessibilityLabel={`${h.name}${on ? ', elegido' : ''}`}
                    />
                  );
                })}
              </Section>
            )}

            <Section header="Notas">
              <TextInput
                style={[ios.body, st.notas, { color: c.text }]}
                value={notas}
                onChangeText={setNotas}
                multiline
                maxLength={1000}
                placeholder="Para los propietarios (opcional)"
                placeholderTextColor={c.textFaint}
              />
            </Section>
          </>
        )}
      </ScrollView>

      {sinCaballos ? null : (
        <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
          <View style={st.totalFila}>
            <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>
              {cantidad === 1 ? '1 caballo' : `${cantidad} caballos`}
            </Text>
            <Text style={[ios.title2, { color: c.text, fontVariant: ['tabular-nums'] }]}>{formatMoney(total, moneda)}</Text>
          </View>
          <Button title="Cobrar" onPress={confirmar} disabled={!puede} loading={emitir.isPending} />
        </View>
      )}

      <ActionSheet
        visible={hoja === 'categoria'}
        onClose={() => setHoja(null)}
        title="Categoría"
        acciones={[
          { label: 'Sin definir', onPress: () => setCategoria(null) },
          ...CATEGORIAS.map((cat): Accion => ({ label: cat.label, onPress: () => setCategoria(cat.value) })),
        ]}
      />
      <ActionSheet
        visible={hoja === 'moneda'}
        onClose={() => setHoja(null)}
        title="Moneda"
        acciones={(['ARS', 'USD'] as const).map((m): Accion => ({ label: MONEDAS[m], onPress: () => setMoneda(m) }))}
      />
    </View>
  );
}

const st = StyleSheet.create({
  hero: { marginHorizontal: ui.inset, marginTop: 8 },
  alcance: { marginHorizontal: ui.inset, marginTop: 20 },
  rotulo: { fontWeight: '600', paddingHorizontal: 20, marginBottom: 8 },
  nota: { paddingHorizontal: 20 + ui.inset, marginTop: 10 },
  tilde: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  notas: { minHeight: 88, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 13, textAlignVertical: 'top' },
  footer: { paddingHorizontal: ui.inset, paddingTop: 10, gap: 10 },
  totalFila: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
});

/** Solo el establecimiento emite (el admin necesitaría elegir a nombre de quién). */
export default function CobroAVariosScreen() {
  return <SoloParaRol seccion="facturacion" roles={['establecimiento']}><CobroAVariosPantalla /></SoloParaRol>;
}
