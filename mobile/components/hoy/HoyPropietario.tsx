import { View, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { DollarSign, Plus } from 'lucide-react-native';

import { Card, Section, SectionTitle, HorseGlyph, ios } from '../ui';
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
  filasAtencion, FilaAlDia, CarruselCaballos, Contador, Anillo, IconoCirculo, montoCorto,
  AgendaVacia, FilaEvento,
} from './piezas';
import { TurnosHoy } from './TurnosHoy';
import { BloqueReproduccion } from './BloqueReproduccion';
import { mesCortoActual } from './formato';
import type { Hoy } from '../../../packages/shared/src';

/** Filas de actividad reciente en Hoy (el resto, en "Ver todo"). */
const MAX_ACTIVIDAD = 5;

/**
 * Hoy del propietario (render `nativo-hoy-propietario`): Requiere atención,
 * Tus caballos, contadores (Caballos del plan y Gasto del mes), Agenda de hoy
 * y Actividad. Atención y agenda salen de `GET /dashboard/hoy`; los caballos,
 * el gasto y la actividad de los hooks que ya usa la app.
 */
export function HoyPropietario({ data }: { data: Hoy }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user, can } = useAuth();
  const { data: horses } = useHorses();
  const { data: dash } = useDashboard();
  const { data: plan } = usePlanStatus();

  const atencion = data.atencion;
  const filas = filasAtencion({ atencion, router, c });
  const actividad = (dash?.recent_events ?? []).slice(0, MAX_ACTIVIDAD);
  const verFinanzas = puedeVer(user?.role, 'facturacion') && dash?.monthly_spend != null;

  // Con los cobros apagados (v1) el contador es solo la cantidad: sin tope ni plan.
  const conPlanes = cobrosActivos(plan);
  const limite = conPlanes ? plan?.horse_limit ?? null : null;
  const cantidad = plan?.horse_count ?? horses?.length ?? 0;
  const lleno = limite != null && cantidad >= limite;

  return (
    <View>
      {/* ─── Requiere atención (o, sin caballos, el primer paso) ─── */}
      {horses && horses.length === 0 && filas.length === 0 ? (
        <Card style={{ marginHorizontal: 16 }}>
          <EmptyState
            compact
            icon={HorseIcon}
            title="Sumá tu primer caballo"
            message="Con su libreta y su historial, acá ves lo que necesita cada día."
            actionLabel={can('horses', 'create') ? 'Agregar caballo' : undefined}
            actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
            onAction={() => nav.push(router, '/agregar-caballo')}
          />
        </Card>
      ) : (
        <Section header={filas.length > 0 ? 'Requiere atención' : undefined} separatorIndent={72} style={{ marginTop: 0 }}>
          {filas.length > 0 ? filas : <FilaAlDia />}
        </Section>
      )}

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
      ) : null}

      {/* ─── Reproducción: su yegua en servicio (solo si hay algo cerca) ─── */}
      <BloqueReproduccion />

      {/* ─── Contadores ─── */}
      <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 16 }}>
        <Contador
          rotulo="Caballos"
          icono={limite != null
            ? <Anillo valor={limite > 0 ? cantidad / limite : 0} color={lleno ? c.sys.orange : c.brand} />
            : <IconoCirculo bg={c.surfaceAlt}><HorseGlyph size={20} color={c.text} /></IconoCirculo>}
          numero={String(cantidad)}
          sufijo={limite != null ? `de ${limite}` : undefined}
          bajada={conPlanes && plan ? (
            <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={2}>
              {lleno ? `Plan ${plan.label} completo` : `Plan ${plan.label}`}
              {lleno && puedeVer(user?.role, 'miPlan', plan) ? (
                <Text style={{ color: c.brand, fontWeight: '600' }}> · Mejorar</Text>
              ) : null}
            </Text>
          ) : undefined}
          onPress={puedeVer(user?.role, 'miPlan', plan) ? () => nav.push(router, Routes.miPlan) : () => nav.push(router, Routes.tabsCaballos)}
        />
        {verFinanzas ? (
          <Contador
            rotulo={`Gasto · ${mesCortoActual()}`}
            icono={<IconoCirculo bg={c.infoSoft}><DollarSign size={20} color={c.info} strokeWidth={2.4} /></IconoCirculo>}
            numero={montoCorto(dash?.monthly_spend)}
            bajada={dash?.monthly_spend ? 'En lo que va del mes' : 'Sin gastos este mes'}
            onPress={() => nav.push(router, Routes.tabsFacturacion)}
          />
        ) : null}
      </View>

      {/* ─── Agenda de hoy ─── */}
      {data.agenda_hoy.length === 0 ? (
        <View style={{ paddingHorizontal: 16, paddingTop: 12 }}><AgendaVacia /></View>
      ) : (
        <TurnosHoy turnos={data.agenda_hoy} titulo="Agenda de hoy" />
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
              <FilaEvento key={e.id} e={e} onPress={() => router.push(`/eventos/${e.id}` as never)} />
            ))}
          </Section>
        </>
      ) : null}
    </View>
  );
}

