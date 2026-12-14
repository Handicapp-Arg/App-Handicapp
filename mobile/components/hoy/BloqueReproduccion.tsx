import type { ReactElement } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { Section, SectionTitle, Row, ios } from '../ui';
import { useTheme } from '../../lib/theme';
import { Routes, nav } from '../../lib/routes';
import { fechaHumana } from '../../lib/fechas';
import { useAccesoReproduccion, useResumenReproduccion } from '../../hooks/use-reproduccion';
import { FotoCaballo, enDias } from '../reproduccion/piezas';
import { FilaAlDia } from './piezas';
import { diaCorto } from './formato';
import type { ResumenReproduccion } from '../../../packages/shared/src';

/** Hasta cuántas filas por tema (el resto, en el plantel). ADR 0001: estado, no lista. */
const MAX_CONTROLES = 3;
const MAX_PARTOS = 2;
const MAX_NACIMIENTOS = 2;

const CUANDO: Record<'vencido' | 'hoy' | 'proximo', string> = { vencido: 'vencido', hoy: 'toca hoy', proximo: '' };

/**
 * Bloque de reproducción de Hoy (docs/HARAS.md). Quien administra un haras ve
 * el bloque "Haras": controles (vencidos, de hoy y de la semana), servicios de
 * hoy, próximas a parir, últimos nacimientos y la temporada en números. El
 * veterinario y el dueño de una yegua en servicio ven uno reducido (sus
 * controles y partos cerca), y solo si hay algo. Sin acceso, nada.
 */
export function BloqueReproduccion() {
  const { acceso } = useAccesoReproduccion();
  const { data } = useResumenReproduccion(!!acceso?.ve);
  if (!acceso?.ve || !data) return null;
  return acceso.gestiona ? <Completo data={data} /> : <Reducido data={data} />;
}

function useFilas(data: ResumenReproduccion, opts: { nacimientos: boolean; servicios: boolean }): ReactElement[] {
  const router = useRouter();
  const { c } = useTheme();
  const filas: ReactElement[] = [];
  const ficha = (id: string) => nav.push(router, Routes.reproduccionCaballo(id));

  for (const x of data.controles.slice(0, MAX_CONTROLES)) {
    const yegua = x.ciclo.type === 'transferencia_embrionaria' && x.ciclo.recipient ? x.ciclo.recipient : x.ciclo.mare;
    const cuando = x.cuando === 'proximo' ? fechaHumana(x.control.desde).toLowerCase() : CUANDO[x.cuando];
    filas.push(
      <Row
        key={`c-${x.ciclo.id}-${x.control.clave}`}
        title={yegua.name}
        titleStyle={{ fontWeight: '600' }}
        subtitle={`${x.control.titulo.split(' (')[0]} · ${cuando}`}
        subtitleStyle={x.cuando === 'vencido' ? { color: c.danger } : x.cuando === 'hoy' ? { color: c.warning } : undefined}
        left={<FotoCaballo uri={yegua.image_url} nombre={yegua.name} />}
        chevron
        onPress={() => ficha(x.ciclo.mare.id)}
      />,
    );
  }
  const restoControles = data.controles.length - MAX_CONTROLES;
  if (restoControles > 0) {
    filas.push(
      <Row key="c-mas" title={`y ${restoControles} ${restoControles === 1 ? 'control' : 'controles'} más`} tinted chevron onPress={() => nav.push(router, Routes.reproduccion)} />,
    );
  }

  if (opts.servicios) {
    for (const s of data.servicios_hoy.slice(0, 2)) {
      filas.push(
        <Row
          key={`s-${s.id}`}
          title={s.mare.name}
          titleStyle={{ fontWeight: '600' }}
          subtitle={`Servida hoy · ${s.stallion.name}`}
          left={<FotoCaballo uri={s.mare.image_url} nombre={s.mare.name} />}
          chevron
          onPress={() => ficha(s.mare.id)}
        />,
      );
    }
  }

  for (const p of data.proximas_a_parir.slice(0, MAX_PARTOS)) {
    const yegua = p.type === 'transferencia_embrionaria' && p.recipient ? p.recipient : p.mare;
    filas.push(
      <Row
        key={`p-${p.id}`}
        title={yegua.name}
        titleStyle={{ fontWeight: '600' }}
        subtitle={[`Parto probable ${diaCorto(p.fecha_probable_parto)}`.trim(), enDias(p.dias_para_parto)].filter(Boolean).join(' · ')}
        subtitleStyle={p.dias_para_parto <= 30 ? { color: c.warning } : undefined}
        left={<FotoCaballo uri={yegua.image_url} nombre={yegua.name} />}
        chevron
        onPress={() => ficha(p.mare.id)}
      />,
    );
  }

  if (opts.nacimientos) {
    for (const n of data.ultimos_nacimientos.slice(0, MAX_NACIMIENTOS)) {
      const foal = n.parto?.foal;
      if (!foal || !n.parto) continue;
      filas.push(
        <Row
          key={`n-${n.id}`}
          title={foal.name}
          titleStyle={{ fontWeight: '600' }}
          subtitle={[
            fechaHumana(n.parto.foaling_date) ? `Nació ${fechaHumana(n.parto.foaling_date).toLowerCase()}` : 'Nació',
            `${n.parto.sex === 'hembra' ? 'hija' : 'hijo'} de ${n.mare.name}`,
          ].join(' · ')}
          subtitleStyle={{ color: c.success }}
          left={<FotoCaballo uri={null} nombre={foal.name} />}
          chevron
          onPress={() => nav.push(router, Routes.caballo(foal.id))}
        />,
      );
    }
  }
  return filas;
}

