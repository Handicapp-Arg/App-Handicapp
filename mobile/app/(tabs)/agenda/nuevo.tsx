import { useRouter } from 'expo-router';
import { useCreateAppointment } from '../../../hooks/use-agenda';
import { FormularioTurno, VALORES_TURNO_VACIO } from '../../../components/FormularioTurno';
import { useToast } from '../../../components/Toast';

/**
 * Alta de turno. Todo el formulario vive en `FormularioTurno`; acá solo se
 * conecta la mutación y a dónde ir cuando sale bien.
 */
export default function NuevoTurnoScreen() {
  const router = useRouter();
  const create = useCreateAppointment();
  const toast = useToast();

  return (
    <FormularioTurno
      titulo="Nuevo turno"
      textoBoton="Guardar el turno"
      inicial={VALORES_TURNO_VACIO}
      descarte={{ titulo: '¿Descartar el turno?', mensaje: 'Vas a perder lo que escribiste.' }}
      errorGuardar="No se pudo agendar el turno. Intentá de nuevo."
      pendiente={create.isPending}
      onSubmit={(dto) => create.mutateAsync(dto)}
      onGuardado={() => { toast.success('Turno agendado'); router.back(); }}
    />
  );
}
