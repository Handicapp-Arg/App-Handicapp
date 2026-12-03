import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useAppointment, useUpdateAppointment, AVISO_DEFAULT, type ServiceAppointment,
} from '../../../../hooks/use-agenda';
import { FormularioTurno, type ValoresTurno } from '../../../../components/FormularioTurno';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { Skeleton } from '../../../../components/Skeleton';
import { ErrorState } from '../../../../components/ErrorState';
import { useToast } from '../../../../components/Toast';
import { Section } from '../../../../components/ui';
import { useTheme } from '../../../../lib/theme';
import { diaISO } from '../../../../lib/fechas';

/** Lo que trae el backend, en la forma que entiende el formulario. */
function valoresDesde(turno: ServiceAppointment): ValoresTurno {
  const cuando = new Date(turno.scheduled_at);
  return {
    horseId: turno.horse_id,
    type: turno.type,
    title: turno.title,
    professional: turno.professional ?? '',
    // `undefined` es "el backend no mandó el campo" (turno viejo): vale el
    // default. `null` sí es una elección del usuario: no avisar.
    aviso: turno.remind_hours_before === undefined ? AVISO_DEFAULT : turno.remind_hours_before,
    date: diaISO(cuando),
    timeDate: cuando,
    notes: turno.notes ?? '',
  };
}

/** Fila gris del esqueleto, con la silueta de una celda de la lista. */
function FilaEsqueleto({ conTile }: { conTile?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16 }}>
      {conTile ? <Skeleton width={30} height={30} borderRadius={8} /> : null}
      <Skeleton height={15} width="40%" />
    </View>
  );
}

/**
 * Edición de turno. Carga el dato, y recién cuando lo tiene monta
 * `FormularioTurno` con esos valores: el formulario arranca lleno de entrada y
 * no hay que sincronizar estado a mano.
 */
export default function EditarTurnoScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const { c } = useTheme();
  const { data: turno, isLoading, isError, refetch } = useAppointment(id);
  const update = useUpdateAppointment();
  const toast = useToast();

  // Se calcula UNA vez por turno: si se rehiciera con cada refetch de fondo,
  // el formulario compararía contra un "inicial" que cambia bajo los pies.
  const inicial = useMemo(() => (turno ? valoresDesde(turno) : null), [turno?.id]);

  if (isError && !turno) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic">
        <ScreenHeader title="Editar turno" />
        <ErrorState onRetry={() => refetch()} />
      </ScrollView>
    );
  }

  if ((isLoading && !turno) || !inicial || !id) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        <ScreenHeader title="Editar turno" />
        {/* Misma silueta que el formulario real: caballo y tipo, detalle, cuándo. */}
        <Section separatorIndent={58} style={{ marginTop: 12 }}>
          <FilaEsqueleto conTile />
          <FilaEsqueleto conTile />
        </Section>
        <Section>
          <FilaEsqueleto />
          <FilaEsqueleto />
        </Section>
        <Section>
          <FilaEsqueleto />
          <FilaEsqueleto />
        </Section>
      </ScrollView>
    );
  }

  return (
    <FormularioTurno
      titulo="Editar turno"
      textoBoton="Guardar los cambios"
      inicial={inicial}
      requiereCambios
      nombreCaballoInicial={turno?.horse?.name}
      descarte={{ titulo: '¿Descartar los cambios?', mensaje: 'Vas a perder lo que editaste.' }}
      errorGuardar="No se pudo guardar el turno. Intentá de nuevo."
      pendiente={update.isPending}
      // Se manda el turno completo, no un diff: el backend aplica lo que llega.
      onSubmit={(dto) => update.mutateAsync({ id, ...dto })}
      onGuardado={() => { toast.success('Turno actualizado'); router.back(); }}
    />
  );
}
