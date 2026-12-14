import { Fragment, useMemo } from 'react';
import { ScrollView, View, Text, StyleSheet, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScreenHeader } from '../components/ScreenHeader';
import { ios } from '../components/ui';
import { useTheme, type ThemeColors } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { nav } from '../lib/routes';
import { DOCS_LEGALES, CORREO_LEGAL, type ClaveLegal } from '../components/legal/textos';

/** Partes en línea: **negrita**, [texto](doc:clave) y el correo de contacto. */
const PATRON = /(\*\*[^*]+\*\*|\[[^\]]+\]\(doc:[a-z]+\)|hola@intellix\.com\.ar)/g;

function TextoLegal({ texto, c, onDoc }: { texto: string; c: ThemeColors; onDoc: (d: ClaveLegal) => void }) {
  const partes = texto.split(PATRON).filter(Boolean);
  return (
    <>
      {partes.map((p, i) => {
        if (p.startsWith('**')) return <Text key={i} style={{ fontWeight: '600' }}>{p.slice(2, -2)}</Text>;
        if (p === CORREO_LEGAL) {
          return (
            <Text
              key={i}
              style={{ color: c.text, fontWeight: '600', textDecorationLine: 'underline' }}
              accessibilityRole="link"
              onPress={() => { haptic.selection(); Linking.openURL(`mailto:${CORREO_LEGAL}`).catch(() => {}); }}
            >
              {p}
            </Text>
          );
        }
        const link = /^\[([^\]]+)\]\(doc:([a-z]+)\)$/.exec(p);
        if (link) {
          const clave = link[2] as ClaveLegal;
          return (
            <Text key={i} style={{ color: c.text, fontWeight: '600', textDecorationLine: 'underline' }} accessibilityRole="link" onPress={() => { haptic.selection(); onDoc(clave); }}>
              {link[1]}
            </Text>
          );
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/**
 * Términos y Privacidad como pantalla nativa (antes abrían el navegador).
 * `/legal?doc=terminos|privacidad`.
 */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc?: string }>();
  const router = useRouter();
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const clave: ClaveLegal = doc === 'privacidad' ? 'privacidad' : 'terminos';
  const d = DOCS_LEGALES[clave];
  const irA = (otro: ClaveLegal) => nav.replace(router, `/legal?doc=${otro}`);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={s.cont}
    >
      <ScreenHeader title={d.barra} />
      <Text style={[ios.title1, { color: c.text }]} accessibilityRole="header">{d.titulo}</Text>
      <Text style={[ios.subhead, { color: c.textMuted, marginTop: 6 }]}>Actualizado el {d.actualizado}</Text>

      {d.secciones.map((sec) => (
        <View key={sec.titulo} style={s.seccion}>
          <Text style={[ios.title3, s.h, { color: c.text }]} accessibilityRole="header">{sec.titulo}</Text>
          {sec.bloques.map((b, i) => {
            if ('ul' in b) {
              return (
                <View key={i} style={s.lista}>
                  {b.ul.map((item, j) => (
                    <View key={j} style={s.item}>
                      <View style={[s.punto, { backgroundColor: c.textFaint }]} />
                      <Text style={[s.parrafo, { color: c.text, flex: 1 }]}>
                        <TextoLegal texto={item} c={c} onDoc={irA} />
                      </Text>
                    </View>
                  ))}
                </View>
              );
            }
            const nota = 'nota' in b;
            return (
              <Text key={i} style={[nota ? s.nota : s.parrafo, { color: nota ? c.textMuted : c.text }]}>
                <TextoLegal texto={nota ? b.nota : b.p} c={c} onDoc={irA} />
              </Text>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const makeStyles = (_c: ThemeColors) => StyleSheet.create({
  cont: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 48 },
  seccion: { marginTop: 28, gap: 10 },
  h: { marginBottom: 2 },
  parrafo: { ...ios.body, lineHeight: 24 },
  nota: { ...ios.subhead },
  lista: { gap: 10 },
  item: { flexDirection: 'row', gap: 12, paddingLeft: 4 },
  punto: { width: 5, height: 5, borderRadius: 3, marginTop: 10 },
});
