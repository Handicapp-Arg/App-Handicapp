import { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, RefreshControl, ScrollView, Pressable, Alert } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus, Receipt, Send, CircleCheck, Wallet, Users } from 'lucide-react-native';
import { useBills, useSendBill, monthLabel, estadoFactura, conceptoDe, ETIQUETA_ESTADO, type Bill } from '../../hooks/use-billing';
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
import { Routes, nav } from '../../lib/routes';
import { useListaProgresiva, recortarGrupos } from '../../lib/lista-progresiva';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { Avatar } from '../../components/Avatar';
import { SwipeableRow } from '../../components/SwipeableRow';
import { haptic } from '../../lib/haptics';
import { useTheme } from '../../lib/theme';
import { usePieConBarra } from '../../lib/barra';
import { Section, Row, Card, Segmented, IconTile, ios, ui } from '../../components/ui';
import { SoloParaRol } from '../../components/SoloParaRol';

/**
 * Estados de una factura, vistos desde la pantalla (`estadoFactura`): Borrador,
 * Enviada, Pagada u Observada. La factura enviada impacta directo en la cuenta
 * del propietario, que solo puede observarla. Una pagada ya no está observada.
 */
const esBorrador = (b: Bill) => estadoFactura(b) === 'borrador';
const esObservada = (b: Bill) => estadoFactura(b) === 'observada';
const esEmitida = (b: Bill) => !esBorrador(b) && !esObservada(b);

/** Rótulo debajo del monto: todo menos "Enviada", que es lo normal. */
const rotuloEstado = (b: Bill) => {
  const e = estadoFactura(b);
  return e === 'enviada' ? '' : ETIQUETA_ESTADO[e];
};

const PERIODO = (b: Bill) => b.year * 100 + b.month;

/** El dueño de la factura: `owner_id` llega en el JSON aunque el tipo del hook no lo declare. */
const duenioDe = (b: Bill): string | undefined => b.owner_id;

/** Foto mini del caballo (40, redonda). La factura no la trae: se cruza con /horses. */
function FotoCaballo({ nombre, foto }: { nombre?: string; foto?: string | null }) {
  return <Avatar name={nombre ?? 'Caballo'} avatarUrl={foto ?? null} size={40} />;
}

