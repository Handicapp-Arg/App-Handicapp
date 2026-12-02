import { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import {
  ClipboardList, Camera, Dumbbell, Megaphone, AlertTriangle, ChevronRight,
  type LucideIcon,
} from 'lucide-react-native';

import { Avatar } from './Avatar';
import { AppImage } from './AppImage';
import { PressableScale } from './PressableScale';
import { useTheme, type ThemeColors } from '../lib/theme';
import { fechaHoraHumana } from '../lib/fechas';
import { space, text, radius, weight } from '../styles/tokens';
import type { HoyFeedItem } from '../../packages/shared/src';

/**
 * Una fila del feed de Supervisión: qué pasó, con qué caballo, quién lo hizo y
 * cuándo. Vive como componente propio porque se dibuja en dos lugares —el
 * bloque de Supervisión dentro de Hoy y la pantalla completa `supervision`— y
 * las dos tienen que verse idénticas: es la misma información.
 */

const KIND_META: Record<HoyFeedItem['kind'], { Icon: LucideIcon; label: string }> = {
  rutina:        { Icon: ClipboardList, label: 'Rutina' },
  foto:          { Icon: Camera,        label: 'Foto' },
  entrenamiento: { Icon: Dumbbell,      label: 'Entrenamiento' },
  aviso:         { Icon: Megaphone,     label: 'Aviso' },
};

/** Hora humana: solo la hora si es de hoy ("14:30"), si no fecha corta ("vie 5 sep, 14:30"). */
function cuando(at: string): string {
  return fechaHoraHumana(at).replace(/^Hoy /, '');
}

export const FilaSupervision = memo(function FilaSupervision({ item, onPress }: {
  item: HoyFeedItem;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const meta = KIND_META[item.kind] ?? KIND_META.aviso;
  const Icon = item.is_alert ? AlertTriangle : meta.Icon;
  const tint = item.is_alert ? c.danger : c.brand;

  return (
    // Se hunde apenas: es una fila de lista, no una tarjeta.
    <PressableScale
      scaleTo={0.98}
      style={[s.fila, item.is_alert && s.filaAlerta]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${meta.label}: ${item.title}, ${item.horse_name}`}
    >
      <View style={[s.icono, item.is_alert ? s.iconoAlerta : s.iconoNormal]}>
        <Icon size={20} color={tint} strokeWidth={2} />
      </View>

      <View style={s.cuerpo}>
        <Text style={[s.titulo, item.is_alert && s.tituloAlerta]} numberOfLines={2}>
          {item.title}
        </Text>
        {item.detail ? <Text style={s.detalle} numberOfLines={2}>{item.detail}</Text> : null}
        <View style={s.meta}>
          <Text style={s.caballo} numberOfLines={1}>{item.horse_name}</Text>
          {item.author_name ? (
            <>
              <Text style={s.punto}>·</Text>
              <Avatar name={item.author_name} size="xs" />
              <Text style={s.autor} numberOfLines={1}>{item.author_name}</Text>
            </>
          ) : null}
          <Text style={s.punto}>·</Text>
          <Text style={s.hora}>{cuando(item.at)}</Text>
        </View>
      </View>

      {item.photo_url ? (
        <AppImage source={{ uri: item.photo_url }} style={s.thumb} />
      ) : (
        <ChevronRight size={18} color={c.textFaint} strokeWidth={2} />
      )}
    </PressableScale>
  );
});

/** Ancho del ícono + su gap: para que el divisor de la lista arranque alineado con el texto. */
export const FILA_SUPERVISION_SANGRIA = 40 + space[3];

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingVertical: space[3],
    minHeight: 52,
  },
  // Tinte semántico de alerta (excepción legítima a "sin cajas"): radio propio
  // y margen negativo para que el contenido quede alineado con las demás filas.
  filaAlerta: {
    backgroundColor: c.dangerSoft,
    borderRadius: radius.lg,
    paddingHorizontal: space[2],
    marginHorizontal: -space[2],
  },
  icono: {
    width: 40, height: 40, borderRadius: radius.md,
    justifyContent: 'center', alignItems: 'center', flexShrink: 0,
  },
  iconoNormal: { backgroundColor: c.brandSoft },
  iconoAlerta: { backgroundColor: c.dangerSoft },
  cuerpo: { flex: 1, gap: 2 },
  titulo: { fontSize: text.sm, fontWeight: weight.semibold, color: c.text },
  tituloAlerta: { color: c.danger },
  detalle: { fontSize: text.xs, color: c.textMuted, lineHeight: 16 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[1], marginTop: 2, flexWrap: 'wrap' },
  caballo: { fontSize: text.xs, fontWeight: weight.semibold, color: c.brand, maxWidth: 130 },
  autor: { fontSize: text.xs, color: c.textFaint, maxWidth: 110 },
  hora: { fontSize: text.xs, color: c.textFaint },
  punto: { fontSize: text.xs, color: c.textFaint },
  thumb: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: c.surfaceAlt, flexShrink: 0 },
});
