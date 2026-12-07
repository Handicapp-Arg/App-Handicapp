import { useMemo } from 'react';
import {
  Stethoscope, Activity, DollarSign, ListChecks, Flag, StickyNote, TriangleAlert, CalendarDays,
  type LucideIcon,
} from 'lucide-react-native';
import { IconTile } from '../ui';
import { makeEventTypeColors } from '../../lib/colors';
import { useTheme } from '../../lib/theme';

/**
 * Ícono de cada categoría de evento (SPEC "Nativo": Salud estetoscopio —la
 * cruz "+" se leía como "agregar"—, Entrenamiento
 * pulso, Gasto $, Tarea lista, Carrera bandera, Nota hoja). El color sale de
 * `makeEventTypeColors(c)[tipo].solid`. Fuente única para Hoy, Eventos, el
 * detalle, la hoja "Nuevo evento", el historial del caballo, Reportes y la
 * configuración de avisos.
 */
export const ICONO_TIPO: Record<string, LucideIcon> = {
  salud: Stethoscope,
  entrenamiento: Activity,
  gasto: DollarSign,
  tarea: ListChecks,
  carrera: Flag,
  nota: StickyNote,
  aviso: TriangleAlert,
  turno: CalendarDays,
};

/** Tile de color de la categoría con el ícono en blanco (36 en listas, 30–32 en la hoja). */
export function TileTipo({ tipo, size = 36 }: { tipo: string; size?: number }) {
  const { c } = useTheme();
  const colores = useMemo(() => makeEventTypeColors(c), [c]);
  const Icono = ICONO_TIPO[tipo] ?? StickyNote;
  const color = colores[tipo]?.solid ?? c.sys.gray;
  return (
    <IconTile color={color} size={size} radius={Math.round(size * 0.28)}>
      <Icono size={Math.round(size * 0.52)} color="#FFFFFF" strokeWidth={2.4} />
    </IconTile>
  );
}

/** Rótulo de la categoría ("Entrenamiento"), con el tipo crudo de respaldo. */
export function useRotuloTipo() {
  const { c } = useTheme();
  const colores = useMemo(() => makeEventTypeColors(c), [c]);
  return (tipo: string) => colores[tipo]?.label ?? tipo;
}
