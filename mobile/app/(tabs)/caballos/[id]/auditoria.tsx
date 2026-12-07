import { useMemo } from 'react';
import { View, Text, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';

import { useHorse } from '../../../../hooks/use-horses';
import {
  useAuditoriaCaballo, tituloEvento, lineasEvento, quienEvento, eventoDestructivo,
} from '../../../../hooks/use-auditoria';
import { horaCorta } from '../../../../hooks/use-medical';
import { useTheme } from '../../../../lib/theme';
import { usePieConBarra } from '../../../../lib/barra';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { EmptyState } from '../../../../components/EmptyState';
import { ErrorState } from '../../../../components/ErrorState';
import { ListRowSkeleton } from '../../../../components/Skeleton';
import { Button, Section, ios } from '../../../../components/ui';
import { claveMes, fechaCorta, tituloMes } from '../../../../components/caballo/fechasFicha';

/**
 * Auditoría del caballo: todo lo que le pasó a su identificación, titularidad,
 * radicación y libreta, con quién, cuándo y desde dónde. Solo lectura: nada
 * de esto se edita ni se borra. La ven sus propietarios.
 */
export default function AuditoriaScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const pie = usePieConBarra();
  const { c } = useTheme();

  const { data: horse } = useHorse(id);
  const q = useAuditoriaCaballo(id);
  const eventos = useMemo(() => (q.data?.pages ?? []).flatMap((p) => p.eventos), [q.data]);

  // Agrupado por mes, como el historial.
  const grupos = useMemo(() => {
    const out: { clave: string; titulo: string; items: typeof eventos }[] = [];
    for (const e of eventos) {
      const clave = claveMes(e.created_at);
      let g = out.find((x) => x.clave === clave);
      if (!g) { g = { clave, titulo: tituloMes(e.created_at), items: [] }; out.push(g); }
      g.items.push(e);
    }
    return out;
  }, [eventos]);

  const header = <ScreenHeader title="Auditoría" subtitle={horse?.name} />;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {header}
      {q.isError && eventos.length === 0 ? (
        <ErrorState onRetry={q.refetch} />
      ) : q.isLoading ? (
        <View style={{ paddingTop: 16 }}><ListRowSkeleton /><ListRowSkeleton /><ListRowSkeleton /></View>
      ) : eventos.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="Sin cambios registrados" message="Acá va a quedar cada cambio de la libreta y de la identificación." />
      ) : (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingBottom: pie }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={q.refetch} tintColor={c.brand} />}
        >
          {grupos.map((g, i) => (
            <Section
              key={g.clave}
              header={g.titulo}
              footer={i === grupos.length - 1 ? 'No se borra nada: cada corrección y anulación queda acá con quién y cuándo.' : undefined}
            >
              {g.items.map((e) => {
                const lineas = lineasEvento(e, fechaCorta);
                return (
                  <View key={e.id} style={st.bloque} accessible>
                    <View style={st.cabecera}>
                      <Text style={[ios.body, { color: eventoDestructivo(e) ? c.danger : c.text, flexShrink: 1 }]}>
                        {tituloEvento(e)}
                      </Text>
                      <Text style={[ios.subhead, { color: c.textMuted }]}>
                        {fechaCorta(e.created_at)} · {horaCorta(e.created_at)}
                      </Text>
                    </View>
                    <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }]}>{quienEvento(e)}</Text>
                    {e.detail ? (
                      <Text style={[ios.subhead, { color: c.text, marginTop: 4 }]}>{e.detail}</Text>
                    ) : null}
                    {lineas.map((l) => (
                      <Text key={l.campo} style={[ios.subhead, { color: c.text, marginTop: 4 }]}>
                        <Text style={{ color: c.textMuted }}>{l.campo}: </Text>
                        {e.action === 'alta' || l.antes === null ? (l.despues ?? 'vacío') : (
                          <>
                            <Text style={{ color: c.textMuted, textDecorationLine: 'line-through' }}>{l.antes}</Text>
                            {` → ${l.despues ?? 'vacío'}`}
                          </>
                        )}
                      </Text>
                    ))}
                  </View>
                );
              })}
            </Section>
          ))}
          {q.hasNextPage ? (
            <View style={{ paddingHorizontal: 16, marginTop: 16 }}>
              <Button
                kind="secondary"
                title="Ver más"
                loading={q.isFetchingNextPage}
                onPress={() => { q.fetchNextPage(); }}

              />
            </View>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const st = StyleSheet.create({
  bloque: { paddingHorizontal: 16, paddingVertical: 11 },
  cabecera: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
});
