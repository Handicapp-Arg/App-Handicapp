import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Receipt } from 'lucide-react-native';
import {
  useBills, useSendBill, useDisputeBill, usePayBill, useResolveBill, monthLabel, estadoFactura, colorEstado,
  conceptoDe, labelCategoria, noDisponible, ETIQUETA_ESTADO, AVISO_NO_DISPONIBLE,
} from '../../hooks/use-billing';
import { fechaHumana } from '../../lib/fechas';
import { SoloParaRol } from '../../components/SoloParaRol';
import { mensajeDelServidor } from '../../lib/errores';
import { formatMoney } from '../../lib/currency';
import { useAuth } from '../../lib/auth';
import { ScreenHeader } from '../../components/ScreenHeader';
import { FormSheet } from '../../components/FormSheet';
import { ErrorState } from '../../components/ErrorState';
import { EmptyState } from '../../components/EmptyState';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { Section, Row, Card, Button, Pill, ios, ui } from '../../components/ui';

function DisputeSheet({ visible, onClose, billId }: { visible: boolean; onClose: () => void; billId: string }) {
  const { c } = useTheme();
  const toast = useToast();
  const dispute = useDisputeBill();
  const [reason, setReason] = useState('');

  // La hoja no se destruye al cerrarse, así que el motivo se limpia al abrir.
  useEffect(() => { if (visible) setReason(''); }, [visible]);

  const enviar = async () => {
    try {
      await dispute.mutateAsync({ id: billId, reason });
      haptic.success();
      onClose();
    } catch (err) {
      haptic.error();
      // El servidor explica por qué (p. ej. una factura que ya no se puede observar).
      toast.error(mensajeDelServidor(err, 'No se pudo enviar la observación. Intentá de nuevo.'));
    }
  };

  return (
    <FormSheet
      visible={visible}
      onClose={onClose}
      title="Observar factura"
      footer={
        <Button
          title="Enviar la observación"
          kind="destructive"
          style={{ flex: 1 }}
          disabled={!reason.trim()}
          loading={dispute.isPending}
          onPress={() => { void enviar(); }}
        />
      }
    >
      <Text style={[ios.subhead, { color: c.textMuted }]}>Contá qué no cierra para que el establecimiento lo revise.</Text>
      <TextInput
        style={[ios.body, st.motivo, { color: c.text, backgroundColor: c.surfaceAlt }]}
        value={reason}
        onChangeText={setReason}
        multiline
        placeholder="Qué querés observar"
        placeholderTextColor={c.textFaint}
      />
    </FormSheet>
  );
}

