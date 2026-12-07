import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Lock, Sprout, Plus } from 'lucide-react-native';

import { Section, SectionTitle, Row, Toggle, ui } from '../ui';
import { EmptyState } from '../EmptyState';
import { ErrorState } from '../ErrorState';
import { Skeleton } from '../Skeleton';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { formatMoney } from '../../lib/currency';
import { isVetVerified } from '../VerifiedBadge';
import { diaCorto } from '../hoy/formato';
import { useActualizarPerfil, useFichaReproduccion } from '../../hooks/use-reproduccion';
import { LineaTiempo } from './LineaTiempo';
import { Estado, FotoCaballo } from './piezas';
import {
  ESTADO_SERVICIO_TEXTO, ESTADO_YEGUA_TEXTO, TIPO_PERFIL_TEXTO, TIPO_SERVICIO_CORTO, TONO_ESTADO_SERVICIO,
  TONO_ESTADO_YEGUA, type FichaReproduccion,
} from '../../../packages/shared/src';

const ABIERTOS = ['servida', 'en_control', 'preñada'];

/** Esqueleto con la silueta de la ficha: resumen + tarjeta de la línea de tiempo. */
export function FichaReproductivaCargando() {
  return (
    <View style={{ paddingHorizontal: ui.inset, paddingTop: 20, gap: 20 }}>
      <Skeleton height={156} borderRadius={ui.groupRadius} />
      <Skeleton height={320} borderRadius={ui.groupRadius} />
    </View>
  );
}

/**
 * Ficha reproductiva de un caballo (docs/HARAS.md, "Pantallas"). Yegua o
 * receptora: estado, línea de tiempo del ciclo actual y ciclos anteriores
 * plegados. Padrillo: disponibilidad, precio informativo y sus servicios de
 * la temporada. Solo lectura para el nivel 'lectura' (el dueño de la yegua).
 *
 * No tiene scroll propio: la ponen la pantalla de la sección
 * (`app/reproduccion/[horseId]`) y la de la ficha del caballo.
 */
export function FichaReproductiva({ horseId }: { horseId: string }) {
  const { data: ficha, isLoading, error, refetch } = useFichaReproduccion(horseId);
  if (isLoading) return <FichaReproductivaCargando />;
  if (!ficha) {
    const status = (error as { response?: { status?: number } } | null)?.response?.status;
    return status === 403 || status === 404
      ? <EmptyState icon={Lock} title="Sin acceso" message="No ves la reproducción de este caballo." />
      : <ErrorState onRetry={refetch} />;
  }
  return <Contenido ficha={ficha} />;
}

