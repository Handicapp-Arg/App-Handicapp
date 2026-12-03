import { useState } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl, Alert } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '../components/ScreenHeader';
import { Routes } from '../lib/routes';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { ListRowSkeleton } from '../components/Skeleton';
import { Segmented, Button, Pill, ios, ui } from '../components/ui';
import { useTheme, type ThemeColors } from '../lib/theme';
import {
  useBoardingRequests, useAcceptBoardingRequest, useRejectBoardingRequest,
  type BoardingRequest,
} from '../hooks/use-boarding-requests';
import { haptic } from '../lib/haptics';
import { fechaHumana } from '../lib/fechas';
import { conFeature } from '../components/Proximamente';

type Filter = 'pending' | 'accepted' | 'rejected';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'pending',  label: 'Pendientes' },
  { value: 'accepted', label: 'Aceptadas' },
  { value: 'rejected', label: 'Rechazadas' },
];

const statusMeta = (c: ThemeColors): Record<Filter, { bg: string; text: string; label: string }> => ({
  pending:  { bg: c.warningSoft, text: c.warning, label: 'Pendiente' },
  accepted: { bg: c.successSoft, text: c.success, label: 'Aceptada' },
  rejected: { bg: c.dangerSoft,  text: c.danger,  label: 'Rechazada' },
});

function RequestRow({ req, onAccept, onReject, pending }: {
  req: BoardingRequest; onAccept: () => void; onReject: () => void; pending: boolean;
}) {
  const { c } = useTheme();
  const status = statusMeta(c)[req.status];
  return (
    <View style={s.row}>
      <View style={s.rowHead}>
        <Text style={[ios.headline, { color: c.text, flex: 1 }]} numberOfLines={1}>{req.horse?.name ?? 'Caballo'}</Text>
        <Text style={[ios.subhead, { color: c.textMuted }]}>{fechaHumana(req.created_at)}</Text>
      </View>
      <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>
        {req.requester?.name ?? 'Solicitante'}{req.requester?.email ? ` · ${req.requester.email}` : ''}
      </Text>
      {req.message ? <Text style={[ios.subhead, { color: c.text, marginTop: 6 }]} numberOfLines={3}>“{req.message}”</Text> : null}
      {req.status === 'pending' ? (
        <View style={s.actions}>
          <Button title="Rechazar" kind="gray" small disabled={pending} onPress={onReject} style={{ flex: 1 }} />
          <Button title="Aceptar" small disabled={pending} onPress={onAccept} style={{ flex: 1 }} />
        </View>
      ) : (
        <Pill label={status.label} color={status.text} bg={status.bg} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
      )}
    </View>
  );
}

function SolicitudesScreen() {
  const [filter, setFilter] = useState<Filter>('pending');
  const { data, isLoading, isError, refetch, isRefetching } = useBoardingRequests();
  const accept = useAcceptBoardingRequest();
  const reject = useRejectBoardingRequest();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();

  const filtered = (data ?? []).filter((r) => r.status === filter);

  const handleAccept = (id: string, name: string) => {
    Alert.alert('Aceptar solicitud', `¿Confirmás el alojamiento de ${name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Aceptar', onPress: () => accept.mutate(id, { onSuccess: () => haptic.success(), onError: () => haptic.error() }) },
    ]);
  };

  const handleReject = (id: string, name: string) => {
    Alert.alert('Rechazar solicitud', `¿Rechazás el alojamiento de ${name}?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Rechazar', style: 'destructive', onPress: () => { haptic.light(); reject.mutate(id); } },
    ]);
  };

  const cabecera = (
    <View>
      <ScreenHeader title="Solicitudes" subtitle="Pensión de caballos" backTo={Routes.mas} />
      <Segmented options={FILTERS} value={filter} onChange={setFilter} style={s.seg} />
    </View>
  );

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      data={isLoading || isError ? [] : filtered}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={cabecera}
      contentContainerStyle={{ paddingBottom: insets.bottom + 32, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
      ListEmptyComponent={
        isLoading ? (
          <View style={{ padding: ui.inset, gap: 8 }}>{Array.from({ length: 5 }).map((_, i) => <ListRowSkeleton key={i} />)}</View>
        ) : isError ? (
          <ErrorState onRetry={refetch} />
        ) : (
          <EmptyState
            icon="document-text-outline"
            title={filter === 'pending' ? 'Sin solicitudes pendientes' : filter === 'accepted' ? 'Sin solicitudes aceptadas' : 'Sin solicitudes rechazadas'}
            message={filter === 'pending' ? 'Cuando alguien pida alojar un caballo, aparece acá.' : undefined}
          />
        )
      }
      renderItem={({ item, index }) => (
        <View style={[
          s.celda,
          { backgroundColor: c.surface },
          index === 0 && s.primera,
          index === filtered.length - 1 && s.ultima,
        ]}>
          {index > 0 ? <View style={[s.sep, { backgroundColor: c.border }]} /> : null}
          <RequestRow
            req={item}
            pending={accept.isPending || reject.isPending}
            onAccept={() => handleAccept(item.id, item.horse?.name ?? 'el caballo')}
            onReject={() => handleReject(item.id, item.horse?.name ?? 'el caballo')}
          />
        </View>
      )}
    />
  );
}

const s = StyleSheet.create({
  seg: { marginHorizontal: ui.inset, marginTop: 4, marginBottom: 16 },
  celda: { marginHorizontal: ui.inset },
  primera: { borderTopLeftRadius: ui.groupRadius, borderTopRightRadius: ui.groupRadius },
  ultima: { borderBottomLeftRadius: ui.groupRadius, borderBottomRightRadius: ui.groupRadius },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 16 },
  row: { padding: 16 },
  rowHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
});

// Sección "próximamente" (ver lib/features.ts): apagada, muestra Proximamente.
export default conFeature('solicitudes', SolicitudesScreen);
