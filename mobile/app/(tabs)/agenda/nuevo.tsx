import { useMemo } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCreateAppointment } from '../../../hooks/use-agenda';
import { FormularioTurno, VALORES_TURNO_VACIO } from '../../../components/FormularioTurno';
import { useToast } from '../../../components/Toast';

/**
 * Alta de turno. Todo el formulario vive en `FormularioTurno`; acá solo se
 * conecta la mutación y a dónde ir cuando sale bien. Con `horse_id` (desde la
 * ficha o un aviso) arranca con ese caballo elegido; con `fecha`, con ese día.
 */
export default function NuevoTurnoScreen() {
  const router = useRouter();
  const create = useCreateAppointment();
  const toast = useToast();
  const { horse_id, fecha } = useLocalSearchParams<{ horse_id?: string; fecha?: string }>();
  // `fecha` (YYYY-MM-DD): "Agendar" desde un día libre de la Agenda trae ese día.
  const dia = typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : '';
  const inicial = useMemo(
    () => ({ ...VALORES_TURNO_VACIO, horseId: horse_id ?? '', date: dia }),
    [horse_id, dia],
  );

  return (
    <FormularioTurno
      titulo="Nuevo turno"
      textoBoton="Guardar el turno"
      inicial={inicial}
      descarte={{ titulo: '¿Descartar el turno?', mensaje: 'Vas a perder lo que escribiste.' }}
      errorGuardar="No se pudo agendar el turno. Intentá de nuevo."
      pendiente={create.isPending}
      onSubmit={(dto) => create.mutateAsync(dto)}
      onGuardado={() => { toast.success('Turno agendado'); router.back(); }}
    />
  );
}