/** El Hoy del haras: lo que hay que atender y la temporada en números. */
function Completo({ data }: { data: ResumenReproduccion }) {
  const router = useRouter();
  const { c } = useTheme();
  const filas = useFilas(data, { nacimientos: true, servicios: true });
  const r = data.resumen;
  const numeros: { valor: string; rotulo: string }[] = [
    { valor: String(r.servicios), rotulo: r.servicios === 1 ? 'Servicio' : 'Servicios' },
    { valor: String(r.preñeces), rotulo: r.preñeces === 1 ? 'Preñez' : 'Preñeces' },
    { valor: r.tasa_preñez != null ? `${r.tasa_preñez} %` : '—', rotulo: 'Tasa' },
    { valor: String(r.nacimientos), rotulo: r.nacimientos === 1 ? 'Nacimiento' : 'Nacimientos' },
  ];

  return (
    <View>
      <SectionTitle
        title="Haras"
        action="Ver todo"
        onAction={() => nav.push(router, Routes.reproduccion)}
        style={{ marginTop: 30, marginBottom: 12 }}
      />
      <Section separatorIndent={72} style={{ marginTop: 0 }}>
        {filas.length > 0 ? filas : <FilaAlDia texto="Sin controles ni partos cerca." />}
      </Section>

      <Section header={data.temporada.nombre}>
        <View style={st.numeros} accessible accessibilityLabel={numeros.map((n) => `${n.rotulo}: ${n.valor}`).join(', ')}>
          {numeros.map((n, i) => (
            <View key={n.rotulo} style={st.numeroWrap}>
              {i > 0 ? <View style={[st.divisor, { backgroundColor: c.border }]} /> : null}
              <View style={st.numero}>
                <Text style={[ios.title2, st.valor, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>{n.valor}</Text>
                <Text style={[ios.caption, { color: c.textMuted }]} numberOfLines={1}>{n.rotulo}</Text>
              </View>
            </View>
          ))}
        </View>
      </Section>
    </View>
  );
}

/** Veterinario o dueño de una yegua: sus controles y partos cerca, si hay. */
function Reducido({ data }: { data: ResumenReproduccion }) {
  const router = useRouter();
  const filas = useFilas(data, { nacimientos: false, servicios: false });
  if (filas.length === 0) return null;
  return (
    <View>
      <SectionTitle
        title="Reproducción"
        action="Ver todo"
        onAction={() => nav.push(router, Routes.reproduccion)}
        style={{ marginTop: 30, marginBottom: 12 }}
      />
      <Section separatorIndent={72} style={{ marginTop: 0 }}>{filas}</Section>
    </View>
  );
}

const st = StyleSheet.create({
  numeros: { flexDirection: 'row', paddingVertical: 14 },
  numeroWrap: { flex: 1, flexDirection: 'row' },
  divisor: { width: StyleSheet.hairlineWidth, marginVertical: 4 },
  numero: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  valor: { fontVariant: ['tabular-nums'] },
});
