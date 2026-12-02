import { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useAppointment, useUpdateAppointment, AVISO_DEFAULT, type ServiceAppointment,
} from '../../../../hooks/use-agenda';
import { FormularioTurno, MEDIDA_TURNO, type ValoresTurno } from '../../../../components/FormularioTurno';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { Skeleton } from '../../../../components/Skeleton';
import { ErrorState } from '../../../../components/ErrorState';
import { useToast } from '../../../../components/Toast';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { space, radius, touch, text } from '../../../../styles/tokens';
import { diaISO } from '../../../../lib/fechas';

/** Alto de la tarjeta del carrusel de caballos en el esqueleto: foto + nombre + padding. */
const ALTO_CARRUSEL = MEDIDA_TURNO.fotoCaballo + text.sm + space[6];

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
  };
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
  const s = useMemo(() => makeStyles(c), [c]);
  const { data: turno, isLoading, isError, refetch } = useAppointment(id);
  const update = useUpdateAppointment();
  const toast = useToast();

  // Se calcula UNA vez por turno: si se rehiciera con cada refetch de fondo,
  // el formulario compararía contra un "inicial" que cambia bajo los pies.
  const inicial = useMemo(() => (turno ? valoresDesde(turno) : null), [turno?.id]);

  // Estados de carga y error: el `ScreenHeader` fijo ya pone el inset superior
  // (§Área segura), así que el root no lo vuelve a sumar.
  if (isError && !turno) {
    return (
      <View style={s.root}>
        <ScreenHeader showBack title="Editar turno" />
        <ErrorState onRetry={() => refetch()} />
      </View>
    );
  }

  if ((isLoading && !turno) || !inicial || !id) {
    return (
      <View style={s.root}>
        <ScreenHeader showBack title="Editar turno" />
        {/* Misma silueta que el formulario real: grilla, carrusel y dos filas. */}
        <View style={s.esqueleto}>
          <Skeleton height={text.md} width="35%" />
          <Skeleton height={MEDIDA_TURNO.celdaTipo} borderRadius={radius.button} />
          <Skeleton height={text.md} width="45%" />
          <Skeleton height={ALTO_CARRUSEL} borderRadius={radius.button} />
          <Skeleton height={touch.field} borderRadius={radius.field} />
          <Skeleton height={touch.field} borderRadius={radius.field} />
        </View>
      </View>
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
      // Se manda el turno completo, no un diff: son seis campos y el backend
      // aplica solo lo que llega. Calcular el diff acá agregaba una fuente de
      // errores sin ahorrar nada medible.
      onSubmit={(dto) => update.mutateAsync({ id, ...dto })}
      onGuardado={() => { toast.success('Turno actualizado'); router.back(); }}
    />
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  // `space[4] + 2` es el gutter horizontal de toda la app.
  esqueleto: { paddingHorizontal: space[4] + 2, paddingTop: space[3], gap: space[4] },
});
