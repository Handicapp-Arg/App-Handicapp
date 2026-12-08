import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, RefreshControl, ScrollView, Pressable, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, Receipt, Send, CircleCheck } from 'lucide-react-native';
import { useBills, useSendBill, STATUS_META, monthLabel, type Bill } from '../../hooks/use-billing';
import { useHorses } from '../../hooks/use-horses';
import { formatMoney } from '../../lib/currency';

/** Suma por moneda (el total llega como texto decimal). */
function sumarPorMoneda(lista: { total?: number | string | null; currency?: string | null }[]) {
  return {
    ars: lista.filter((b) => b.currency !== 'USD').reduce((acc, b) => acc + (Number(b.total) || 0), 0),
    usd: lista.filter((b) => b.currency === 'USD').reduce((acc, b) => acc + (Number(b.total) || 0), 0),
  };
}

function textoTotal(t: { ars: number; usd: number }): string {
  if (t.usd > 0 && t.ars === 0) return formatMoney(t.usd, 'USD');
  return `${formatMoney(t.ars, 'ARS')}${t.usd > 0 ? ` + ${formatMoney(t.usd, 'USD')}` : ''}`;
}
import { useAuth } from '../../lib/auth';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Routes } from '../../lib/routes';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { Avatar } from '../../components/Avatar';
import { SwipeableRow } from '../../components/SwipeableRow';
import { haptic } from '../../lib/haptics';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { usePieConBarra } from '../../lib/barra';
import { Section, Row, Card, IconTile, Segmented, ios, ui } from '../../components/ui';
import { SoloParaRol } from '../../components/SoloParaRol';

/** Color del estado (texto chico debajo del monto). Sale del theme. */
const tintaEstado = (status: Bill['status'], c: ThemeColors) =>
  status === 'enviada' ? c.warning
    : status === 'disputada' ? c.danger
      : status === 'aprobada' ? c.success
        : c.textMuted;

/** Rótulo del estado: "Observada" se lee mejor que "Disputada"; el propietario ve "Por aprobar". */
const rotuloEstado = (status: Bill['status'], esEst: boolean) =>
  status === 'disputada' ? 'Observada'
    : status === 'enviada' ? (esEst ? 'Enviada' : 'Por aprobar')
      : STATUS_META[status]?.label ?? '';

const PERIODO = (b: Bill) => b.year * 100 + b.month;

/** Foto mini del caballo (40, redonda). La factura no la trae: se cruza con /horses. */
function FotoCaballo({ nombre, foto }: { nombre?: string; foto?: string | null }) {
  return <Avatar name={nombre ?? 'Caballo'} avatarUrl={foto ?? null} size={40} />;
}

function FilaFactura({
  bill, foto, esEst, onPress, onEnviar,
}: {
  bill: Bill; foto?: string | null; esEst: boolean;
  onPress: (id: string) => void; onEnviar?: (b: Bill) => void;
}) {
  const { c } = useTheme();
  const aprobada = bill.status === 'aprobada';
  const sub = esEst && bill.items?.length
    ? bill.items.map((i) => i.description).slice(0, 2).join(' y ')
    : monthLabel(bill.month, bill.year);
  const fila = (
    <Row
      title={bill.horse?.name ?? 'Factura'}
      subtitle={sub}
      left={<FotoCaballo nombre={bill.horse?.name} foto={foto} />}
      onPress={() => onPress(bill.id)}
      chevron
      accessibilityLabel={`Factura de ${bill.horse?.name ?? 'caballo'}, ${monthLabel(bill.month, bill.year)}`}
      style={{ backgroundColor: c.surface }}
      right={
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={[ios.headline, { color: aprobada ? c.textMuted : c.text, fontWeight: aprobada ? '400' : '700', fontVariant: ['tabular-nums'] }]}>
            {formatMoney(bill.total, bill.currency)}
          </Text>
          {!aprobada ? (
            <Text style={[ios.footnote, { color: tintaEstado(bill.status, c), fontWeight: '600' }]}>
              {rotuloEstado(bill.status, esEst)}
            </Text>
          ) : null}
        </View>
      }
    />
  );
  if (!onEnviar || bill.status !== 'borrador') return fila;
  return (
    <SwipeableRow acciones={[{
      label: 'Enviar', Icon: Send, color: c.brand,
      onPress: () => onEnviar(bill),
      accessibilityLabel: 'Enviar la factura al propietario',
    }]}>
      {fila}
    </SwipeableRow>
  );
}

