import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl, Alert, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Phone, Mail, Receipt, CircleCheck, RotateCcw, FileText, Clock } from 'lucide-react-native';
import {
  useCuentaCorriente, useCuentasCorrientes, usePayBill, useResolveBill, noDisponible, AVISO_NO_DISPONIBLE,
  textoDebe, textoEstadoCuenta, type CuentaCorriente, type CuentaResumida, type MovimientoCuenta,
} from '../hooks/use-billing';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { usePieConBarra } from '../lib/barra';
import { Routes, nav } from '../lib/routes';
import { haptic } from '../lib/haptics';
import { formatMoney } from '../lib/currency';
import { fechaHumana } from '../lib/fechas';
import { mensajeDelServidor } from '../lib/errores';
import { ScreenHeader } from '../components/ScreenHeader';
import { SoloParaRol } from '../components/SoloParaRol';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { Skeleton } from '../components/Skeleton';
import { Avatar } from '../components/Avatar';
import { ActionSheet, type Accion } from '../components/ActionSheet';
import { useToast } from '../components/Toast';
import { Section, Row, Card, IconTile, ios, ui } from '../components/ui';

/** Cuántos movimientos se muestran de entrada (y cuántos suma "Ver más"). */
const TANDA = 40;

function Cargando() {
  return (
    <View style={{ paddingHorizontal: ui.inset, paddingTop: 8, gap: 20 }}>
      <Skeleton width="100%" height={128} borderRadius={ui.groupRadius} />
      <Skeleton width="100%" height={220} borderRadius={ui.groupRadius} />
    </View>
  );
}

/** El servidor todavía no tiene la cuenta corriente: aviso amable, sin romper. */
function Proximamente({ onVerFacturas }: { onVerFacturas?: () => void }) {
  return (
    <EmptyState
      icon={Clock}
      title="Cuenta corriente"
      message={AVISO_NO_DISPONIBLE}
      actionLabel={onVerFacturas ? 'Ver facturas' : undefined}
      onAction={onVerFacturas}
    />
  );
}

/* ───────────────────── Lista de propietarios (establecimiento / admin) ───────────────────── */

function ListaCuentas() {
  const { c } = useTheme();
  const router = useRouter();
  const pie = usePieConBarra();
  const { data, isLoading, isError, error, refetch, isRefetching } = useCuentasCorrientes();
  const cuentas = data ?? [];

  const deudores = cuentas.filter((x) => !x.al_dia);
  // Lo que les deben en total, moneda por moneda (pesos y dólares no se suman).
  const total = useMemo(() => {
    const m = new Map<'ARS' | 'USD', number>();
    for (const cta of cuentas) for (const s of cta.saldos) if (s.debe > 0) m.set(s.currency, (m.get(s.currency) ?? 0) + s.debe);
    return [...m.entries()].map(([currency, debe]) => formatMoney(debe, currency)).join(' + ');
  }, [cuentas]);

  const abrir = (cta: CuentaResumida) => nav.push(router, Routes.cuentaCorriente(cta.owner.id));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
    >
      <ScreenHeader large title="Cuenta corriente" backTo={Routes.tabsFacturacion} />

      {isLoading ? <Cargando />
        : isError && noDisponible(error) ? <Proximamente onVerFacturas={() => nav.abrir(router, Routes.tabsFacturacion)} />
        : isError && cuentas.length === 0 ? <ErrorState onRetry={refetch} />
        : cuentas.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="Sin cuentas todavía"
            message="Cuando envíes una factura, la cuenta del propietario aparece acá."
          />
        ) : (
          <>
            <Card style={st.hero}>
              <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>
                {deudores.length ? 'Te deben' : 'Propietarios'}
              </Text>
              <Text style={[ios.largeTitle, st.monto, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {deudores.length ? total : 'Todos al día'}
              </Text>
              <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>
                {deudores.length
                  ? `${deudores.length} de ${cuentas.length} ${cuentas.length === 1 ? 'propietario' : 'propietarios'}`
                  : cuentas.length === 1 ? '1 propietario' : `${cuentas.length} propietarios`}
              </Text>
            </Card>

            <Section separatorIndent={68}>
              {cuentas.map((cta) => {
                const nombre = cta.owner.name ?? 'Propietario';
                const estado = textoEstadoCuenta(cta);
                return (
                  <Row
                    key={cta.owner.id}
                    title={nombre}
                    titleStyle={{ fontWeight: '600' }}
                    subtitle={cta.facturas === 1 ? '1 factura' : `${cta.facturas} facturas`}
                    left={<Avatar name={nombre} size={40} />}
                    value={estado}
                    valueStyle={cta.al_dia
                      ? [ios.subhead, { color: c.textMuted }]
                      : [ios.headline, { color: c.text, fontWeight: '700', fontVariant: ['tabular-nums'] }]}
                    chevron
                    onPress={() => abrir(cta)}
                    accessibilityLabel={`${nombre}, ${estado}`}
                  />
                );
              })}
            </Section>
          </>
        )}
    </ScrollView>
  );
}

