import { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRoutineSupervision } from '../hooks/use-routines';
import { useTheme, type ThemeColors } from '../lib/theme';
import { hora } from '../lib/fechas';
import { space, text, radius, weight } from '../styles/tokens';

/**
 * Avance de la rutina del día (decisión 2 del cierre): por categoría, por
 * caballo y por persona, a partir de las tildes. Solo datos y la forma
 * mínima con los tokens existentes: el rediseño lo viste después.
 */
export function AvanceRutina() {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const { data } = useRoutineSupervision();
  if (!data || data.caballos.length === 0) return null;

  return (
    <View style={s.card}>
      <View style={s.fila}>
        <Text style={s.titulo}>Rutina de hoy</Text>
        <Text style={s.dato}>{data.total.hechas} de {data.total.total} · {data.total.pct}%</Text>
      </View>

      <View style={s.categorias}>
        {data.categorias.map((cat) => (
          <View key={cat.key} style={{ flex: 1 }}>
            <View style={s.fila}>
              <Text style={s.label}>{cat.label}</Text>
              <Text style={s.dato}>{cat.pct}%</Text>
            </View>
            <Barra pct={cat.pct} s={s} />
          </View>
        ))}
      </View>

      <Text style={s.subtitulo}>Por caballo</Text>
      {data.caballos.map((h) => (
        <View key={h.horse_id} style={{ marginBottom: space[2] }}>
          <View style={s.fila}>
            <Text style={s.label} numberOfLines={1}>{h.horse_name}</Text>
            <Text style={s.dato}>
              {h.avance.hechas}/{h.avance.total}{h.ultima ? ` · ${hora(h.ultima)}` : ''}
            </Text>
          </View>
          <Barra pct={h.avance.pct} s={s} />
        </View>
      ))}

      <Text style={s.subtitulo}>Por persona</Text>
      {data.personas.length === 0 ? (
        <Text style={s.dato}>Nadie tildó tareas todavía.</Text>
      ) : (
        data.personas.map((p) => (
          <View key={p.user_id} style={[s.fila, { marginBottom: space[1] }]}>
            <Text style={s.label} numberOfLines={1}>{p.name ?? 'Sin nombre'}</Text>
            <Text style={s.dato}>
              {p.tildes} {p.tildes === 1 ? 'tarea' : 'tareas'} · {hora(p.ultima)}
            </Text>
          </View>
        ))
      )}
    </View>
  );
}

function Barra({ pct, s }: { pct: number; s: ReturnType<typeof makeStyles> }) {
  return (
    <View style={s.barra} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
      <View style={[s.barraLlena, { width: `${pct}%` }]} />
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  card: {
    marginHorizontal: space[4], marginBottom: space[4], padding: space[4],
    backgroundColor: c.surface, borderRadius: radius.lg,
  },
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  titulo: { fontSize: text.base, fontWeight: weight.bold, color: c.text },
  subtitulo: {
    fontSize: text.xs, fontWeight: weight.bold, color: c.textFaint,
    textTransform: 'uppercase', letterSpacing: 1, marginTop: space[4], marginBottom: space[2],
  },
  label: { flexShrink: 1, fontSize: text.sm, fontWeight: weight.medium, color: c.text },
  dato: { fontSize: text.xs, color: c.textMuted },
  categorias: { flexDirection: 'row', gap: space[3], marginTop: space[3] },
  barra: { height: 6, borderRadius: radius.full, backgroundColor: c.border, overflow: 'hidden', marginTop: space[1] },
  barraLlena: { height: '100%', borderRadius: radius.full, backgroundColor: c.text },
});
