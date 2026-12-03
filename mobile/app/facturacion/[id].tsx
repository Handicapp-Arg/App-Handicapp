import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBills, useSendBill, useApproveBill, useDisputeBill, STATUS_META, monthLabel, type Bill } from '../../hooks/use-billing';
import { formatMoney } from '../../lib/currency';
import { useAuth } from '../../lib/auth';
import { ScreenHeader } from '../../components/ScreenHeader';
import { FormSheet } from '../../components/FormSheet';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { useToast } from '../../components/Toast';
import { haptic } from '../../lib/haptics';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { Section, Row, Card, Button, Pill, ios, ui } from '../../components/ui';

/** Estado con colores del theme (STATUS_META trae hex fijos). */
const estado = (status: Bill['status'], c: ThemeColors) => ({
  borrador:  { label: 'Borrador',   bg: c.surfaceAlt,  text: c.textMuted },
  enviada:   { label: 'Enviada',    bg: c.warningSoft, text: c.warning },
  aprobada:  { label: 'Aprobada',   bg: c.successSoft, text: c.success },
  disputada: { label: 'Observada',  bg: c.dangerSoft,  text: c.danger },
}[status] ?? { label: STATUS_META[status]?.label ?? '', bg: c.surfaceAlt, text: c.textMuted });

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
    } catch {
      haptic.error();
      toast.error('No se pudo enviar la observación. Intentá de nuevo.');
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

export default function FacturaDetalleScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();

  // No hay endpoint GET /billing/:id: la factura sale del cache de la lista.
  const { data: bills, isLoading, isError, refetch } = useBills();
  const bill = bills?.find((b) => b.id === id);

  const sendBill = useSendBill();
  const approveBill = useApproveBill();
  const [disputing, setDisputing] = useState(false);

  const isEst = user?.role === 'establecimiento';
  const isProp = user?.role === 'propietario';

  const handleSend = () => {
    if (!bill) return;
    haptic.medium();
    Alert.alert('Enviar factura', '¿Enviás esta factura al propietario?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Enviar', onPress: () => { haptic.success(); sendBill.mutate(bill.id); } },
    ]);
  };

  const handleApprove = () => {
    if (!bill) return;
    haptic.medium();
    Alert.alert('Aprobar factura', '¿Confirmás que aprobás esta factura?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Aprobar', onPress: () => { haptic.success(); approveBill.mutate(bill.id); } },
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

  if (isLoading || !bill) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: ui.inset, paddingTop: 16, gap: 20 }}>
        <ScreenHeader title="Factura" />
        <Skeleton width="100%" height={128} borderRadius={ui.groupRadius} />
        <Skeleton width="100%" height={160} borderRadius={ui.groupRadius} />
      </View>
    );
  }

  const est = estado(bill.status, c);
  const showActions = (isEst && bill.status === 'borrador') || (isProp && bill.status === 'enviada');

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
            {bill.horse?.name ? `${bill.horse.name} · ` : ''}{monthLabel(bill.month, bill.year)}
          </Text>
          <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]}>{formatMoney(bill.total, bill.currency)}</Text>
          <Pill label={est.label} color={est.text} bg={est.bg} style={{ alignSelf: 'flex-start', marginTop: 10 }} />
        </Card>

        <Section header="Qué te cobran">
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
          {isEst && bill.status === 'borrador' ? (
            <Button title="Enviar al propietario" onPress={handleSend} loading={sendBill.isPending} style={{ flex: 1 }} />
          ) : null}
          {isProp && bill.status === 'enviada' ? (
            <>
              <Button title="Observar" kind="gray" onPress={() => setDisputing(true)} style={{ flex: 1 }} />
              <Button title="Aprobar" onPress={handleApprove} loading={approveBill.isPending} style={{ flex: 1 }} />
            </>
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