/* ───────────────────── La cuenta de un propietario ───────────────────── */

/** Saldo grande: lo que debe, o "Al día". Debajo, facturado y pagado por moneda. */
function Saldo({ cuenta, propia }: { cuenta: CuentaCorriente; propia: boolean }) {
  const { c } = useTheme();
  const debe = textoDebe(cuenta.saldos);
  const observado = cuenta.saldos.filter((s) => s.observado > 0).map((s) => formatMoney(s.observado, s.currency)).join(' + ');
  return (
    <Card style={st.hero}>
      <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]} numberOfLines={1}>
        {propia ? (debe ? 'Debés' : 'Tu cuenta') : debe ? `${cuenta.owner.name ?? 'Propietario'} debe` : (cuenta.owner.name ?? 'Propietario')}
      </Text>
      <Text
        style={[ios.largeTitle, st.monto, { color: c.text }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        accessibilityLabel={debe ? `Debe ${debe}` : 'Al día'}
      >
        {debe || 'Al día'}
      </Text>
      {cuenta.saldos.map((s) => (
        <Text key={s.currency} style={[ios.subhead, { color: c.textMuted, marginTop: 2, fontVariant: ['tabular-nums'] }]}>
          Facturado {formatMoney(s.facturado, s.currency)} · Pagado {formatMoney(s.pagado, s.currency)}
        </Text>
      ))}
      {observado ? (
        <Text style={[ios.subhead, { color: c.danger, marginTop: 2, fontVariant: ['tabular-nums'] }]}>
          Observado {observado}: no cuenta hasta resolverlo
        </Text>
      ) : null}
    </Card>
  );
}

function FilaMovimiento({ m, conLugar, onPress }: {
  m: MovimientoCuenta;
  /** El propietario y el admin ven de qué establecimiento es. */
  conLugar: boolean;
  onPress: (m: MovimientoCuenta) => void;
}) {
  const { c } = useTheme();
  const esPago = m.tipo === 'pago';
  const fecha = fechaHumana(m.fecha);
  const detalle = [esPago ? m.concepto : m.horse_name, conLugar ? m.establishment_name : null, fecha].filter(Boolean).join(' · ');
  // Debajo del monto, solo lo que dice algo: pagada u observada.
  const rotulo = esPago ? '' : m.pagada ? 'Pagada' : m.observada ? 'Observada' : '';
  const monto = formatMoney(m.monto, m.currency);
  return (
    <Row
      title={esPago ? 'Pago' : m.concepto}
      subtitle={detalle}
      onPress={() => onPress(m)}
      accessibilityLabel={`${esPago ? 'Pago' : m.concepto}, ${monto}${rotulo ? `, ${rotulo.toLowerCase()}` : ''}, ${fecha}`}
      right={
        <View style={{ alignItems: 'flex-end', marginLeft: 8 }}>
          <Text style={[ios.headline, { color: esPago ? c.success : c.text, fontWeight: '700', fontVariant: ['tabular-nums'] }]}>
            {esPago ? `−${monto}` : monto}
          </Text>
          {rotulo ? (
            <Text style={[ios.footnote, { color: m.observada && !m.pagada ? c.danger : c.textMuted, fontWeight: '600' }]}>{rotulo}</Text>
          ) : null}
        </View>
      }
    />
  );
}

