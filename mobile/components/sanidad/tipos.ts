import { ShieldCheck, Syringe, Pill, FlaskConical, Stethoscope, type LucideIcon } from 'lucide-react-native';
import type { ThemeColors } from '../../lib/theme';
import type { CreateMedicalRecordDto } from '../../hooks/use-medical';

/** Tipos de registro sanitario, en el orden en que se ofrecen. */
export const MEDICAL_TYPES = ['vacuna', 'desparasitacion', 'analisis', 'tratamiento', 'sanidad'] as const;

/**
 * Tile (color del sistema + ícono) de cada tipo de registro médico. Fuente
 * única: historial de Sanidad, alta y corrección, certificar y carga desde foto.
 */
export function tipoMedico(type: string, c: ThemeColors): { color: string; Icon: LucideIcon } {
  switch (type) {
    case 'vacuna': return { color: c.sys.pink, Icon: Syringe };
    case 'desparasitacion': return { color: c.sys.orange, Icon: Pill };
    case 'analisis': return { color: c.sys.indigo, Icon: FlaskConical };
    case 'tratamiento': return { color: c.sys.red, Icon: Stethoscope };
    default: return { color: c.sys.green, Icon: ShieldCheck };
  }
}

/** El tipo de un parámetro de ruta (`?type=`), o vacuna si no es válido. */
export function tipoMedicoDeParam(t: unknown): CreateMedicalRecordDto['type'] {
  return typeof t === 'string' && (MEDICAL_TYPES as readonly string[]).includes(t)
    ? (t as CreateMedicalRecordDto['type'])
    : 'vacuna';
}