function FilaFactura({
  bill, foto, conDetalle, onPress, onEnviar,
}: {
  bill: Bill; foto?: string | null;
  /** El establecimiento ve los conceptos en vez del mes (ya está agrupado por mes). */
  conDetalle?: boolean;
  onPress: (id: string) => void; onEnviar?: (b: Bill) => void;
}) {
  const { c } = useTheme();
  const rotulo = rotuloEstado(bill);
  const sub = conDetalle ? conceptoDe(bill) : monthLabel(bill.month, bill.year);
  const fila = (
    <Row
      title={bill.horse?.name ?? 'Factura'}
      subtitle={sub}
      left={<FotoCaballo nombre={bill.horse?.name} foto={foto} />}
      onPress={() => onPress(bill.id)}
      chevron
      accessibilityLabel={`Factura de ${bill.horse?.name ?? 'caballo'}, ${monthLabel(bill.month, bill.year)}${rotulo ? `, ${rotulo.toLowerCase()}` : ''}`}
      style={{ backgroundColor: c.surface }}
      right={
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={[ios.headline, { color: c.text, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
            {formatMoney(bill.total, bill.currency)}
          </Text>
          {rotulo ? (
            <Text style={[ios.footnote, { color: esObservada(bill) ? c.danger : c.textMuted, fontWeight: '600' }]}>
              {rotulo}
            </Text>
          ) : null}
        </View>
      }
    />
  );
  if (!onEnviar || !esBorrador(bill)) return fila;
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

/** Agrupa una lista por mes (más nuevo primero). */
function porMes(lista: Bill[]): Bill[][] {
  const grupos = new Map<number, Bill[]>();
  for (const b of [...lista].sort((a, z) => PERIODO(z) - PERIODO(a))) {
    const k = PERIODO(b);
    grupos.set(k, [...(grupos.get(k) ?? []), b]);
  }
  return [...grupos.values()];
}

type Vista = 'pendientes' | 'enviadas';

/**
 * Facturación. La factura enviada impacta directo (el propietario no aprueba):
 * - Establecimiento: lo facturado, las puertas a la cuenta corriente y al cobro
 *   a varios, y las facturas en "Pendientes" (borradores y observadas) y "Enviadas".
 * - Propietario (y admin): su cuenta corriente y el listado por mes; puede
 *   observar desde el detalle.
 *
 * Con `?propietario=<id>` son solo las facturas de ese propietario. El saldo y
 * los pagos viven en la cuenta corriente (`app/cuenta-corriente.tsx`).
 */
function FacturacionScreenPantalla() {
  const { user } = useAuth();
  const router = useRouter();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const rawProp = useLocalSearchParams<{ propietario?: string }>().propietario;
  const propietarioId = (Array.isArray(rawProp) ? rawProp[0] : rawProp) || null;
  const { data: todas, isLoading, isError, refetch, isRefetching } = useBills();
  const caballos = useHorses();
  const sendBill = useSendBill();
  const [vistaElegida, setVistaElegida] = useState<Vista | null>(null);

  const isEst = user?.role === 'establecimiento';

  const fotos = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const h of caballos.data ?? []) m[h.id] = h.image_url;
    return m;
  }, [caballos.data]);

  /** Dueño de cada caballo (para las facturas que no traen `owner_id` y para el nombre). */
  const duenios = useMemo(() => {
    const m: Record<string, { id: string; name: string }> = {};
    for (const h of caballos.data ?? []) {
      if (h.owner) m[h.id] = { id: h.owner_id, name: h.owner.name };
    }
    return m;
  }, [caballos.data]);
  const idDuenio = useCallback(
    (b: Bill) => duenioDe(b) ?? (b.horse ? duenios[b.horse.id]?.id : undefined),
    [duenios],
  );
  const nombrePropietario = useMemo(
    () => (propietarioId ? Object.values(duenios).find((d) => d.id === propietarioId)?.name : undefined),
    [duenios, propietarioId],
  );

  // Cuenta corriente de un propietario: las mismas facturas, solo las suyas.
  const bills = useMemo(
    () => (propietarioId ? (todas ?? []).filter((b) => idDuenio(b) === propietarioId) : todas),
    [todas, propietarioId, idDuenio],
  );

  // Pendientes = lo que todavía pide algo del establecimiento (borradores sin
  // enviar y observadas). Enviadas = lo que ya impactó en la cuenta. El
  // propietario no ve borradores (el backend tampoco los devuelve).
  const { pendientes, enviadas, observadas, borradores } = useMemo(() => {
    const lista = (bills ?? []).filter((b) => isEst || !esBorrador(b));
    return {
      pendientes: lista.filter((b) => !esEmitida(b)),
      enviadas: lista.filter(esEmitida),
      observadas: lista.filter(esObservada),
      borradores: lista.filter(esBorrador),
    };
  }, [bills, isEst]);
  const vista: Vista = vistaElegida ?? (pendientes.length > 0 ? 'pendientes' : 'enviadas');

  const abrirFactura = useCallback((billId: string) => {
    nav.push(router, Routes.factura(billId));
  }, [router]);

  const enviar = useCallback((b: Bill) => {
    Alert.alert(
      'Enviar factura',
      `¿Enviás la factura de ${b.horse?.name ?? 'este caballo'}? Queda directo en la cuenta del propietario.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Enviar', onPress: () => { haptic.success(); sendBill.mutate(b.id); } },
      ],
    );
  }, [sendBill.mutate]);

  const nueva = () => { haptic.light(); nav.push(router, Routes.facturacionNueva); };
  const cobroAVarios = () => { haptic.light(); nav.push(router, Routes.facturacionMasiva); };
  const verCuenta = () => nav.push(router, Routes.cuentaCorriente(propietarioId ?? undefined));

  // Las puertas de la sección: la cuenta corriente y, el establecimiento, el cobro a varios.
  const accesos = (
    <Section separatorIndent={58} style={{ marginTop: 8 }}>
      {[
        <Row
          key="cuenta"
          title="Cuenta corriente"
          subtitle={isEst || user?.role === 'admin' ? (propietarioId ? 'Saldo y pagos' : 'Lo que debe cada propietario') : 'Tu saldo y tus pagos'}
          left={<IconTile color={c.sys.gray}><Wallet size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
          chevron
          onPress={verCuenta}
        />,
        ...(isEst && !propietarioId ? [
          <Row
            key="varios"
            title="Cobro a varios"
            subtitle="Pensión o gastos comunes, a todos juntos"
            left={<IconTile color={c.sys.gray}><Users size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
            chevron
            onPress={cobroAVarios}
          />,
        ] : []),
      ]}
    </Section>
  );

  const headerRight = isEst ? (
    <Pressable onPress={nueva} hitSlop={10} accessibilityRole="button" accessibilityLabel="Nueva factura">
      <Plus size={24} color={c.brand} strokeWidth={2.4} />
    </Pressable>
  ) : undefined;

  // `total` es decimal y llega como texto ("1500.00"): se suma con Number().
  // Pesos y dólares no se suman entre sí.
  const totalEnviado = sumarPorMoneda(enviadas);
  const resumen = [
    enviadas.length ? `${enviadas.length} ${enviadas.length === 1 ? 'enviada' : 'enviadas'}` : '',
    observadas.length ? `${observadas.length} ${observadas.length === 1 ? 'observada' : 'observadas'}` : '',
    borradores.length ? `${borradores.length} ${borradores.length === 1 ? 'borrador' : 'borradores'}` : '',
  ].filter(Boolean).join(' · ');

  const observada = observadas[0];
  const deVista = vista === 'pendientes' ? pendientes : enviadas;
  // Propietario: todo en un solo listado por mes, con el último mes resumido arriba.
  const recibidas = useMemo(() => porMes([...enviadas, ...observadas]), [enviadas, observadas]);

  // Con meses de facturas son cientos de filas: se dibujan de a tandas a
  // medida que se scrollea, en vez de montarlas todas al entrar.
  const gruposDeVista = useMemo(() => porMes(deVista), [deVista]);
  const gruposLista = isEst ? gruposDeVista : recibidas;
  const totalFilas = useMemo(() => gruposLista.reduce((n, g) => n + g.length, 0), [gruposLista]);
  const progresiva = useListaProgresiva(totalFilas, `${vista}|${propietarioId ?? ''}`);
  const gruposVisibles = useMemo(
    () => recortarGrupos(gruposLista, progresiva.limite, (g) => g.length, (g, n) => g.slice(0, n)),
    [gruposLista, progresiva.limite],
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      onScroll={progresiva.completa ? undefined : progresiva.onScroll}
      scrollEventThrottle={100}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader
        large
        title={propietarioId ? 'Facturas' : 'Facturación'}
        right={headerRight}
        backTo={propietarioId ? undefined : '/(tabs)/perfil'}
      />

      {isLoading ? (
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 8, gap: 20 }}>
          <Skeleton width="100%" height={128} borderRadius={ui.groupRadius} />
          <Skeleton width="100%" height={200} borderRadius={ui.groupRadius} />
        </View>
      ) : isError && !bills?.length ? (
        <ErrorState onRetry={refetch} />
      ) : !bills?.length ? (
        <>
        {accesos}
        <EmptyState
          icon={Receipt}
          title={propietarioId
            ? `Sin facturas${nombrePropietario ? ` de ${nombrePropietario}` : ''}`
            : isEst ? 'Sin facturas creadas' : 'Sin facturas recibidas'}
          message={isEst
            ? 'Creá facturas de pensión para enviar a los propietarios.'
            : propietarioId ? 'Todavía no hay facturas de este propietario.' : 'Las facturas del establecimiento aparecen acá.'}
          actionLabel={isEst ? 'Nueva factura' : undefined}
          onAction={isEst ? nueva : undefined}
        />
        </>
      ) : isEst ? (
        <>
          {accesos}

          {/* Resumen: lo que ya está en la cuenta de los propietarios. */}
          <Card style={s.cardBajo}>
            <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]} numberOfLines={1}>
              {propietarioId ? (nombrePropietario ?? 'Propietario') : 'Facturado'}
            </Text>
            <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]}>{textoTotal(totalEnviado)}</Text>
            {resumen ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{resumen}</Text> : null}
          </Card>

          <View style={s.facturasHead}>
            <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">Facturas</Text>
            <Segmented
              style={{ width: 196 }}
              options={[{ value: 'pendientes', label: 'Pendientes' }, { value: 'enviadas', label: 'Enviadas' }] as const}
              value={vista}
              onChange={setVistaElegida}
            />
          </View>

          {deVista.length === 0 ? (
            <EmptyState
              compact
              icon={vista === 'pendientes' ? CircleCheck : Send}
              title={vista === 'pendientes' ? 'Nada pendiente' : 'Sin facturas enviadas'}
              message={vista === 'pendientes'
                ? 'No hay borradores sin enviar ni facturas observadas.'
                : 'Cuando envíes una factura, aparece acá y en la cuenta del propietario.'}
            />
          ) : (
            gruposVisibles.map((grupo, gi, todos) => (
              <Section
                key={PERIODO(grupo[0])}
                header={monthLabel(grupo[0].month, grupo[0].year)}
                separatorIndent={68}
                style={{ marginTop: gi === 0 ? 4 : 20 }}
                footer={progresiva.completa && gi === todos.length - 1 && vista === 'pendientes'
                  ? (observada
                    ? `${observada.horse?.name ? `La de ${observada.horse.name} está observada` : 'Hay una factura observada'}: tocala para ver por qué.`
                    : 'Deslizá un borrador para enviarlo.')
                  : undefined}
              >
                {grupo.map((b) => (
                  <FilaFactura
                    key={b.id} bill={b} conDetalle foto={b.horse ? fotos[b.horse.id] : null}
                    onPress={abrirFactura} onEnviar={enviar}
                  />
                ))}
              </Section>
            ))
          )}
        </>
      ) : recibidas.length === 0 ? (
        <>
          {accesos}
          <EmptyState icon={Receipt} title="Sin facturas recibidas" message="Las facturas del establecimiento aparecen acá." />
        </>
      ) : (
        <>
          {accesos}
          {/* El último mes, sumado. Lo que se debe está en la cuenta corriente. */}
          <Card style={s.cardBajo}>
            <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>
              {monthLabel(recibidas[0][0].month, recibidas[0][0].year)}
            </Text>
            <Text style={[ios.bigNumber, { color: c.text, marginTop: 4 }]}>{textoTotal(sumarPorMoneda(recibidas[0]))}</Text>
            <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
              {recibidas[0].length === 1 ? '1 factura' : `${recibidas[0].length} facturas`}
            </Text>
          </Card>

          {gruposVisibles.map((grupo, gi) => (
            <Section
              key={PERIODO(grupo[0])}
              header={monthLabel(grupo[0].month, grupo[0].year)}
              separatorIndent={68}
              footer={progresiva.completa && gi === gruposVisibles.length - 1 ? 'Tocá una factura para ver el detalle. Si algo no cierra, podés observarla.' : undefined}
            >
              {grupo.map((b) => (
                <FilaFactura key={b.id} bill={b} foto={b.horse ? fotos[b.horse.id] : null} onPress={abrirFactura} />
              ))}
            </Section>
          ))}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  cardBajo: { marginHorizontal: ui.inset, marginTop: 20 },
  facturasHead: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingLeft: 20, paddingRight: ui.inset, marginTop: 28, marginBottom: 6, gap: 12,
  },
});

export default function FacturacionScreen() {
  return <SoloParaRol seccion="facturacion"><FacturacionScreenPantalla /></SoloParaRol>;
}
