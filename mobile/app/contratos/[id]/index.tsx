import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, X, ShieldCheck, FileText } from 'lucide-react-native';
import { useContracts, useRejectContract, useDeleteContract } from '../../../hooks/use-contracts';
import { useAuth } from '../../../lib/auth';
import { SoloParaRol } from '../../../components/SoloParaRol';
import { ScreenHeader } from '../../../components/ScreenHeader';
import { Routes, nav } from '../../../lib/routes';
import { Skeleton } from '../../../components/Skeleton';
import { EmptyState } from '../../../components/EmptyState';
import { ErrorState } from '../../../components/ErrorState';
import { FormSheet } from '../../../components/FormSheet';
import { AppImage } from '../../../components/AppImage';
import { haptic } from '../../../lib/haptics';
import { fechaHumana } from '../../../lib/fechas';
import { useTheme } from '../../../lib/theme';
import { Section, Row, Card, Button, IconTile, TileNeutro, ios, ui } from '../../../components/ui';

function ContratoDetailScreenPantalla() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { c } = useTheme();
  // No hay endpoint por id: el detalle sale de la lista ya cacheada.
  const { data: contracts, isLoading, isError, refetch } = useContracts();
  const rejectContract = useRejectContract();
  const deleteContract = useDeleteContract();

  const contract = contracts?.find((ct) => ct.id === id) ?? null;

  const [rejecting, setRejecting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  // La hoja queda montada: limpiamos el motivo cada vez que se abre.
  useEffect(() => { if (rejecting) setRejectReason(''); }, [rejecting]);

  if (!contract && !isLoading) {
    // Sin la lista (error) o sin ese contrato (borrado, link viejo): nunca carga eterna.
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <ScreenHeader title="Contrato" />
        {isError && !contracts ? (
          <ErrorState onRetry={() => { void refetch(); }} />
        ) : (
          <EmptyState icon={FileText} title="No encontrado" message="Este contrato ya no existe o no tenés acceso." />
        )}
      </View>
    );
  }

  if (!contract) {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, paddingHorizontal: ui.inset, paddingTop: 16, gap: 20 }}>
        <ScreenHeader title="Contrato" />
        <Skeleton width="100%" height={200} borderRadius={ui.groupRadius} />
        <Skeleton width="100%" height={110} borderRadius={ui.groupRadius} />
      </View>
    );
  }

  const isOwner = contract.owner_id === user?.id;
  const isEstab = contract.establishment_id === user?.id;
  const ownerSigned = !!contract.signed_at;
  const estabSigned = !!contract.establishment_signed_at;
  const fmtDate = (d: string | null) => (d ? fechaHumana(d) : '');

  const showOwnerActions = isOwner && contract.status === 'pending' && !ownerSigned;
  const showEstabSign = isEstab && contract.status === 'pending' && !estabSigned;
  const showActions = showOwnerActions || showEstabSign;

  const contraparte = isOwner ? contract.establishment?.name : contract.owner?.name;

  const tileFirma = (firmo: boolean) => (
    <IconTile color={firmo ? c.sys.green : c.sys.gray}>
      {firmo ? <Check size={18} color="#FFFFFF" strokeWidth={2.8} /> : <X size={18} color="#FFFFFF" strokeWidth={2.8} />}
    </IconTile>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: showActions ? 24 : insets.bottom + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Contrato" />

        <View style={st.titulo}>
          <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">{contract.title}</Text>
          {contraparte || contract.horse ? (
            <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
              {[contraparte, contract.horse?.name].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>

        {contract.status === 'rejected' ? (
          <Section>
            <Row
              title="Rechazado"
              subtitle={contract.rejection_reason ?? undefined}
              titleStyle={{ color: c.danger, fontWeight: '600' }}
              left={<IconTile color={c.sys.red}><X size={18} color="#FFFFFF" strokeWidth={2.8} /></IconTile>}
            />
          </Section>
        ) : null}

        {/* El texto del contrato ES el contenido: va en tarjeta, sin recortar. */}
        <Card style={{ marginHorizontal: ui.inset, marginTop: 16 }}>
          <Text style={[ios.subhead, { color: c.text, lineHeight: 22 }]}>{contract.body}</Text>
        </Card>

        <Section header="Firmas" separatorIndent={58}>
          <Row
            title="Caballeriza"
            value={estabSigned ? fmtDate(contract.establishment_signed_at) : (contract.status === 'pending' ? 'Falta firmar' : 'Sin firma')}
            valueStyle={estabSigned || contract.status !== 'pending' ? undefined : { color: c.warning, fontWeight: '600' }}
            left={tileFirma(estabSigned)}
          />
          <Row
            title="Propietario"
            value={ownerSigned ? fmtDate(contract.signed_at) : (contract.status === 'pending' ? 'Falta firmar' : 'Sin firma')}
            valueStyle={ownerSigned || contract.status !== 'pending' ? undefined : { color: c.warning, fontWeight: '600' }}
            left={tileFirma(ownerSigned)}
          />
          {contract.body_hash ? (
            <Row
              title="Texto protegido"
              value="No se puede cambiar"
              left={<TileNeutro Icon={ShieldCheck} />}
            />
          ) : null}
        </Section>

        {contract.status === 'signed' ? (
          <Section header="Firma electrónica">
            <View style={st.signRow}>
              {([
                { label: 'Establecimiento', name: contract.establishment_signed_name ?? contract.establishment?.name, url: contract.establishment_signature_url, at: contract.establishment_signed_at },
                { label: 'Propietario', name: contract.signed_name ?? contract.owner?.name, url: contract.owner_signature_url, at: contract.signed_at },
              ]).map((p) => (
                <View key={p.label} style={{ flex: 1 }}>
                  {p.url ? (
                    <AppImage source={{ uri: p.url }} style={[st.signImg, { backgroundColor: c.surfaceAlt }]} contentFit="contain" />
                  ) : (
                    <View style={[st.signImg, { backgroundColor: c.surfaceAlt }]} />
                  )}
                  <View style={[st.signLine, { backgroundColor: c.border }]} />
                  <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]} numberOfLines={1}>{p.name ?? 'Sin nombre'}</Text>
                  <Text style={[ios.caption, { color: c.textMuted }]}>{p.label} · {fmtDate(p.at)}</Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {isEstab && contract.status === 'pending' ? (
          <Section>
            <Row
              title="Cancelar contrato"
              destructive
              onPress={() => Alert.alert('Cancelar contrato', '¿Querés cancelar este contrato?', [
                { text: 'No', style: 'cancel' },
                { text: 'Sí, cancelar', style: 'destructive', // Volver recién cuando se borró: si falla, el error lo muestra el aviso global.
                  onPress: () => { haptic.light(); deleteContract.mutate(contract.id, { onSuccess: () => router.back() }); } },
              ])}
            />
          </Section>
        ) : null}
      </ScrollView>

      {showActions ? (
        <View style={[st.footer, { paddingBottom: insets.bottom + 12 }]}>
          {showOwnerActions ? (
            <Button title="Rechazar" kind="gray" onPress={() => setRejecting(true)} style={{ flex: 1 }} />
          ) : null}
          <Button
            title="Firmar"
            onPress={() => nav.push(router, Routes.contratoFirmar(contract.id))}
            style={{ flex: 1 }}
          />
        </View>
      ) : null}

      {/* Hoja rechazar: un solo campo opcional. */}
      <FormSheet
        visible={rejecting}
        onClose={() => setRejecting(false)}
        title="Rechazar contrato"
        footer={
          <Button
            title="Rechazar contrato"
            kind="destructive"
            style={{ flex: 1 }}
            loading={rejectContract.isPending}
            onPress={async () => {
              await rejectContract.mutateAsync({ id: contract.id, reason: rejectReason });
              haptic.success();
              setRejecting(false);
            }}
          />
        }
      >
        <TextInput
          style={[ios.body, st.input, { color: c.text, backgroundColor: c.surfaceAlt }]}
          value={rejectReason}
          onChangeText={setRejectReason}
          placeholder="Motivo del rechazo (opcional)"
          placeholderTextColor={c.textFaint}
          multiline
        />
      </FormSheet>
    </View>
  );
}

const st = StyleSheet.create({
  titulo: { paddingHorizontal: 20, paddingTop: 8 },
  signRow: { flexDirection: 'row', gap: 12, padding: 16 },
  signImg: { width: '100%', height: 64, borderRadius: 10 },
  signLine: { height: StyleSheet.hairlineWidth, marginTop: 2, marginBottom: 8 },
  footer: { flexDirection: 'row', gap: 12, paddingHorizontal: ui.inset, paddingTop: 10 },
  input: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, height: 110, textAlignVertical: 'top' },
});

/** Contratos: solo propietario, establecimiento y admin (lib/menu-rol). */
export default function ContratoDetailScreen() {
  return <SoloParaRol seccion="contratos"><ContratoDetailScreenPantalla /></SoloParaRol>;
}
