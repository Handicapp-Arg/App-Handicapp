import { useCallback, useState } from 'react';
import { View, ScrollView, RefreshControl, Alert } from 'react-native';
import { useRefrescoManual } from '../../components/hoy/useRefrescoManual';
import { useRouter } from 'expo-router';
import { Plus, Sprout, Trash2 } from 'lucide-react-native';

import { ScreenHeader, HeaderButton } from '../../components/ScreenHeader';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { SwipeableRow } from '../../components/SwipeableRow';
import { useToast } from '../../components/Toast';
import { Section, Row, Segmented, ui } from '../../components/ui';
import { PuertaReproduccion } from '../../components/reproduccion/Puerta';
import { Estado, FotoCaballo, datoClave, estadoPerfil } from '../../components/reproduccion/piezas';
import { diaCorto } from '../../components/hoy/formato';
import { useAccesoReproduccion, usePlantel, useQuitarDelPlantel } from '../../hooks/use-reproduccion';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { usePieConBarra } from '../../lib/barra';
import { Routes, nav } from '../../lib/routes';
import type { PerfilReproductivo } from '../../../packages/shared/src';

export default function ReproduccionScreen() {
  return <PuertaReproduccion><Plantel /></PuertaReproduccion>;
}

/**
 * Reproducción (docs/HARAS.md): el plantel agrupado en Padrillos, Yeguas y
 * Receptoras, cada uno con su estado y el dato que importa. La cabecera dice
 * la temporada. El haras agrega caballos de su organización y los quita
 * deslizando; el resto (veterinario, dueño de una yegua) solo mira.
 */
function Plantel() {
  const router = useRouter();
  const { c } = useTheme();
  const toast = useToast();
  const pie = usePieConBarra();
  const { acceso } = useAccesoReproduccion();
  const orgs = acceso?.organizaciones ?? [];
  const [orgId, setOrgId] = useState<string | undefined>(undefined);
  const { data, isLoading, isError, refetch } = usePlantel(true, orgs.length > 1 ? orgId ?? orgs[0]?.id : undefined);
  const quitar = useQuitarDelPlantel();
  const { refrescando, onRefresh } = useRefrescoManual(refetch);

  const gestiona = !!data?.nivel.gestiona;
  const t = data?.temporada;
  const subtitulo = t ? `${t.nombre} · ${diaCorto(t.desde)} al ${diaCorto(t.hasta)}` : undefined;

  const pedirQuitar = useCallback((p: PerfilReproductivo) => {
    haptic.medium();
    Alert.alert('Quitar del plantel', `${p.horse.name} deja el plantel. Sus servicios quedan en su historia.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Quitar', style: 'destructive',
        onPress: () => quitar.mutate(p.id, { onSuccess: () => { haptic.success(); toast.success('Quitado del plantel'); } }),
      },
    ]);
  }, [quitar, toast]);

  const fila = (p: PerfilReproductivo) => {
    const est = estadoPerfil(p);
    const contenido = (
      <Row
        key={p.id}
        title={p.horse.name}
        titleStyle={{ fontWeight: '600' }}
        subtitle={datoClave(p)}
        left={<FotoCaballo uri={p.horse.image_url} />}
        right={est ? <Estado texto={est.texto} tono={est.tono} /> : undefined}
        chevron
        minHeight={68}
        onPress={() => nav.push(router, Routes.reproduccionCaballo(p.horse.id))}
      />
    );
    return gestiona ? (
      <SwipeableRow key={p.id} acciones={[{ label: 'Quitar', Icon: Trash2, color: c.sys.red, onPress: () => pedirQuitar(p) }]}>
        {contenido}
      </SwipeableRow>
    ) : contenido;
  };

  const vacio = data && data.padrillos.length + data.yeguas.length + data.receptoras.length === 0;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={onRefresh} tintColor={c.textMuted} />}
    >
      <ScreenHeader
        title="Reproducción"
        subtitle={subtitulo}
        backTo={Routes.mas}
        right={gestiona ? <HeaderButton label="Agregar" icon={Plus} onPress={() => nav.push(router, Routes.reproduccionAgregar)} /> : undefined}
      />

      {orgs.length > 1 ? (
        <Segmented
          style={{ marginHorizontal: ui.inset, marginTop: 8 }}
          options={orgs.map((o) => ({ value: o.id, label: o.name }))}
          value={orgId ?? orgs[0].id}
          onChange={setOrgId}
        />
      ) : null}

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 20, gap: 20 }}>
          <Skeleton height={68} borderRadius={ui.groupRadius} />
          <Skeleton height={204} borderRadius={ui.groupRadius} />
        </View>
      ) : isError && !data ? (
        <ErrorState onRetry={refetch} />
      ) : !data || vacio ? (
        <EmptyState
          icon={Sprout}
          title="El plantel está vacío"
          message={gestiona ? 'Sumá tus padrillos, yeguas madre y receptoras.' : 'Todavía no hay caballos en servicio.'}
          actionLabel={gestiona ? 'Agregar al plantel' : undefined}
          actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
          onAction={() => nav.push(router, Routes.reproduccionAgregar)}
        />
      ) : (
        <>
          {data.padrillos.length > 0 ? (
            <Section header="Padrillos" separatorIndent={72}>{data.padrillos.map(fila)}</Section>
          ) : null}
          {data.yeguas.length > 0 ? (
            <Section header="Yeguas" separatorIndent={72}>{data.yeguas.map(fila)}</Section>
          ) : null}
          {data.receptoras.length > 0 ? (
            <Section header="Receptoras" separatorIndent={72}>{data.receptoras.map(fila)}</Section>
          ) : null}
          {gestiona ? (
            <Section footer="Deslizá un caballo para quitarlo del plantel.">
              <Row
                title="Agregar al plantel"
                tinted
                left={<Plus size={20} color={c.brand} strokeWidth={2.4} />}
                onPress={() => nav.push(router, Routes.reproduccionAgregar)}
              />
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}