function Cuenta({ ownerId, gestiona }: { ownerId: string | null; gestiona: boolean }) {
  const { c } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const pie = usePieConBarra();
  const { data: cuenta, isLoading, isError, error, refetch, isRefetching } = useCuentaCorriente(ownerId);
  const pagar = usePayBill();
  const resolver = useResolveBill();
  const [elegido, setElegido] = useState<MovimientoCuenta | null>(null);
  const [visibles, setVisibles] = useState(TANDA);

  const propia = !gestiona;
  // El establecimiento ya sabe que es él: el lugar se muestra al propietario y al admin.
  const conLugar = user?.role !== 'establecimiento';

  const fallo = (err: unknown) => {
    haptic.error();
    if (noDisponible(err)) toast.info(AVISO_NO_DISPONIBLE);
    else toast.error(mensajeDelServidor(err, 'No se pudo guardar. Probá de nuevo.'));
  };

  const desmarcar = (m: MovimientoCuenta) => {
    pagar.mutate({ id: m.bill_id, paid: false }, { onSuccess: () => haptic.light(), onError: fallo });
  };
  const marcarPagada = (m: MovimientoCuenta) => {
    Alert.alert(
      'Marcar pagada',
      `${m.concepto}${m.horse_name ? ` de ${m.horse_name}` : ''}: ${formatMoney(m.monto, m.currency)}.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Marcar pagada',
          onPress: () => pagar.mutate({ id: m.bill_id }, {
            onSuccess: () => {
              haptic.success();
              toast.success('Pago registrado', { label: 'Deshacer', onPress: () => desmarcar(m) });
            },
            onError: fallo,
          }),
        },
      ],
    );
  };
  const darPorResuelta = (m: MovimientoCuenta) => {
    resolver.mutate(m.bill_id, {
      onSuccess: () => { haptic.success(); toast.success('Observación resuelta'); },
      onError: fallo,
    });
  };
  const verFactura = (m: MovimientoCuenta) => nav.push(router, Routes.factura(m.bill_id));

  const tocar = (m: MovimientoCuenta) => {
    if (gestiona) setElegido(m);
    else verFactura(m);
  };

  const acciones: Accion[] = elegido ? [
    ...(!elegido.pagada ? [{ label: 'Marcar pagada', Icon: CircleCheck, onPress: () => marcarPagada(elegido) }] : []),
    ...(elegido.observada && !elegido.pagada
      ? [{ label: 'Dar por resuelta la observación', Icon: CircleCheck, onPress: () => darPorResuelta(elegido) }] : []),
    { label: 'Ver factura', Icon: FileText, onPress: () => verFactura(elegido) },
    ...(elegido.pagada ? [{ label: 'Desmarcar el pago', Icon: RotateCcw, destructiva: true, onPress: () => desmarcar(elegido) }] : []),
  ] : [];

  const llamar = (phone: string) => {
    haptic.light();
    Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`).catch(() => toast.error('No se pudo abrir el teléfono.'));
  };
  const escribir = (email: string) => {
    haptic.light();
    Linking.openURL(`mailto:${email}`).catch(() => toast.error('No se pudo abrir el correo.'));
  };

  const movimientos = cuenta?.movimientos ?? [];
  const hayImpagas = movimientos.some((m) => m.tipo === 'factura' && !m.pagada);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={c.brand} colors={[c.brand]} />}
      >
        <ScreenHeader large={propia} title="Cuenta corriente" backTo={propia ? Routes.tabsFacturacion : Routes.cuentaCorriente()} />

        {isLoading ? <Cargando />
          : isError && noDisponible(error) ? (
            <Proximamente
              onVerFacturas={() => nav.abrir(router, ownerId && gestiona ? Routes.facturasDe(ownerId) : Routes.tabsFacturacion)}
            />
          )
          : !cuenta ? <ErrorState onRetry={refetch} detalle={isError ? mensajeDelServidor(error, '') || undefined : undefined} />
          : (
            <>
              <Saldo cuenta={cuenta} propia={propia} />

              {/* Contacto del propietario: solo lo ve quien le factura. */}
              {gestiona && (cuenta.owner.phone || cuenta.owner.email) ? (
                <Section separatorIndent={58}>
                  {[
                    ...(cuenta.owner.phone ? [
                      <Row
                        key="tel"
                        title="Llamar"
                        subtitle={cuenta.owner.phone}
                        left={<IconTile color={c.sys.gray}><Phone size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
                        chevron
                        onPress={() => llamar(cuenta.owner.phone as string)}
                        accessibilityLabel={`Llamar a ${cuenta.owner.name ?? 'el propietario'}`}
                      />,
                    ] : []),
                    ...(cuenta.owner.email ? [
                      <Row
                        key="mail"
                        title="Escribir"
                        subtitle={cuenta.owner.email}
                        left={<IconTile color={c.sys.gray}><Mail size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
                        chevron
                        onPress={() => escribir(cuenta.owner.email as string)}
                        accessibilityLabel={`Escribirle a ${cuenta.owner.name ?? 'el propietario'}`}
                      />,
                    ] : []),
                  ]}
                </Section>
              ) : null}

              {movimientos.length === 0 ? (
                <EmptyState
                  compact
                  icon={Receipt}
                  title="Sin movimientos"
                  message={propia ? 'Las facturas que te envíen aparecen acá.' : 'Todavía no le enviaste ninguna factura.'}
                />
              ) : (
                <Section
                  header="Movimientos"
                  footer={gestiona
                    ? (hayImpagas ? 'Tocá una factura para marcarla pagada.' : undefined)
                    : 'Tocá una factura para ver el detalle.'}
                >
                  {[
                    ...movimientos.slice(0, visibles).map((m) => (
                      <FilaMovimiento key={m.id} m={m} conLugar={conLugar} onPress={tocar} />
                    )),
                    ...(movimientos.length > visibles ? [
                      <Row key="mas" title="Ver más" tinted onPress={() => setVisibles((n) => n + TANDA)} />,
                    ] : []),
                  ]}
                </Section>
              )}
            </>
          )}
      </ScrollView>

      {/* Una sola hoja para toda la lista (no una por fila). */}
      <ActionSheet
        visible={!!elegido}
        onClose={() => setElegido(null)}
        title={elegido ? `${elegido.concepto} · ${formatMoney(elegido.monto, elegido.currency)}` : undefined}
        acciones={acciones}
      />
    </View>
  );
}

