import { useLayoutEffect, type ReactNode } from 'react';
import { Text, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation, useRouter } from 'expo-router';
import { ChevronLeft, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '../lib/theme';
import { haptic } from '../lib/haptics';
import { ios } from './ui/type';

interface ScreenHeaderProps {
  title: string;
  /** Se muestra debajo de la barra, en gris (iOS no tiene subtítulo en la barra). */
  subtitle?: string;
  /** Sin efecto: el atrás lo pone la barra nativa cuando hay historial. */
  showBack?: boolean;
  /** Acción a la derecha de la barra (botón de texto o ícono). */
  right?: ReactNode;
  /** Título grande que se achica al scrollear (raíces de pestaña). */
  large?: boolean;
  /** @deprecated sin efecto en el sistema Nativo. */
  dark?: boolean;
  /** @deprecated sin efecto: el header ya no vive dentro del scroll. */
  scrollable?: boolean;
  /** Ruta a la que vuelve el atrás si NO hay historial (deep link directo). */
  backTo?: string;
}

/**
 * Configura la BARRA DE NAVEGACIÓN NATIVA de iOS de la pantalla (título, atrás
 * del sistema, acción a la derecha). No dibuja una barra propia: prende el
 * header del stack (`lib/nav-options`) con `navigation.setOptions`.
 *
 * Lo único que devuelve es el subtítulo, si hay, para mostrarlo arriba del
 * contenido.
 */
export function ScreenHeader({ title, subtitle, right, large, backTo }: ScreenHeaderProps) {
  const navigation = useNavigation();
  const router = useRouter();
  const { c } = useTheme();

  useLayoutEffect(() => {
    const sinHistorial = !navigation.canGoBack();
    navigation.setOptions({
      headerShown: true,
      title,
      headerLargeTitle: !!large,
      headerRight: right ? () => right : undefined,
      headerLeft: sinHistorial && backTo
        ? () => (
          <Pressable
            onPress={() => { haptic.selection(); router.navigate(backTo as never); }}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            hitSlop={10}
          >
            <ChevronLeft size={26} color={c.text} strokeWidth={2.4} />
          </Pressable>
        )
        : undefined,
    } as never);
  }, [navigation, title, large, right, backTo, router, c.text]);

  if (!subtitle) return null;
  return (
    <View style={s.subWrap}>
      <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={2}>{subtitle}</Text>
    </View>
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
  subWrap: { paddingHorizontal: 20, paddingTop: 2, paddingBottom: 6 },
  headerBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
});
