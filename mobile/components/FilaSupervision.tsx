import { memo } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import {
  ClipboardCheck, Camera, Activity, Megaphone, TriangleAlert, ChevronRight,
  type LucideIcon,
} from 'lucide-react-native';

import { AppImage } from './AppImage';
import { IconTile, ios } from './ui';
import { useTheme, type ThemeColors } from '../lib/theme';
import { cuandoCorto } from './gestion/fechas';
import type { HoyFeedItem } from '../../packages/shared/src';

/**
 * Una fila del feed de Supervisión: qué pasó, con qué caballo, quién lo hizo y
 * cuándo. Vive como componente propio porque se dibuja en dos lugares —el
 * bloque de Supervisión dentro de Hoy y la pantalla completa `supervision`— y
 * las dos tienen que verse idénticas: es la misma información.
 *
 * Sistema Nativo: tile de color de 30 (categoría), título 17, subtítulo 13 y
 * fecha/hora a la derecha. La fila NO tiene margen lateral propio: lo pone el
 * contenedor (lista agrupada), así sirve en los dos lugares.
 */

const KIND_META: Record<HoyFeedItem['kind'], { Icon: LucideIcon; label: string; color: (c: ThemeColors) => string }> = {
  rutina:        { Icon: ClipboardCheck, label: 'Rutina',        color: (c) => c.sys.orange },
  foto:          { Icon: Camera,         label: 'Foto',          color: (c) => c.sys.blue },
  entrenamiento: { Icon: Activity,       label: 'Entrenamiento', color: (c) => c.sys.green },
  aviso:         { Icon: Megaphone,      label: 'Aviso',         color: (c) => c.sys.gray },
};

export const FilaSupervision = memo(function FilaSupervision({ item, onPress }: {
  item: HoyFeedItem;
  onPress: () => void;
}) {
  const { c } = useTheme();
  const meta = KIND_META[item.kind] ?? KIND_META.aviso;
  const Icon = item.is_alert ? TriangleAlert : meta.Icon;
  const color = item.is_alert ? c.sys.red : meta.color(c);
  const cuando = cuandoCorto(item.at);
  const sub = [item.kind === 'rutina' ? meta.label : null, item.horse_name, item.author_name]
    .filter(Boolean).join(' · ');

  return (
    <Pressable
      style={({ pressed }) => [s.fila, pressed && { opacity: 0.6 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${meta.label}: ${item.title}, ${item.horse_name}`}
    >
      <IconTile color={color}><Icon size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>

      <View style={s.cuerpo}>
        <Text style={[ios.body, { color: item.is_alert ? c.danger : c.text }]} numberOfLines={1}>
          {item.title}
        </Text>
        {sub ? <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={1}>{sub}</Text> : null}
        {item.detail ? <Text style={[ios.footnote, { color: c.textMuted }]} numberOfLines={2}>{item.detail}</Text> : null}
      </View>

      {item.photo_url ? (
        <AppImage source={{ uri: item.photo_url }} style={[s.thumb, { backgroundColor: c.surfaceAlt }]} />
      ) : cuando.dia ? (
        <View style={s.cuando}>
          <Text style={[ios.footnote, { color: c.textMuted }]}>{cuando.dia}</Text>
          {cuando.hora ? <Text style={[ios.footnote, { color: c.textMuted }]}>{cuando.hora}</Text> : null}
        </View>
      ) : (
        <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} />
      )}
    </Pressable>
  );
});

/** Ancho del tile + su gap: para que el separador de la lista arranque alineado con el texto. */
export const FILA_SUPERVISION_SANGRIA = 30 + 12;

const s = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, minHeight: 52 },
  cuerpo: { flex: 1, minWidth: 0 },
  cuando: { alignItems: 'flex-end' },
  thumb: { width: 44, height: 44, borderRadius: 10, flexShrink: 0 },
});
