import { View, Text, StyleSheet } from 'react-native';
import { BadgeCheck } from 'lucide-react-native';
import { AppImage } from '../AppImage';
import { HorseGlyph, ios } from '../ui';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { fechaHumana } from '../../lib/fechas';
import { diaCorto } from '../hoy/formato';
import {
  ESTADO_YEGUA_TEXTO, TONO_ESTADO_YEGUA,
  type PerfilReproductivo, type TonoEstado,
} from '../../../packages/shared/src';

/**
 * Piezas del módulo reproductivo (docs/HARAS.md) que comparten el plantel, la
 * ficha, las hojas de alta y el bloque de Hoy.
 */

/** Tono de estado → color del sistema para el punto (sin colores nuevos). */
export function colorTono(c: ThemeColors, t: TonoEstado): string {
  switch (t) {
    case 'verde': return c.sys.green;
    case 'azul': return c.sys.blue;
    case 'naranja': return c.sys.orange;
    case 'rojo': return c.sys.red;
    default: return c.sys.gray;
  }
}

/** Tono de estado → color de TEXTO legible (semánticos del tema). */
export function textoTono(c: ThemeColors, t: TonoEstado): string {
  switch (t) {
    case 'verde': return c.success;
    case 'azul': return c.info;
    case 'naranja': return c.warning;
    case 'rojo': return c.danger;
    default: return c.textMuted;
  }
}

/** Punto de color del estado. */
export function Punto({ tono, size = 8 }: { tono: TonoEstado; size?: number }) {
  const { c } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colorTono(c, tono) }} />;
}

/** Estado con su punto: "● Preñada". Va a la derecha de las filas. */
export function Estado({ texto, tono }: { texto: string; tono: TonoEstado }) {
  const { c } = useTheme();
  return (
    <View style={st.estado} accessibilityLabel={texto}>
      <Punto tono={tono} />
      <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>{texto}</Text>
    </View>
  );
}

/** Sello "Certificado" (lo cargó o lo firmó un veterinario con matrícula aprobada). */
export function SelloCertificado() {
  const { c } = useTheme();
  return (
    <View style={[st.sello, { backgroundColor: c.successSoft }]} accessibilityLabel="Certificado por veterinario">
      <BadgeCheck size={13} color={c.success} strokeWidth={2.4} />
      <Text style={[ios.caption, { color: c.success, fontWeight: '600' }]}>Certificado</Text>
    </View>
  );
}

/** Foto del caballo en cuadrado redondeado (o el caballito gris si no tiene). */
export function FotoCaballo({ uri, size = 44 }: { uri: string | null | undefined; size?: number }) {
  const { c } = useTheme();
  if (uri) return <AppImage source={{ uri }} style={{ width: size, height: size, borderRadius: Math.round(size * 0.28) }} contentFit="cover" />;
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <HorseGlyph size={size * 0.5} color={c.textFaint} />
    </View>
  );
}

/** "en 15 días", "hoy", "hace 3 días". */
export function enDias(n: number): string {
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n > 0 ? `en ${n} días` : `hace ${-n} días`;
}

/** Estado de una yegua del plantel (texto + tono), o null para un padrillo. */
export function estadoPerfil(p: Pick<PerfilReproductivo, 'kind' | 'estado' | 'available_for_service'>): { texto: string; tono: TonoEstado } | null {
  if (p.kind === 'padrillo') {
    return p.available_for_service ? { texto: 'Disponible', tono: 'verde' } : { texto: 'No disponible', tono: 'gris' };
  }
  const e = p.estado ?? 'sin_servicio';
  return { texto: ESTADO_YEGUA_TEXTO[e], tono: TONO_ESTADO_YEGUA[e] };
}

/**
 * El dato que importa de cada fila del plantel: servicios del padrillo en la
 * temporada; de la yegua, el parto probable, el próximo control o el día de
 * gestación, según dónde esté.
 */
export function datoClave(p: PerfilReproductivo): string {
  if (p.kind === 'padrillo') {
    const n = p.servicios_temporada;
    return n === 0 ? 'Sin servicios esta temporada' : `${n} ${n === 1 ? 'servicio' : 'servicios'} esta temporada`;
  }
  const ciclo = p.ciclo_actual;
  if (!ciclo) return 'Sin servicios';
  if (p.estado === 'proxima_a_parir') {
    return `Parto ${diaCorto(ciclo.fecha_probable_parto)} · ${enDias(ciclo.dias_para_parto)}`;
  }
  if (p.estado === 'con_cria') return `Servicio del ${diaCorto(ciclo.service_date)}`;
  if (p.estado === 'vacia') return `Último servicio ${diaCorto(ciclo.service_date)}`;
  const prox = ciclo.proximo_control;
  if (prox && (p.estado === 'servida' || prox.vencido)) {
    return prox.vencido ? `Control vencido · ${prox.titulo.split(' (')[0]}` : `Control ${fechaHumana(prox.desde).toLowerCase()}`;
  }
  if (p.estado === 'preñada') return `Día ${ciclo.dias_post_servicio} de gestación`;
  if (prox) return `Control ${fechaHumana(prox.desde).toLowerCase()}`;
  return `Servicio del ${diaCorto(ciclo.service_date)}`;
}

const st = StyleSheet.create({
  estado: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8, flexShrink: 0 },
  sello: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
});