function FacturacionScreenPantalla() {
  const { user } = useAuth();
  const router = useRouter();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const { data: bills, isLoading, isError, refetch, isRefetching } = useBills();
  const caballos = useHorses();
  const sendBill = useSendBill();
  const [vista, setVista] = useState<'pendientes' | 'aprobadas'>('pendientes');

  const isEst = user?.role === 'establecimiento';

  const fotos = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const h of caballos.data ?? []) m[h.id] = h.image_url;
    return m;
  }, [caballos.data]);

  // Sin aprobar = todo lo que todavía espera una decisión (borrador, enviada,
  // observada). Aprobadas = historial. El propietario no ve borradores: todavía
  // no se los mandaron (el backend tampoco los devuelve).
  const { pendientes, aprobadas } = useMemo(() => ({
    pendientes: (bills ?? []).filter((b) => b.status !== 'aprobada' && (isEst || b.status !== 'borrador')),
    aprobadas: (bills ?? []).filter((b) => b.status === 'aprobada'),
  }), [bills, isEst]);
  // Lo que espera la decisión del propietario: solo lo enviado (lo observado ya lo contestó).
  const porAprobar = useMemo(() => pendientes.filter((b) => b.status === 'enviada'), [pendientes]);

  // Lo que falta que aprueben: lo enviado u observado (el borrador todavía no salió).
  const esperando = useMemo(() => pendientes.filter((b) => b.status !== 'borrador'), [pendientes]);
  // `total` es decimal y llega como texto ("1500.00"): sumarlo sin Number()
  // concatenaba y daba NaN. Pesos y dólares no se suman entre sí.
  const totalEsperando = sumarPorMoneda(esperando);

  const conteo = useMemo(() => ({
    enviada: pendientes.filter((b) => b.status === 'enviada').length,
    disputada: pendientes.filter((b) => b.status === 'disputada').length,
    borrador: pendientes.filter((b) => b.status === 'borrador').length,
  }), [pendientes]);

  /** Establecimiento: lo sin aprobar sumado por propietario (dueño del caballo). */
  const porPropietario = useMemo(() => {
    if (!isEst) return [];
    const duenio: Record<string, { id: string; name: string }> = {};
    for (const h of caballos.data ?? []) {
      if (h.owner) duenio[h.id] = { id: h.owner_id, name: h.owner.name };
    }
    const m = new Map<string, { name: string; caballos: Set<string>; total: number; currency: Bill['currency'] }>();
    for (const b of pendientes) {
      const d = b.horse ? duenio[b.horse.id] : undefined;
      if (!d) continue;
      const fila = m.get(d.id) ?? { name: d.name, caballos: new Set<string>(), total: 0, currency: b.currency };
      fila.caballos.add(b.horse!.id);
      fila.total += Number(b.total) || 0;
      m.set(d.id, fila);
    }
    return [...m.entries()].map(([id, v]) => ({ id, ...v }));
  }, [isEst, caballos.data, pendientes]);

  const abrirFactura = useCallback((billId: string) => {
    router.push(Routes.factura(billId) as never);
  }, [router]);

  const enviar = useCallback((b: Bill) => {
    Alert.alert('Enviar factura', `¿Enviás la factura de ${b.horse?.name ?? 'este caballo'} al propietario?`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Enviar', onPress: () => { haptic.success(); sendBill.mutate(b.id); } },
    ]);
  }, [sendBill.mutate]);

  const nueva = () => { haptic.light(); router.push(Routes.facturacionNueva as never); };

  const headerRight = isEst ? (
    <Pressable onPress={nueva} hitSlop={10} accessibilityRole="button" accessibilityLabel="Nueva factura">
      <Plus size={24} color={c.brand} strokeWidth={2.4} />
    </Pressable>
  ) : undefined;

  /** Agrupa una lista por mes (más nuevo primero). */
  const porMes = (lista: Bill[]) => {
    const grupos = new Map<number, Bill[]>();
    for (const b of [...lista].sort((a, z) => PERIODO(z) - PERIODO(a))) {
      const k = PERIODO(b);
      grupos.set(k, [...(grupos.get(k) ?? []), b]);
    }
    return [...grupos.values()];
  };

  const observada = pendientes.find((b) => b.status === 'disputada');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader large title="Facturación" right={headerRight} backTo="/(tabs)/perfil" />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 8, gap: 20 }}>
          <Skeleton width="100%" height={128} borderRadius={ui.groupRadius} />
          <Skeleton width="100%" height={200} borderRadius={ui.groupRadius} />
        </View>
      ) : isError && !bills?.length ? (
        <ErrorState onRetry={refetch} />
      ) : !bills?.length ? (
        <EmptyState
          icon={Receipt}
          title={isEst ? 'Sin facturas creadas' : 'Sin facturas recibidas'}
          message={isEst ? 'Creá facturas de pensión para enviar a los propietarios.' : 'Las facturas del establecimiento aparecen acá para que las apruebes.'}
          actionLabel={isEst ? 'Nueva factura' : undefined}
          onAction={isEst ? nueva : undefined}
        />
      ) : isEst ? (
        <>
          {/* Resumen: cuánto falta que te aprueben y en qué estado está. */}
          {porAprobar.length > 0 ? (
            <Card style={s.cardInset}>
              <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Falta que te aprueben</Text>
              <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]}>{textoTotal(totalEsperando)}</Text>
              <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
                {[
                  conteo.enviada ? `${conteo.enviada} ${conteo.enviada === 1 ? 'enviada' : 'enviadas'}` : '',
                  conteo.disputada ? `${conteo.disputada} ${conteo.disputada === 1 ? 'observada' : 'observadas'}` : '',
                  conteo.borrador ? `${conteo.borrador} ${conteo.borrador === 1 ? 'borrador' : 'borradores'}` : '',
                ].filter(Boolean).join(' · ')}
              </Text>
              <View style={s.barraApilada}>
                {conteo.enviada ? <View style={[s.tramo, { flex: conteo.enviada, backgroundColor: c.sys.orange }]} /> : null}
                {conteo.disputada ? <View style={[s.tramo, { flex: conteo.disputada, backgroundColor: c.sys.red }]} /> : null}
                {conteo.borrador ? <View style={[s.tramo, { flex: conteo.borrador, backgroundColor: c.borderStrong }]} /> : null}
              </View>
              <View style={s.leyenda}>
                {[
                  { label: 'Enviada', color: c.sys.orange },
                  { label: 'Observada', color: c.sys.red },
                  { label: 'Borrador', color: c.borderStrong },
                ].map((l) => (
                  <View key={l.label} style={s.leyendaItem}>
                    <View style={[s.punto, { backgroundColor: l.color }]} />
                    <Text style={[ios.footnote, { color: c.textMuted }]}>{l.label}</Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {porPropietario.length > 0 ? (
            <>
              <Text style={[ios.title2, s.titulo, { color: c.text }]} accessibilityRole="header">Por propietario</Text>
              <Section style={{ marginTop: 0 }} separatorIndent={68}>
                {porPropietario.map((p) => (
                  <Row
                    key={p.id}
                    title={p.name}
                    subtitle={p.caballos.size === 1 ? '1 caballo' : `${p.caballos.size} caballos`}
                    left={<Avatar name={p.name} size={40} />}
                    right={
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={[ios.headline, { color: c.text, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>{formatMoney(p.total, p.currency)}</Text>
                        <Text style={[ios.footnote, { color: c.textMuted }]}>sin aprobar</Text>
                      </View>
                    }
                  />
                ))}
              </Section>
            </>
          ) : null}

          <View style={s.facturasHead}>
            <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">Facturas</Text>
            <Segmented
              style={{ width: 196 }}
              options={[{ value: 'pendientes', label: 'Sin aprobar' }, { value: 'aprobadas', label: 'Aprobadas' }] as const}
              value={vista}
              onChange={setVista}
            />
          </View>

          {(vista === 'pendientes' ? pendientes : aprobadas).length === 0 ? (
            <EmptyState
              compact
              icon={vista === 'pendientes' ? Send : CircleCheck}
              title={vista === 'pendientes' ? 'Nada sin aprobar' : 'Sin facturas aprobadas'}
              message={vista === 'pendientes'
                ? 'Los propietarios aprobaron todo lo que enviaste.'
                : 'Cuando un propietario apruebe una factura, aparece acá.'}
            />
          ) : (
            porMes(vista === 'pendientes' ? pendientes : aprobadas).map((grupo, gi, todos) => (
              <Section
                key={PERIODO(grupo[0])}
                header={monthLabel(grupo[0].month, grupo[0].year)}
                separatorIndent={68}
                style={{ marginTop: gi === 0 ? 4 : 20 }}
                footer={gi === todos.length - 1 && vista === 'pendientes' && observada
                  ? `${observada.horse?.name ? `La de ${observada.horse.name} está observada` : 'Hay una factura observada'}: tocala para ver por qué.`
                  : undefined}
              >
                {grupo.map((b) => (
                  <FilaFactura
                    key={b.id} bill={b} esEst foto={b.horse ? fotos[b.horse.id] : null}
                    onPress={abrirFactura} onEnviar={enviar}
                  />
                ))}
              </Section>
            ))
          )}
        </>
      ) : (
        <>
          {porAprobar.length > 0 ? (
            <Card style={s.cardInset}>
              <View style={s.rotuloFila}>
                <IconTile color={c.sys.orange} size={22} radius={6}>
                  <Receipt size={14} color="#FFFFFF" strokeWidth={2.4} />
                </IconTile>
                <Text style={[ios.subhead, { color: c.warning, fontWeight: '600' }]}>Por aprobar</Text>
              </View>
              <Text style={[ios.bigNumber, { color: c.text, marginTop: 8 }]}>{textoTotal(sumarPorMoneda(porAprobar))}</Text>
              <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
                {porAprobar.length === 1 ? '1 factura por aprobar' : `${porAprobar.length} facturas por aprobar`}
              </Text>
            </Card>
          ) : null}

          {pendientes.length > 0 ? (
            <Section header="Sin aprobar" separatorIndent={68} footer="Tocá una factura para ver el detalle y aprobarla u observarla.">
              {pendientes.map((b) => (
                <FilaFactura key={b.id} bill={b} esEst={false} foto={b.horse ? fotos[b.horse.id] : null} onPress={abrirFactura} />
              ))}
            </Section>
          ) : null}

          {aprobadas.length > 0 ? (
            <Section header="Aprobadas" separatorIndent={68}>
              {aprobadas.map((b) => (
                <FilaFactura key={b.id} bill={b} esEst={false} foto={b.horse ? fotos[b.horse.id] : null} onPress={abrirFactura} />
              ))}
            </Section>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cardInset: { marginHorizontal: ui.inset, marginTop: 8 },
  rotuloFila: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barraApilada: { flexDirection: 'row', gap: 3, height: 8, marginTop: 16, borderRadius: 4, overflow: 'hidden' },
  tramo: { height: 8, borderRadius: 4 },
  leyenda: { flexDirection: 'row', gap: 16, marginTop: 10, flexWrap: 'wrap' },
  leyendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  punto: { width: 7, height: 7, borderRadius: 4 },
  titulo: { paddingHorizontal: 20, marginTop: 28, marginBottom: 10 },
  facturasHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingLeft: 20, paddingRight: ui.inset, marginTop: 28, marginBottom: 6, gap: 12,
  },
});

export default function FacturacionScreen() {
  return <SoloParaRol seccion="facturacion"><FacturacionScreenPantalla /></SoloParaRol>;
}
