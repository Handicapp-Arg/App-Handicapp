import { useEffect, useRef } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Check, Plus } from 'lucide-react-native';

import { Card, HorseGlyph, ios, ui } from './ui';
import { AppImage } from './AppImage';
import { EmptyState } from './EmptyState';
import { HorseIcon } from './icons/equine';
import { useTheme } from '../lib/theme';
import { useAuth } from '../lib/auth';
import { nav } from '../lib/routes';
import { haptic } from '../lib/haptics';

type CaballoElegible = { id: string; name: string; image_url?: string | null };

/**
 * Elegir un caballo en un formulario (nuevo evento, entrenamiento, certificar):
 * una sola pieza para toda la app. La foto va en cuadrado redondeado, como en
 * la lista y las tarjetas de caballos, no en círculo.
 *
 * Lo elegido se marca neutro (borde y tilde del color del texto), no en
 * marrón: el marrón queda para indicar dónde estás (pestaña, filtro, día).
 */
export function SelectorCaballo({ caballos, elegido, onElegir, debajo, size = 64 }: {
  caballos: readonly CaballoElegible[];
  elegido: string | null | undefined;
  onElegir: (id: string) => void;
  /** Una segunda línea opcional bajo el nombre (p. ej. «Pendiente» / «Hecho 9:30»). */
  debajo?: (c: CaballoElegible) => { texto: string; color?: string; fuerte?: boolean } | null;
  size?: number;
}) {
  const { c } = useTheme();
  const radio = Math.round(size * 0.28);
  // Si se entró con un caballo ya elegido que queda fuera de pantalla (muchos
  // caballos), la fila arranca corrida hasta él: que se vea qué está elegido.
  const ref = useRef<ScrollView>(null);
  const centrado = useRef(false);
  const indice = caballos.findIndex((h) => h.id === elegido);
  useEffect(() => {
    if (centrado.current || indice < 0) return;
    centrado.current = true;
    if (indice < 3) return;
    const paso = size + 20 + st.fila.gap;
    requestAnimationFrame(() => ref.current?.scrollTo({ x: Math.max(0, (indice - 1) * paso), animated: false }));
  }, [indice, size]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.fila} accessibilityRole="radiogroup">
      {caballos.map((h) => {
        const activo = h.id === elegido;
        const extra = debajo?.(h) ?? null;
        return (
          <Pressable
            key={h.id}
            onPress={() => { if (!activo) { haptic.selection(); onElegir(h.id); } }}
            style={[st.item, { width: size + 20 }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: activo }}
            accessibilityLabel={extra ? `${h.name}, ${extra.texto}` : h.name}
          >
            <View style={[st.marco, { borderRadius: radio + 5, borderColor: activo ? c.text : 'transparent' }]}>
              {h.image_url ? (
                <AppImage source={{ uri: h.image_url }} style={{ width: size, height: size, borderRadius: radio, backgroundColor: c.surfaceAlt }} contentFit="cover" />
              ) : (
                <View style={{ width: size, height: size, borderRadius: radio, backgroundColor: c.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
                  <HorseGlyph size={Math.round(size * 0.44)} color={c.textFaint} />
                </View>
              )}
              {activo ? (
                <View style={[st.tilde, { backgroundColor: c.text, borderColor: c.bg }]}>
                  <Check size={12} color={c.bg} strokeWidth={3.4} />
                </View>
              ) : null}
            </View>
            <Text
              style={[ios.footnote, { color: activo ? c.text : c.textMuted, fontWeight: activo ? '600' : '500', marginTop: 6 }]}
              numberOfLines={1}
            >
              {h.name}
            </Text>
            {extra ? (
              <Text style={[ios.caption, { color: extra.color ?? c.textMuted, fontWeight: extra.fuerte ? '600' : '400' }]} numberOfLines={1}>
                {extra.texto}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Aviso común de los formularios cuando no hay caballos para elegir (nuevo
 * evento, entrenamiento, turno, certificar). El enlace a agregar caballo solo
 * aparece si el rol puede crearlos.
 */
export function SinCaballos({ mensaje }: { mensaje?: string }) {
  const { c } = useTheme();
  const router = useRouter();
  const { can } = useAuth();
  const puedeCrear = can('horses', 'create');
  return (
    <Card style={st.vacio}>
      <EmptyState
        compact
        icon={HorseIcon}
        title="No tenés caballos"
        message={mensaje ?? (puedeCrear ? 'Agregá uno para poder cargarle cosas.' : 'Cuando te asignen uno, aparece acá.')}
        actionLabel={puedeCrear ? 'Agregar caballo' : undefined}
        actionIcon={<Plus size={16} color={c.brand} strokeWidth={2.6} />}
        onAction={() => { haptic.light(); nav.push(router, '/agregar-caballo'); }}
      />
    </Card>
  );
}

const st = StyleSheet.create({
  vacio: { marginHorizontal: ui.inset, marginTop: 4 },
  fila: { gap: 12, paddingHorizontal: ui.inset, paddingTop: 4 },
  item: { alignItems: 'center' },
  marco: { padding: 3, borderWidth: 2 },
  tilde: {
    position: 'absolute', right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center',
  },
});
