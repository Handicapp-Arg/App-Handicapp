import { CloudOff, RotateCw, TriangleAlert } from 'lucide-react-native';
import { useSinConexion } from '../lib/network';
import { useTheme } from '../lib/theme';
import { EmptyState } from './EmptyState';

/**
 * Qué mostrar cuando una consulta falla.
 *
 * Distingue los dos casos que hoy se ven iguales: si no hay señal lo dice, y si
 * el problema es del servidor lo dice de otra forma. Se dibuja con el mismo
 * `EmptyState` que los vacíos, para que la app hable un solo idioma.
 */
export function ErrorState({
  onRetry,
  titulo,
  detalle,
  compact,
}: {
  onRetry?: () => void;
  titulo?: string;
  detalle?: string;
  compact?: boolean;
}) {
  const { c } = useTheme();
  const sinConexion = useSinConexion();

  return (
    <EmptyState
      compact={compact}
      icon={sinConexion ? CloudOff : TriangleAlert}
      title={titulo ?? (sinConexion ? 'Sin conexión' : 'No pudimos cargar esto')}
      message={detalle ?? (sinConexion
        ? 'Revisá tu señal. Reintentamos solos cuando vuelva.'
        : 'Probá de nuevo en un rato.')}
      actionLabel={onRetry ? 'Reintentar' : undefined}
      actionKind="gray"
      actionIcon={<RotateCw size={16} color={c.text} strokeWidth={2.2} />}
      onAction={onRetry}
    />
  );
}
