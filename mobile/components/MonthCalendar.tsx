import { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ChevronLeft, ChevronRight, ChevronDown } from 'lucide-react-native';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { ios, ui } from './ui/type';

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const MONTHS = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Lunes de la semana de `d` (a las 12 para no correrse por el huso). */
function lunesDe(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

interface Props {
  /** Cualquier fecha dentro del mes (o de la semana, en modo semana) a mostrar. */
  monthCursor: Date;
  onMonthChange: (d: Date) => void;
  /** Día elegido, YYYY-MM-DD. */
  selectedDay: string | null;
  onSelectDay: (day: string) => void;
  /** Días con turnos (puntito). */
  markedDays: Set<string>;
  /** Semana (tira de 7 días) o mes completo. Por defecto, mes. */
  mode?: 'week' | 'month';
  /** Tocar el nombre del mes alterna semana/mes. */
  onToggleMode?: () => void;
}

/**
 * Calendario en tarjeta (Calendario de iOS): mes + chevron para expandir,
 * flechas de anterior/siguiente en tinte, iniciales de la semana (la de hoy en
 * tinte), día elegido en círculo marrón ("dónde estás") y puntito gris
 * neutro en días con turnos (el mismo de la agenda de campo).
 * En modo semana muestra solo la fila de la semana del cursor.
 */
export function MonthCalendar({
  monthCursor, onMonthChange, selectedDay, onSelectDay, markedDays, mode = 'month', onToggleMode,
}: Props) {
  const today = ymd(new Date());
  const hoyDow = (new Date().getDay() + 6) % 7;
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);

  const cells = useMemo(() => {
    if (mode === 'week') {
      const lunes = lunesDe(monthCursor);
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(lunes);
        d.setDate(lunes.getDate() + i);
        return { d, fuera: d.getMonth() !== monthCursor.getMonth() };
      });
    }
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const first = new Date(year, month, 1, 12);
    const startWeekday = (first.getDay() + 6) % 7; // Lunes = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr: ({ d: Date; fuera: boolean } | null)[] = [];
    for (let i = 0; i < startWeekday; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push({ d: new Date(year, month, d, 12), fuera: false });
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [monthCursor, mode]);

  const mover = (dir: 1 | -1) => {
    haptic.selection();
    if (mode === 'week') {
      const d = new Date(monthCursor);
      d.setDate(d.getDate() + 7 * dir);
      onMonthChange(d);
    } else {
      onMonthChange(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + dir, 1, 12));
    }
  };

  const titulo = `${MONTHS[monthCursor.getMonth()]} ${monthCursor.getFullYear()}`;

  return (
    <View style={s.card}>
      <View style={s.header}>
        <Pressable
          onPress={() => { if (onToggleMode) { haptic.selection(); onToggleMode(); } }}
          disabled={!onToggleMode}
          hitSlop={8}
          style={s.mesBtn}
          accessibilityRole="button"
          accessibilityLabel={`${titulo}. ${mode === 'week' ? 'Ver el mes' : 'Ver la semana'}`}
        >
          <Text style={[ios.headline, { color: c.text }]}>{titulo}</Text>
          {onToggleMode ? (
            <ChevronDown
              size={16}
              color={c.brand}
              strokeWidth={2.6}
              style={{ transform: [{ rotate: mode === 'month' ? '180deg' : '0deg' }] }}
            />
          ) : null}
        </Pressable>
        <View style={s.flechas}>
          <Pressable onPress={() => mover(-1)} hitSlop={10} style={s.flecha} accessibilityRole="button" accessibilityLabel={mode === 'week' ? 'Semana anterior' : 'Mes anterior'}>
            <ChevronLeft size={22} color={c.brand} strokeWidth={2.4} />
          </Pressable>
          <Pressable onPress={() => mover(1)} hitSlop={10} style={s.flecha} accessibilityRole="button" accessibilityLabel={mode === 'week' ? 'Semana siguiente' : 'Mes siguiente'}>
            <ChevronRight size={22} color={c.brand} strokeWidth={2.4} />
          </Pressable>
        </View>
      </View>

      <View style={s.weekRow}>
        {WEEKDAYS.map((w, i) => (
          <Text key={i} style={[s.weekDay, { color: i === hoyDow ? c.selText : c.textMuted }]}>{w}</Text>
        ))}
      </View>

      {/* Clave por mes/semana visible: al cambiar, la grilla nueva entra con un
          fundido corto en vez de saltar de golpe. */}
      <Animated.View
        key={`${mode}-${cells.find(Boolean) ? ymd(cells.find(Boolean)!.d) : ''}`}
        entering={FadeIn.duration(160)}
        style={s.grid}
      >
        {cells.map((cell, i) => {
          if (!cell) return <View key={i} style={s.cell} />;
          const { d, fuera } = cell;
          const key = ymd(d);
          const isSelected = key === selectedDay;
          const isToday = key === today;
          const hasMark = markedDays.has(key);
          return (
            <Pressable
              key={key}
              style={s.cell}
              onPress={() => { haptic.selection(); onSelectDay(key); }}
              accessibilityRole="button"
              accessibilityLabel={`${d.getDate()} de ${MONTHS[d.getMonth()]}${hasMark ? ', con turnos' : ''}`}
              accessibilityState={{ selected: isSelected }}
            >
              <View style={[s.dayCircle, isSelected && { backgroundColor: c.sel }]}>
                <Text style={[
                  s.dayText,
                  { color: fuera ? c.textFaint : c.text },
                  isToday && !isSelected && { color: c.selText, fontWeight: '700' },
                  isSelected && { color: c.onSel, fontWeight: '700' },
                ]}>
                  {d.getDate()}
                </Text>
              </View>
              <View style={[s.dot, hasMark && { backgroundColor: c.textFaint }]} />
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  card: {
    marginHorizontal: ui.inset, backgroundColor: c.surface, borderRadius: ui.groupRadius,
    paddingHorizontal: 12, paddingTop: 14, paddingBottom: 10,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8, marginBottom: 10 },
  mesBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flechas: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flecha: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  weekRow: { flexDirection: 'row', marginBottom: 2 },
  weekDay: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 18, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 3 },
  dayCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  dayText: { fontSize: 20, lineHeight: 25, fontWeight: '400', fontVariant: ['tabular-nums'] },
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 2, backgroundColor: 'transparent' },
});
