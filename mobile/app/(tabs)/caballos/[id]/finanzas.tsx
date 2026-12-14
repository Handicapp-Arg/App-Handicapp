import { useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  Wheat, Syringe, Hammer, Activity, Wrench, Truck, Package, DollarSign, BarChart3, Receipt, Lock, type LucideIcon,
} from 'lucide-react-native';
import { format, subMonths } from 'date-fns';

import { useHorse, useFinancialSummary } from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { haptic } from '../../../../lib/haptics';
import { nav } from '../../../../lib/routes';
import { formatMoney } from '../../../../lib/currency';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { EmptyState } from '../../../../components/EmptyState';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';
import { CabeceraFicha } from '../../../../components/caballo/CabeceraFicha';
import { veFinanzasDelCaballo } from '../../../../components/caballo/permisos';
import { FichaCargando, FichaNoEncontrada } from '../../../../components/caballo/EstadosFicha';
import { diaCorto, mesEje, mesLargo } from '../../../../components/caballo/fechasFicha';
import { Card, IconTile, ProgressBar, Row, Section, SectionTitle, ios } from '../../../../components/ui';

/** Tile por categoría de gasto (colores del sistema iOS). */
function makeCategoryMeta(c: ThemeColors): Record<string, { Icon: LucideIcon; color: string; label: string }> {
  return {
    alimentacion:  { Icon: Wheat,    color: c.sys.blue,   label: 'Alimentación' },
    veterinario:   { Icon: Syringe,  color: c.sys.pink,   label: 'Veterinario' },
    herradero:     { Icon: Hammer,   color: c.sys.orange, label: 'Herradero' },
    entrenamiento: { Icon: Activity, color: c.sys.green,  label: 'Entrenamiento' },
    mantenimiento: { Icon: Wrench,   color: c.sys.gray,   label: 'Mantenimiento' },
    transporte:    { Icon: Truck,    color: c.sys.indigo, label: 'Transporte' },
    otros:         { Icon: Package,  color: c.sys.gray,   label: 'Otros' },
  };
}

const ALTO_GRAFICO = 136;

