import type { ReactElement } from 'react';
import { Text } from 'react-native';
import type { useRouter } from 'expo-router';

import { Row, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { hora } from '../../lib/fechas';
import { TileTipo } from './tipos';
import { diaCorto } from './formato';
import type { HoyFeedItem } from '../../../packages/shared/src';

/** Del ítem del feed de supervisión a la categoría de evento (para el tile). */
const TIPO_DE: Record<HoyFeedItem['kind'], string> = {
  rutina: 'tarea',
  entrenamiento: 'entrenamiento',
  foto: 'nota',
  aviso: 'aviso',
};

const ROTULO_DE: Record<HoyFeedItem['kind'], string> = {
  rutina: 'Rutina',
  entrenamiento: 'Entrenamiento',
  foto: 'Foto',
  aviso: 'Aviso',
};

function esHoy(iso: string): boolean {
  const d = new Date(iso);
  const h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

function FilaFeed({ item, onPress }: { item: HoyFeedItem; onPress: () => void }) {
  const { c } = useTheme();
  const bajada = [ROTULO_DE[item.kind], item.horse_name, item.author_name].filter(Boolean).join(' · ');
  const cuando = esHoy(item.at) ? hora(item.at) : diaCorto(item.at);
  return (
    <Row
      title={item.title}
      titleStyle={item.is_alert ? { color: c.danger } : undefined}
      subtitle={bajada}
      subtitleStyle={ios.footnote}
      minHeight={60}
      left={<TileTipo tipo={TIPO_DE[item.kind] ?? 'nota'} />}
      right={<Text style={[ios.subhead, { color: c.textMuted, marginLeft: 8 }]}>{cuando}</Text>}
      onPress={onPress}
      accessibilityLabel={`${item.title}. ${bajada}. ${cuando}`}
    />
  );
}

/** Filas del feed de supervisión para un `Section` (cada una abre la ficha del caballo). */
export function FilasFeed({ feed, router }: { feed: HoyFeedItem[]; router: ReturnType<typeof useRouter> }): ReactElement[] {
  return feed.map((item, i) => (
    <FilaFeed
      key={`${item.horse_id}-${item.at}-${i}`}
      item={item}
      onPress={() => nav.push(router, Routes.caballo(item.horse_id))}
    />
  ));
}
