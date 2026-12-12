import { useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Text, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { ios } from './ui/type';
import { tieneAtras, useVolver } from '../lib/volver';

/**
 * Lo que va a la derecha de la barra, fuera de las opciones del stack.
 *
 * Casi todas las pantallas pasan `right={<HeaderButton … />}`: un elemento
 * NUEVO en cada render. Como iba directo a `navigation.setOptions`, cada render
 * de la pantalla (cada letra tipeada en un formulario) reconfiguraba la barra
 * nativa y re-renderizaba el stack entero. Ahora las opciones solo cambian si
 * la acción aparece o desaparece; su contenido se actualiza acá adentro.
 */
type Derecha = {
  get: () => ReactNode;
  set: (n: ReactNode) => void;
  subscribe: (f: () => void) => () => void;
};

function crearDerecha(): Derecha {
  let nodo: ReactNode = null;
  const oyentes = new Set<() => void>();
  return {
    get: () => nodo,
    set: (n) => { if (n !== nodo) { nodo = n; oyentes.forEach((f) => f()); } },
    subscribe: (f) => { oyentes.add(f); return () => { oyentes.delete(f); }; },
  };
}

function AccionDerecha({ derecha }: { derecha: Derecha }) {
  return <>{useSyncExternalStore(derecha.subscribe, derecha.get, derecha.get)}</>;
}

interface ScreenHeaderProps {
  title: string;
  /** Se muestra debajo de la barra, en gris (iOS no tiene subtítulo en la barra). */
  subtitle?: string;
  /** Sin efecto: el atrás se decide solo (ver `lib/volver`). */
  showBack?: boolean;
  /** Acción a la derecha de la barra (botón de texto o ícono). */
  right?: ReactNode;
  /** Título grande que se achica al scrollear (raíces de pestaña). */
  large?: boolean;
  /** @deprecated sin efecto en el sistema Nativo. */
  dark?: boolean;
  /** @deprecated sin efecto: el header ya no vive dentro del scroll. */
  scrollable?: boolean;
  /** Adónde vuelve el atrás si NO hay historial (link directo). Por defecto, la pestaña inicial del rol. */
  backTo?: string;
}

/**
 * Configura la BARRA DE NAVEGACIÓN NATIVA de iOS de la pantalla (título, atrás,
 * acción a la derecha). No dibuja una barra propia: prende el header del stack
 * (`lib/nav-options`) con `navigation.setOptions`.
 *
 * El atrás: lo dibuja siempre este componente (un chevron igual al del
 * sistema) con la regla única de `lib/volver`, tanto si la pantalla está
 * apilada sobre otra como si es la primera de su pila pero se llegó desde otra
 * pantalla (o por un link sin historial). Las raíces de pestaña no llevan.
 *
 * Lo único que devuelve es el subtítulo, si hay, para mostrarlo arriba del
 * contenido.
 */
export function ScreenHeader({ title, subtitle, right, large, backTo }: ScreenHeaderProps) {
  const navigation = useNavigation();
  const route = useRoute();
  const volver = useVolver(backTo);
  const { c } = useTheme();
  const [derecha] = useState(crearDerecha);
  const hayDerecha = !!right;

  // Antes que el efecto de abajo: cuando la barra pide la acción, ya está.
  useLayoutEffect(() => { derecha.set(right); }, [derecha, right]);

  useLayoutEffect(() => {
    // El atrás es SIEMPRE el propio, nunca la flecha nativa de la barra. En
    // react-native-screens 4.16 con iOS 26 la flecha nativa queda sin responder
    // después de volver una vez (la librería la deshabilita en `shouldPopItem`
    // y no siempre la vuelve a habilitar): entrabas a Avisos y la flecha no
    // hacía caso (iPhone, dic-2026). El gesto de deslizar para volver sigue
    // siendo el nativo. Se puede revisar al actualizar la librería (pide build).
    const atrasPropio = tieneAtras(navigation, route.key);
    navigation.setOptions({
      headerBackVisible: false,
      headerShown: true,
      title,
      headerLargeTitle: !!large,
      headerRight: hayDerecha ? () => <AccionDerecha derecha={derecha} /> : undefined,
      headerLeft: atrasPropio ? () => <BotonAtras onPress={volver} color={c.text} /> : undefined,
    } as never);
  }, [navigation, route.key, title, large, hayDerecha, derecha, volver, c.text]);

  if (!subtitle) return null;
  return (
    <View style={s.subWrap}>
      <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={2}>{subtitle}</Text>
    </View>
  );
}

/** El atrás propio: el mismo chevron del sistema, para las pantallas sin uno nativo. */
function BotonAtras({ onPress, color }: { onPress: () => void; color: string }) {
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel="Volver"
      hitSlop={10}
      // Tamaño real de 44: dentro de la barra nativa el `hitSlop` no alcanza
      // (la barra recorta el toque al tamaño de la vista) y con 26 costaba acertarle.
      style={({ pressed }) => [s.atras, pressed && { opacity: 0.5 }]}
    >
      <ChevronLeft size={26} color={color} strokeWidth={2.4} />
    </Pressable>
  );
}

/** Botón de texto para la barra de navegación (tinte, 17). */
export function HeaderButton({
  label,
  onPress,
  icon,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  /** @deprecated sin efecto: en la barra nativa los botones son de texto. */
  variant?: 'primary' | 'ghost';
  icon?: LucideIcon;
  disabled?: boolean;
}) {
  const { c } = useTheme();
  const Icon = icon;
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress(); }}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[s.headerBtn, disabled && { opacity: 0.4 }]}
    >
      {Icon ? <Icon size={18} color={c.brand} strokeWidth={2.2} /> : null}
      <Text style={[ios.body, { color: c.brand, fontWeight: '600' }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  atras: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  subWrap: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 6 },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
});