/**
 * Cuenta corriente (la calcula el servidor a partir de las facturas).
 * - Propietario: la suya, con todos los establecimientos que le facturan.
 * - Establecimiento y admin: la lista de propietarios con "Al día" / "Debe $X";
 *   con `?propietario=<id>`, la de ese propietario: saldo, contacto y
 *   movimientos, y desde una factura impaga, "Marcar pagada".
 */
function CuentaCorrientePantalla() {
  const { user } = useAuth();
  const raw = useLocalSearchParams<{ propietario?: string }>().propietario;
  const propietarioId = (Array.isArray(raw) ? raw[0] : raw) || null;
  const gestiona = user?.role === 'establecimiento' || user?.role === 'admin';

  // Sin usuario todavía (arranque en frío): no pedir la cuenta propia por las dudas.
  if (!user) return null;
  if (!gestiona) return <Cuenta ownerId={null} gestiona={false} />;
  if (!propietarioId) return <ListaCuentas />;
  return <Cuenta ownerId={propietarioId} gestiona />;
}

const st = StyleSheet.create({
  hero: { marginHorizontal: ui.inset, marginTop: 8 },
  monto: { marginTop: 4, fontVariant: ['tabular-nums'] },
});

/** Solo propietario, establecimiento y admin (lib/menu-rol, sección Facturación). */
export default function CuentaCorrienteScreen() {
  return <SoloParaRol seccion="facturacion"><CuentaCorrientePantalla /></SoloParaRol>;
}
