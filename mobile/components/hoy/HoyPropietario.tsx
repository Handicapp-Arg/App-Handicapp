import { View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { DollarSign, Plus } from 'lucide-react-native';

import { Card, Section, SectionTitle, ios } from '../ui';
import { EmptyState } from '../EmptyState';
import { HorseIcon } from '../icons/equine';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { useAuth } from '../../lib/auth';
import { puedeVer } from '../../lib/menu-rol';
import { useHorses } from '../../hooks/use-horses';
import { useDashboard } from '../../hooks/use-dashboard';
import { usePlanStatus, cobrosActivos } from '../../hooks/use-plan';
import {
  filasAtencion, CarruselCaballos, Contador, Anillo, IconoMono, montoCompleto,
  AgendaVacia, FilaEvento, TarjetaEstado, CarruselCaballosCargando,
} from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import { mesCortoActual } from './formato';
import type { Hoy } from '../../../packages/shared/src';

/** Filas de actividad reciente en Hoy (el resto, en "Ver todo"). */
const MAX_ACTIVIDAD = 5;

/**
 * Hoy del propietario (render `nativo-hoy-propietario`): la tarjeta de estado
 * (cuánto hay para atender, o "Todo al día"), Requiere atención, Tus caballos,
 * contadores (plan y Gasto del mes), Agenda de hoy y Actividad. Atención y
 * agenda salen de `GET /dashboard/hoy`; los caballos, el gasto y la actividad
 * de los hooks que ya usa la app.
 */
export function HoyPropietario({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user, can } = useAuth();
  const { data: horses, isLoading: cargandoCaballos } = useHorses();
  const { data: dash, isLoading: cargandoDash } = useDashboard();
  const { data: plan } = usePlanStatus();

  const atencion = data.atencion;
  const filas = filasAtencion({ atencion, router, c });
  // La fila "Vacunas sin cargar" también es algo para atender: si se lista, cuenta.
  const paraAtender = atencion.filas.length + atencion.mas + (atencion.sin_cargar_caballos > 0 ? 1 : 0);
  const actividad = (dash?.recent_events ?? []).slice(0, MAX_ACTIVIDAD);
  // Mientras carga el gasto se reserva su contador (con "—"): así la agenda no salta cuando llega.
  const verFinanzas = puedeVer(user?.role, 'facturacion') && (cargandoDash || dash?.monthly_spend != null);

  // Con los cobros apagados (v1) no hay tope ni plan: la cantidad ya va en la tarjeta de estado.
  const conPlanes = cobrosActivos(plan);
  const limite = conPlanes ? plan?.horse_limit ?? null : null;
  const cantidad = plan?.horse_count ?? horses?.length;
  const lleno = limite != null && cantidad != null && cantidad >= limite;
  const turnos = data.agenda_hoy;
  const sinCaballos = !!horses && horses.length === 0 && filas.length === 0;

  return (
    <View>
      {/* ─── Estado del día (o, sin caballos, el primer paso) ─── */}
      {sinCaballos ? (
        <Card style={{ marginHorizontal: 16 }}>
          {can('horses', 'create') ? (
            <EmptyState
              compact
              icon={HorseIcon}
              title="Sumá tu primer caballo"
              actionLabel="Agregar caballo"
              actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
              onAction={() => nav.push(router, '/agregar-caballo')}
            />
          ) : (
            // Sin permiso de alta: la salida es sumarse a la caballeriza que los tiene.
            <EmptyState
              compact
              icon={HorseIcon}
              title="Sin caballos"
              message="Cuando te compartan un caballo, lo vas a ver acá."
              actionLabel={puedeVer(user?.role, 'unirme') ? 'Unirme a una caballeriza' : undefined}
              onAction={() => nav.push(router, Routes.unirme)}
            />
          )}
        </Card>
      ) : (
        <View style={{ paddingHorizontal: 16 }}>
          <TarjetaEstado
            rotulo="Atención"
            numero={paraAtender > 0 ? String(paraAtender) : undefined}
            titulo={paraAtender > 0 ? 'para atender' : 'Todo al día'}
            datos={[
              { label: 'Caballos', valor: cantidad != null ? String(cantidad) : '—', onPress: () => nav.push(router, Routes.tabsCaballos) },
              { label: 'Turnos hoy', valor: String(turnos.length), onPress: () => nav.push(router, Routes.inicioAgenda) },
            ]}
            onPress={paraAtender > 0 ? () => nav.push(router, Routes.caballosAtencion) : undefined}
            accessibilityLabel={paraAtender > 0 ? `${paraAtender} para atender` : 'Todo al día'}
          />
        </View>
      )}

      {/* ─── Requiere atención (solo si hay algo) ─── */}
      {filas.length > 0 ? (
        <>
          <SectionTitle title="Requiere atención" style={{ marginTop: 30, marginBottom: 12 }} />
          <Section separatorIndent={72} style={{ marginTop: 0 }}>{filas}</Section>
        </>
      ) : null}

      {/* ─── Tus caballos ─── */}
      {horses && horses.length > 0 ? (
        <>
          <SectionTitle
            title="Tus caballos"
            action="Ver todos"
            onAction={() => nav.push(router, Routes.tabsCaballos)}
            style={{ marginTop: 30, marginBottom: 12 }}
          />
          <CarruselCaballos horses={horses} />
        </>
      ) : cargandoCaballos ? (
        // Misma silueta que el carrusel: las tarjetas no aparecen de golpe empujando lo de abajo.
        <>
          <SectionTitle title="Tus caballos" style={{ marginTop: 30, marginBottom: 12 }} />
          <CarruselCaballosCargando />
        </>
      ) : null}

      {/* ─── Reproducción: su yegua en servicio (solo si hay algo cerca) ─── */}
      <BloqueReproduccion />

      {/* ─── Contadores: uso del plan (si hay planes) y gasto del mes ─── */}
      {limite != null || verFinanzas ? (
        <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 16 }}>
          {limite != null ? (
            <Contador
              rotulo="Plan"
              icono={<Anillo valor={limite > 0 ? (cantidad ?? 0) / limite : 0} color={lleno ? c.warning : c.text} size={36} grosor={5} />}
              numero={String(cantidad ?? 0)}
              sufijo={`de ${limite}`}
              bajada={plan ? (
                <Text style={[ios.footnote, { color: c.textMuted, marginTop: 2 }]} numberOfLines={1}>
                  {plan.label}
                  {lleno && puedeVer(user?.role, 'miPlan', plan) ? (
                    <Text style={{ color: c.text, fontWeight: '600' }}> · Mejorar</Text>
                  ) : null}
                </Text>
              ) : undefined}
              onPress={puedeVer(user?.role, 'miPlan', plan) ? () => nav.push(router, Routes.miPlan) : () => nav.push(router, Routes.tabsCaballos)}
            />
          ) : null}
          {verFinanzas ? (
            <Contador
              rotulo={`Gasto · ${mesCortoActual()}`}
              icono={<IconoMono><DollarSign size={18} color={c.text} strokeWidth={2.2} /></IconoMono>}
              numero={cargandoDash ? '—' : montoCompleto(dash?.monthly_spend)}
              onPress={() => nav.push(router, Routes.tabsFacturacion)}
            />
          ) : null}
        </View>
      ) : null}

      {/* ─── Agenda de hoy ─── */}
      {turnos.length === 0 ? (
        <View style={{ paddingHorizontal: 16, paddingTop: limite != null || verFinanzas ? 12 : 16 }}><AgendaVacia /></View>
      ) : (
        <TurnosHoy turnos={turnos} titulo="Agenda de hoy" />
      )}

      {/* ─── Actividad ─── */}
      {actividad.length > 0 ? (
        <>
          <SectionTitle
            title="Actividad"
            action="Ver todo"
            onAction={() => nav.push(router, Routes.tabsEventos)}
            style={{ marginTop: 30, marginBottom: 12 }}
          />
          <Section separatorIndent={64} style={{ marginTop: 0 }}>
            {actividad.map((e) => (
              <FilaEvento key={e.id} e={e} onPress={() => nav.push(router, `/eventos/${e.id}`)} />
            ))}
          </Section>
        </>
      ) : null}
    </View>
  );
}