function FacturaDetallePantalla() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();

  // No hay endpoint GET /billing/:id: la factura sale del cache de la lista.
  const { data: bills, isLoading, isError, refetch } = useBills();
  const bill = bills?.find((b) => b.id === id);

  const sendBill = useSendBill();
  const pagar = usePayBill();
  const resolver = useResolveBill();
  const toast = useToast();
  const [disputing, setDisputing] = useState(false);

  // El admin puede lo mismo que el establecimiento sobre una factura enviada.
  const isEst = user?.role === 'establecimiento';
  const cobra = isEst || user?.role === 'admin';

  const fallo = (err: unknown) => {
    haptic.error();
    if (noDisponible(err)) toast.info(AVISO_NO_DISPONIBLE);
    else toast.error(mensajeDelServidor(err, 'No se pudo guardar. Probá de nuevo.'));
  };
  const desmarcarPago = (billId: string) => {
    pagar.mutate({ id: billId, paid: false }, { onSuccess: () => haptic.light(), onError: fallo });
  };
  const marcarPagada = () => {
    if (!bill) return;
    Alert.alert('Marcar pagada', `${conceptoDe(bill)}: ${formatMoney(bill.total, bill.currency)}.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Marcar pagada',
        onPress: () => pagar.mutate({ id: bill.id }, {
          onSuccess: () => {
            haptic.success();
            toast.success('Pago registrado', { label: 'Deshacer', onPress: () => desmarcarPago(bill.id) });
          },
          onError: fallo,
        }),
      },
    ]);
  };
  const quitarPago = () => {
    if (!bill) return;
    Alert.alert('Desmarcar el pago', 'La factura vuelve a figurar impaga.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desmarcar', style: 'destructive', onPress: () => desmarcarPago(bill.id) },
    ]);
  };
  const darPorResuelta = () => {
    if (!bill) return;
    resolver.mutate(bill.id, {
      onSuccess: () => { haptic.success(); toast.success('Observación resuelta'); },
      onError: fallo,
    });
  };
  const isProp = user?.role === 'propietario';

  const handleSend = () => {
    if (!bill) return;
    haptic.medium();
    Alert.alert('Enviar factura', '¿Enviás esta factura? Queda directo en la cuenta del propietario.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Enviar', onPress: () => { haptic.success(); sendBill.mutate(bill.id); } },
    ]);
  };

  if (isError && !bill) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader title="Factura" />
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  if (!isLoading && !bill) {
    // La lista llegó pero esa factura no está (borrada, link viejo): nunca carga eterna.
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader title="Factura" />
        <EmptyState icon={Receipt} title="No encontrada" message="Esta factura ya no existe o no tenés acceso." />
      </View>
    );
  }

  if (!bill) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: ui.inset, paddingTop: 16, gap: 20 }}>
        <ScreenHeader title="Factura" />
        <Skeleton width="100%" height={128} borderRadius={ui.groupRadius} />
        <Skeleton width="100%" height={160} borderRadius={ui.groupRadius} />
      </View>
    );
  }

  const estado = estadoFactura(bill);
  const est = colorEstado(estado, c);
  // El propietario solo puede observar una factura enviada y todavía impaga.
  const puedeObservar = isProp && estado === 'enviada';
  const puedeEnviar = isEst && estado === 'borrador';
  // Quien cobra marca el pago (pagar una observada la da por resuelta).
  const puedeCobrar = cobra && (estado === 'enviada' || estado === 'observada');
  const puedeResolver = cobra && estado === 'observada';
  const showActions = puedeEnviar || puedeObservar || puedeCobrar;
  const categoria = labelCategoria(bill.category);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: showActions ? 24 : insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Factura" />

        {/* El backend no manda vencimiento ni emisor: no se inventan. */}
        <Card style={{ marginHorizontal: ui.inset, marginTop: 8 }}>
          <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>
            {bill.horse?.name ? `${bill.horse.name} · ` : ''}{bill.issue_date ? fechaHumana(bill.issue_date) : monthLabel(bill.month, bill.year)}
          </Text>
          <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]}>{formatMoney(bill.total, bill.currency)}</Text>
          <Pill label={ETIQUETA_ESTADO[estado]} color={est.text} bg={est.bg} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        </Card>

        {bill.concept || categoria || bill.paid_date ? (
          <Section>
            {[
              ...(bill.concept ? [<Row key="concepto" title="Concepto" value={bill.concept} />] : []),
              ...(categoria ? [<Row key="categoria" title="Categoría" value={categoria} />] : []),
              ...(bill.paid_date ? [
                <Row
                  key="pago"
                  title="Pagada"
                  subtitle={bill.payment_note ?? undefined}
                  value={cobra ? 'Desmarcar' : fechaHumana(bill.paid_date)}
                  valueStyle={cobra ? { color: c.brand } : undefined}
                  onPress={cobra ? quitarPago : undefined}
                  accessibilityLabel={cobra ? 'Pagada. Desmarcar el pago' : undefined}
                />,
              ] : []),
            ]}
          </Section>
        ) : null}

        <Section header={cobra ? 'Detalle' : 'Qué te cobran'}>
          {[
            ...bill.items.map((item, i) => (
              <Row
                key={`i${i}`}
                title={item.description}
                subtitle={`${item.quantity} × ${formatMoney(item.unit_price, bill.currency)}`}
                value={formatMoney(item.total, bill.currency)}
                valueStyle={{ color: c.text, fontVariant: ['tabular-nums'] }}
              />
            )),
            <Row
              key="total"
              title="Total"
              titleStyle={{ fontWeight: '600' }}
              value={formatMoney(bill.total, bill.currency)}
              valueStyle={{ color: c.text, fontWeight: '700', fontVariant: ['tabular-nums'] }}
            />,
          ]}
        </Section>

        {bill.dispute_reason ? (
          <Section header="Observación">
            <Text style={[ios.body, st.parrafo, { color: c.danger }]}>{bill.dispute_reason}</Text>
          </Section>
        ) : null}

        {bill.notes ? (
          <Section header="Notas">
            <Text style={[ios.body, st.parrafo, { color: c.text }]}>{bill.notes}</Text>
          </Section>
        ) : null}
      </ScrollView>

      {showActions ? (
        <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
          {puedeEnviar ? (
            <Button title="Enviar al propietario" onPress={handleSend} loading={sendBill.isPending} style={{ flex: 1 }} />
          ) : null}
          {puedeResolver ? (
            <Button title="Resolver" kind="gray" onPress={darPorResuelta} loading={resolver.isPending} style={{ flex: 1 }} />
          ) : null}
          {puedeCobrar ? (
            <Button title="Marcar pagada" onPress={marcarPagada} loading={pagar.isPending} style={{ flex: 1 }} />
          ) : null}
          {puedeObservar ? (
            <Button title="Observar" kind="gray" onPress={() => { haptic.light(); setDisputing(true); }} style={{ flex: 1 }} />
          ) : null}
        </View>
      ) : null}

      <DisputeSheet visible={disputing} billId={bill.id} onClose={() => setDisputing(false)} />
    </View>
  );
}

const st = StyleSheet.create({
  motivo: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, height: 110, textAlignVertical: 'top' },
  parrafo: { paddingHorizontal: 16, paddingVertical: 13 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: ui.inset, paddingTop: 10 },
});

/** Facturación: solo propietario, establecimiento y admin (lib/menu-rol). */
export default function FacturaDetalleScreen() {
  return <SoloParaRol seccion="facturacion"><FacturaDetallePantalla /></SoloParaRol>;
}