/** "$120 mil" para el eje del gráfico. */
function montoCorto(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1).replace('.', ',')} M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)} mil`;
  return `$${Math.round(n)}`;
}

export default function FinanzasScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const pie = usePieConBarra();
  const { user, can } = useAuth();
  const router = useRouter();
  const { c } = useTheme();
  const categoryMeta = useMemo(() => makeCategoryMeta(c), [c]);

  const { data: horse, isLoading, refetch: refetchHorse, isRefetching } = useHorse(id);
  // Solo propietario, establecimiento y admin ven y cargan gastos (CabeceraFicha saca al resto de acá).
  const isJineteOrPeon = !veFinanzasDelCaballo(user?.role, horse);
  const { data: financial, isError, isLoading: cargandoGastos, refetch } = useFinancialSummary(id, !!user && !isJineteOrPeon);

  // Cargar un gasto sin salir del caballo: la hoja abre ya en tipo "gasto".
  const puedeRegistrar = can('horses', 'update') && !isJineteOrPeon;
  const irARegistrarGasto = () => {
    haptic.light();
    nav.push(router, `/nuevo-evento?horse_id=${id}&tipo=gasto`);
  };

  /**
   * Los últimos 6 meses calendario (hasta el actual), con 0 en los meses sin
   * gastos: el backend solo manda los meses que tienen datos ('YYYY-MM').
   */
  const grafico = useMemo(() => {
    const porMes = new Map((financial?.monthly ?? []).map((m) => [m.month, Number(m.total)]));
    const hoy = new Date();
    const meses = Array.from({ length: 6 }, (_, i) => {
      const clave = format(subMonths(hoy, 5 - i), 'yyyy-MM');
      return { clave, total: porMes.get(clave) ?? 0 };
    });
    const pico = meses.reduce((a, b) => (b.total > a.total ? b : a), meses[0]);
    const max = Math.max(pico.total, 1);
    const primerMes = [...(financial?.monthly ?? [])].map((m) => m.month).sort()[0];
    return { meses, pico, max, primerMes };
  }, [financial]);

  if (isLoading) return <FichaCargando />;
  if (!horse) return <FichaNoEncontrada onRetry={refetchHorse} />;

  const sinDatos = isError && !financial ? 'error' : (!financial || financial.total === 0) ? 'vacio' : null;
  const rango = `${mesEje(grafico.meses[0].clave)} – ${mesEje(grafico.meses[5].clave)} ${grafico.meses[5].clave.slice(0, 4)}`;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingBottom: pie }}
      showsVerticalScrollIndicator={false}
      refreshControl={(
        <RefreshControl refreshing={isRefetching} onRefresh={() => { refetchHorse(); refetch(); }} tintColor={c.brand} />
      )}
    >
      <CabeceraFicha horse={horse} seccion="finanzas" />

      {isJineteOrPeon ? (
        <EmptyState icon={Lock} title="Solo para el dueño y el establecimiento" message="Los gastos del caballo los ven su propietario y la caballeriza o haras donde está." />
      ) : cargandoGastos ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 16, gap: 12 }}>
          <Skeleton height={110} borderRadius={26} />
          <Skeleton height={220} borderRadius={26} />
        </View>
      ) : sinDatos === 'error' ? (
        <ErrorState onRetry={refetch} />
      ) : sinDatos === 'vacio' || !financial ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 24 }}>
          <EmptyState
            icon={Receipt}
            title="Sin gastos"
            message="Cargá el primer gasto para ver el total y el detalle por mes."
            actionLabel={puedeRegistrar ? 'Agregar gasto' : undefined}
            onAction={puedeRegistrar ? irARegistrarGasto : undefined}
          />
        </View>
      ) : (
        <>
          {/* ─── Total y promedio ─── */}
          <View style={st.tarjetas}>
            <Card style={st.tarjeta}>
              <View style={st.tarjetaCab}>
                <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Total</Text>
                <View style={[st.tarjetaIcono, { backgroundColor: c.infoSoft }]}>
                  <DollarSign size={18} color={c.info} strokeWidth={2.4} />
                </View>
              </View>
              <Text style={[ios.title2, st.tarjetaValor, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(financial.total)}
              </Text>
              <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>
                {grafico.primerMes ? `Acumulado desde ${mesEje(grafico.primerMes)}` : 'Acumulado'}
              </Text>
            </Card>
            <Card style={st.tarjeta}>
              <View style={st.tarjetaCab}>
                <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '600' }]}>Por mes</Text>
                <View style={[st.tarjetaIcono, { backgroundColor: c.surfaceAlt }]}>
                  <BarChart3 size={18} color={c.text} strokeWidth={2.4} />
                </View>
              </View>
              <Text style={[ios.title2, st.tarjetaValor, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatMoney(financial.average_monthly)}
              </Text>
              <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>Promedio mensual</Text>
            </Card>
          </View>

          {/* ─── Gasto por mes ─── */}
          <Card style={st.grafico}>
            <Text style={[ios.footnote, { color: c.textMuted, fontWeight: '600' }]}>Gasto por mes</Text>
            <Text style={[ios.title3, { color: c.text, fontWeight: '700', marginTop: 2 }]} numberOfLines={1}>
              {formatMoney(grafico.pico.total)}
              <Text style={[ios.subhead, { color: c.textMuted, fontWeight: '400' }]}>
                {grafico.pico.total > 0 ? `  en ${mesLargo(grafico.pico.clave)}` : ''}
              </Text>
            </Text>
            <Text style={[ios.footnote, { color: c.textMuted }]}>{rango}</Text>

            <View style={st.graficoCuerpo}>
              <View style={{ flex: 1 }}>
                <View style={[st.barras, { height: ALTO_GRAFICO }]}>
                  {/* Líneas guía al tope y a la mitad */}
                  <View style={[st.guia, { top: 0, borderColor: c.border }]} />
                  <View style={[st.guia, { top: ALTO_GRAFICO / 2, borderColor: c.border }]} />
                  {grafico.meses.map((m) => {
                    const alto = m.total > 0 ? Math.max(6, (m.total / grafico.max) * ALTO_GRAFICO) : 3;
                    return (
                      <View key={m.clave} style={st.col}>
                        <View
                          style={[st.barra, {
                            height: alto,
                            backgroundColor: m.total > 0 ? c.sys.blue : c.surfaceAlt,
                          }]}
                        />
                      </View>
                    );
                  })}
                </View>
                <View style={st.etiquetas}>
                  {grafico.meses.map((m) => (
                    <Text
                      key={m.clave}
                      style={[ios.footnote, st.etiqueta, {
                        color: m.clave === grafico.pico.clave && m.total > 0 ? c.text : c.textMuted,
                        fontWeight: m.clave === grafico.pico.clave && m.total > 0 ? '700' : '400',
                      }]}
                    >
                      {mesEje(m.clave)}
                    </Text>
                  ))}
                </View>
              </View>
              <View style={[st.eje, { height: ALTO_GRAFICO }]}>
                <Text style={[ios.caption, { color: c.textMuted }]}>{montoCorto(grafico.max)}</Text>
                <Text style={[ios.caption, { color: c.textMuted }]}>{montoCorto(grafico.max / 2)}</Text>
                <Text style={[ios.caption, { color: c.textMuted }]}>$0</Text>
              </View>
            </View>
          </Card>

          {/* ─── Por categoría ─── */}
          {(financial.by_category ?? []).length > 0 ? (
            <>
              <SectionTitle title="Por categoría" />
              <Section style={{ marginTop: 0 }} separatorIndent={64}>
                {financial.by_category.map((cat) => {
                  const meta = categoryMeta[cat.category] ?? { Icon: Package, color: c.sys.gray, label: cat.category };
                  const pct = financial.total > 0 ? cat.total / financial.total : 0;
                  return (
                    <View key={cat.category} style={st.cat}>
                      <IconTile color={meta.color} size={36} radius={10}>
                        <meta.Icon size={19} color="#fff" strokeWidth={2.3} />
                      </IconTile>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <View style={st.catFila}>
                          <Text style={[ios.body, { color: c.text, flex: 1 }]} numberOfLines={1}>{meta.label}</Text>
                          <Text style={[ios.headline, { color: c.text, fontVariant: ['tabular-nums'] }]}>{formatMoney(cat.total)}</Text>
                        </View>
                        <View style={st.catFila}>
                          <ProgressBar value={pct} color={meta.color} height={6} style={{ flex: 1 }} />
                          <Text style={[ios.footnote, { color: c.textMuted, minWidth: 44, textAlign: 'right' }]}>
                            {Math.round(pct * 100)} %
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </Section>
            </>
          ) : null}

          {/* ─── Últimos gastos ─── */}
          {(financial.recent_expenses ?? []).length > 0 ? (
            <>
              <SectionTitle
                title="Últimos gastos"
                action={puedeRegistrar ? 'Agregar' : undefined}
                onAction={irARegistrarGasto}
              />
              <Section style={{ marginTop: 0 }} separatorIndent={58}>
                {financial.recent_expenses.map((exp) => {
                  const meta = categoryMeta[exp.expense_category ?? ''] ?? { Icon: DollarSign, color: c.sys.gray, label: exp.expense_category ?? 'Gasto' };
                  return (
                    <Row
                      key={exp.id}
                      title={exp.description}
                      subtitle={[meta.label, diaCorto(exp.date)].filter(Boolean).join(' · ')}
                      subtitleStyle={ios.footnote}
                      left={<IconTile color={meta.color}><meta.Icon size={17} color="#fff" strokeWidth={2.4} /></IconTile>}
                      value={formatMoney(exp.amount, exp.currency === 'USD' ? 'USD' : 'ARS')}
                      valueStyle={{ color: c.text, fontWeight: '600', fontVariant: ['tabular-nums'] }}
                    />
                  );
                })}
              </Section>
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  tarjetas: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, marginTop: 20 },
  tarjeta: { flex: 1 },
  tarjetaCab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tarjetaIcono: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  tarjetaValor: { marginTop: 14, marginBottom: 4, fontVariant: ['tabular-nums'] },
  grafico: { marginHorizontal: 16, marginTop: 12 },
  graficoCuerpo: { flexDirection: 'row', gap: 8, marginTop: 18 },
  barras: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  guia: { position: 'absolute', left: 0, right: 0, borderTopWidth: 1, borderStyle: 'dashed' },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  barra: { width: '100%', borderRadius: 6 },
  etiquetas: { flexDirection: 'row', gap: 10, marginTop: 8 },
  etiqueta: { flex: 1, textAlign: 'center' },
  eje: { justifyContent: 'space-between', marginTop: -6, marginBottom: 20 },
  cat: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  catFila: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 2 },
});