function Contenido({ ficha }: { ficha: FichaReproduccion }) {
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useAuth();
  const actualizar = useActualizarPerfil();
  const [abierto, setAbierto] = useState<string | null>(null);

  const carga = ficha.nivel !== 'lectura';
  const gestiona = ficha.nivel === 'gestion';
  const certifica = carga && isVetVerified(user);
  const perfil = ficha.perfil;
  const esPadrillo = perfil?.kind === 'padrillo' || (!perfil && ficha.ciclos.length === 0 && ficha.servicios_padrillo.length > 0);

  const [actual, ...anteriores] = ficha.ciclos;
  const cicloAbierto = actual && ABIERTOS.includes(actual.status) && !actual.parto;
  const expandido = anteriores.find((x) => x.id === abierto);

  return (
    <View>
      {/* ─── Resumen ─── */}
      <Section>
        {perfil ? <Row title="En el plantel" value={TIPO_PERFIL_TEXTO[perfil.kind]} /> : null}
        {!esPadrillo && ficha.estado ? (
          <Row
            title="Estado"
            right={<Estado texto={ESTADO_YEGUA_TEXTO[ficha.estado]} tono={TONO_ESTADO_YEGUA[ficha.estado]} />}
          />
        ) : null}
        {esPadrillo && perfil ? (
          <Row
            title="Disponible para servicios"
            right={gestiona ? (
              <Toggle
                value={perfil.available_for_service}
                onValueChange={(v) => actualizar.mutate({ id: perfil.id, available_for_service: v }, { onSuccess: () => haptic.success() })}
              />
            ) : undefined}
            value={gestiona ? undefined : perfil.available_for_service ? 'Sí' : 'No'}
          />
        ) : null}
        {esPadrillo && perfil?.service_price != null ? (
          <Row title="Precio del servicio" value={formatMoney(perfil.service_price, perfil.service_currency ?? 'USD')} />
        ) : null}
        {ficha.horse.owner_name ? <Row title="Dueño" value={ficha.horse.owner_name} /> : null}
        <Row title="Temporada" value={ficha.temporada.nombre} />
      </Section>

      {esPadrillo ? (
        /* ─── Padrillo: sus servicios de la temporada ─── */
        <Section header="Servicios de la temporada" separatorIndent={72}>
          {ficha.servicios_padrillo.length > 0
            ? ficha.servicios_padrillo.map((s) => (
              <Row
                key={s.id}
                title={s.mare.name}
                titleStyle={{ fontWeight: '600' }}
                subtitle={`${diaCorto(s.service_date)} · ${TIPO_SERVICIO_CORTO[s.type]}`}
                left={<FotoCaballo uri={s.mare.image_url} />}
                right={<Estado texto={ESTADO_SERVICIO_TEXTO[s.status]} tono={TONO_ESTADO_SERVICIO[s.status]} />}
                chevron
                onPress={() => nav.push(router, Routes.reproduccionCaballo(s.mare.id))}
              />
            ))
            : <EmptyState compact icon={Sprout} title="Sin servicios" message="Los servicios de esta temporada aparecen acá." />}
        </Section>
      ) : (
        <>
          {/* ─── Yegua: ciclo actual ─── */}
          <SectionTitle title="Ciclo actual" style={{ marginTop: 28, marginBottom: 12 }} />
          {actual ? (
            <LineaTiempo ciclo={actual} puedeCargar={carga} puedeCertificar={certifica} />
          ) : (
            <View style={{ marginHorizontal: ui.inset, borderRadius: ui.groupRadius, backgroundColor: c.surface }}>
              <EmptyState
                compact
                icon={Sprout}
                title="Sin servicios"
                message="Cuando se registre un servicio, acá se sigue su ciclo."
                actionLabel={carga ? 'Registrar servicio' : undefined}
                actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
                onAction={() => nav.push(router, Routes.servicioNuevo(ficha.horse.id))}
              />
            </View>
          )}

          {carga && actual && !cicloAbierto ? (
            <Section>
              <Row
                title="Registrar servicio"
                tinted
                left={<Plus size={20} color={c.brand} strokeWidth={2.4} />}
                onPress={() => nav.push(router, Routes.servicioNuevo(ficha.horse.id))}
              />
            </Section>
          ) : null}

          {/* ─── Ciclos anteriores, plegados ─── */}
          {anteriores.length > 0 ? (
            <Section header="Ciclos anteriores">
              {anteriores.map((x) => (
                <Row
                  key={x.id}
                  title={`Servicio del ${diaCorto(x.service_date)}`}
                  subtitle={`${TIPO_SERVICIO_CORTO[x.type]} · ${x.stallion.name}`}
                  right={<Estado texto={ESTADO_SERVICIO_TEXTO[x.status]} tono={TONO_ESTADO_SERVICIO[x.status]} />}
                  onPress={() => setAbierto((v) => (v === x.id ? null : x.id))}
                  accessibilityLabel={`Servicio del ${diaCorto(x.service_date)}, ${abierto === x.id ? 'plegar' : 'desplegar'}`}
                />
              ))}
            </Section>
          ) : null}
          {expandido ? (
            <View style={{ marginTop: 12 }}>
              <LineaTiempo ciclo={expandido} puedeCargar={carga} puedeCertificar={certifica} />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}
