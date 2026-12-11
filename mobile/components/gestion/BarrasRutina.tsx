import { View, Text, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Pill, ios } from '../ui';
import { useTheme } from '../../lib/theme';

/**
 * Avance de la rutina en barras horizontales rotuladas: una por categoría, con
 * "hechas de total" escrito al lado ("Comida · 8 de 12"). Reemplaza a los
 * anillos concéntricos, que la gente de campo no leía: acá el dato está en
 * palabras y la barra solo lo acompaña.
 *
 * Un solo color (`color`, por defecto el del texto): sobre la tarjeta negra del
 * inicio se le pasa `c.onBrand`. La pista y los textos secundarios salen del
 * mismo color con opacidad, así sirve en claro, en oscuro e invertido.
 */
export type ValorBarra = { key: string; label: string; hechas: number; total: number };

export function BarrasRutina({
  valores, color, cargando = false, style,
}: {
  valores: ValorBarra[];
  /** Color de texto y relleno. Por defecto `c.text`. */
  color?: string;
  /** Todavía no hay datos: se dibuja la misma silueta con "—" (sin saltos al cargar). */
  cargando?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const fg = color ?? c.text;
  return (
    <View style={[st.lista, style]}>
      {valores.map((v) => {
        const pct = v.total > 0 ? Math.max(0, Math.min(1, v.hechas / v.total)) : 0;
        return (
          <View
            key={v.key}
            accessible
            accessibilityLabel={cargando ? v.label : `${v.label}: ${v.hechas} de ${v.total}`}
          >
            <View style={st.rotulo}>
              <Text style={[ios.subhead, st.nombre, { color: fg }]} numberOfLines={1}>{v.label}</Text>
              {cargando ? (
                <Text style={[ios.subhead, st.cifra, st.tenue, { color: fg }]}>—</Text>
              ) : (
                <Text style={[ios.subhead, st.cifra, { color: fg }]}>
                  {v.hechas}
                  <Text style={[st.de, st.tenue]}> de {v.total}</Text>
                </Text>
              )}
            </View>
            <View style={st.pista}>
              <View style={[StyleSheet.absoluteFill, st.pistaFondo, { backgroundColor: fg }]} />
              {pct > 0 && !cargando ? (
                <View style={[st.relleno, { backgroundColor: fg, width: `${pct * 100}%` }]} />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Cuántas tareas se nombran antes de contar el resto. */
const TAREAS_NOMBRADAS = 3;

/** "Falta: comida tarde, cepillado y 2 más" a partir de los nombres de lo que falta. */
export function textoFalta(nombres: string[], max: number = TAREAS_NOMBRADAS): string {
  if (nombres.length === 0) return '';
  const visibles = nombres.slice(0, max).map((n) => n.toLowerCase());
  const resto = nombres.length - visibles.length;
  return `Falta: ${visibles.join(', ')}${resto > 0 ? ` y ${resto} más` : ''}`;
}

/** Estado de la rutina de un caballo, en palabras: "Completo" o "Falta 3". */
export function EstadoRutina({ faltan, style }: { faltan: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return faltan <= 0
    ? <Pill label="Completo" color={c.success} bg={c.successSoft} style={style} />
    : <Pill label={`Falta ${faltan}`} color={c.text} bg={c.surfaceAlt} style={style} />;
}

const ALTO = 8;

const st = StyleSheet.create({
  lista: { gap: 12 },
  rotulo: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 6 },
  nombre: { fontWeight: '600', flex: 1 },
  cifra: { fontWeight: '700', fontVariant: ['tabular-nums'], marginLeft: 12 },
  de: { fontWeight: '400' },
  tenue: { opacity: 0.6 },
  pista: { height: ALTO, borderRadius: ALTO / 2, overflow: 'hidden' },
  pistaFondo: { opacity: 0.16 },
  relleno: { height: ALTO, borderRadius: ALTO / 2, minWidth: ALTO },
});
