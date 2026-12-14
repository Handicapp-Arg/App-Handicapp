import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  View, Text, StyleSheet, Pressable, ActivityIndicator, Switch as RNSwitch, Platform,
  type StyleProp, type ViewStyle, type LayoutChangeEvent,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Check } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { ios, ui } from './type';
import { PressableScale } from '../PressableScale';
import { duration, easing } from '../../styles/motion';

/* ───────────────────────── Tiles ───────────────────────── */

/** Tile de ícono de color (Ajustes de iOS): fondo del sistema, ícono blanco. */
export function IconTile({ color, children, size = ui.tile, radius }: {
  color: string; children: ReactNode; size?: number; radius?: number;
}) {
  return (
    <View style={{
      width: size, height: size, borderRadius: radius ?? Math.round(size * 0.27),
      backgroundColor: color, alignItems: 'center', justifyContent: 'center',
    }}>
      {children}
    </View>
  );
}

/**
 * Tile neutro de las listas (Perfil, Cuenta, Notificaciones, Facturación):
 * gris del sistema con el ícono del color del texto. Un solo color en toda la
 * app; nada de cuadraditos de colores con ícono blanco.
 *
 *   <Row title="Teléfono" left={<TileNeutro Icon={Phone} />} />
 */
export function TileNeutro({ Icon, size = ui.tile }: {
  Icon: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  size?: number;
}) {
  const { c } = useTheme();
  return (
    <IconTile color={c.surfaceAlt} size={size}>
      <Icon size={Math.round(size * 0.6)} color={c.text} strokeWidth={2.2} />
    </IconTile>
  );
}

/* ───────────────────────── Botones ───────────────────────── */

type ButtonKind = 'primary' | 'secondary' | 'gray' | 'destructive';

/** Botón píldora. Primario: tinte + blanco, alto 52. `small`: alto 34, 15/600. */
export function Button({
  title, onPress, kind = 'primary', small, loading, disabled, icon, style, accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  small?: boolean;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { c } = useTheme();
  const bg = kind === 'primary' ? c.brand : kind === 'secondary' ? c.brandSoft : kind === 'gray' ? c.surfaceAlt : c.dangerSoft;
  const fg = kind === 'primary' ? c.onBrand : kind === 'secondary' ? c.brand : kind === 'gray' ? c.text : c.danger;
  return (
    <PressableScale
      scaleTo={0.97}
      onPress={() => { if (loading || disabled) return; haptic.light(); onPress(); }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      style={[
        st.btn,
        small ? st.btnSmall : null,
        { backgroundColor: bg, opacity: disabled ? 0.45 : 1 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon}
          <Text style={[small ? st.btnSmallText : ios.headline, { color: fg }]} numberOfLines={1}>{title}</Text>
        </>
      )}
    </PressableScale>
  );
}

/**
 * Botón circular de vidrio (44). Para barras de navegación propias y para
 * acciones sobre fotos. En iOS usa desenfoque real.
 */
export function GlassButton({
  onPress, children, accessibilityLabel, size = ui.glassButton, tinted, style, onPhoto,
}: {
  onPress: () => void;
  children: ReactNode;
  accessibilityLabel: string;
  size?: number;
  /** Relleno con el tinte (botón ✓ de las hojas). */
  tinted?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Sobre una foto: vidrio más claro. */
  onPhoto?: boolean;
}) {
  const { c } = useTheme();
  return (
    <PressableScale
      scaleTo={0.9}
      onPress={() => { haptic.light(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={[
        { width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
        tinted ? { backgroundColor: c.brand } : null,
        !tinted && Platform.OS !== 'ios' ? { backgroundColor: c.glass } : null,
        st.glassShadow,
        style,
      ]}
    >
      {!tinted && Platform.OS === 'ios' ? (
        <BlurView
          intensity={onPhoto ? 40 : 60}
          tint={c.isDark ? 'systemThinMaterialDark' : 'systemThinMaterialLight'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {!tinted ? <View style={[StyleSheet.absoluteFill, { backgroundColor: onPhoto ? 'rgba(255,255,255,0.55)' : c.glass, opacity: Platform.OS === 'ios' ? 0.6 : 1 }]} /> : null}
      {children}
    </PressableScale>
  );
}

/* ───────────────────────── Tilde grande ───────────────────────── */

/**
 * Tilde circular grande (rutina del peón). 40 px, tocable con guantes.
 * Vacía: aro gris. Hecha: relleno tinte con ✓ blanco.
 */
export function CheckCircle({ done, size = 40 }: { done: boolean; size?: number }) {
  const { c } = useTheme();
  const k = useSharedValue(done ? 1 : 0);
  useEffect(() => {
    k.value = withTiming(done ? 1 : 0, { duration: duration.fast, easing: easing.outQuart });
  }, [done, k]);
  const fill = useAnimatedStyle(() => ({ opacity: k.value, transform: [{ scale: 0.6 + 0.4 * k.value }] }));
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: done ? 'transparent' : c.borderStrong, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }, fill]}>
        <Check size={size * 0.5} color={c.onBrand} strokeWidth={3} />
      </Animated.View>
    </View>
  );
}

/* ───────────────────────── Control segmentado ───────────────────────── */

/**
 * Control segmentado de iOS: pista gris radio 999, alto 36, el seleccionado
 * en blanco con sombra. El indicador se desliza.
 */
export function Segmented<T extends string>({
  options, value, onChange, style, height = 36,
}: {
  options: readonly { value: T; label: string }[] | readonly T[];
  /** null = ninguno elegido (sin resaltar). */
  value: T | null;
  onChange: (v: T) => void;
  style?: StyleProp<ViewStyle>;
  height?: number;
}) {
  const { c } = useTheme();
  const opts = (options as readonly any[]).map((o) => (typeof o === 'string' ? { value: o, label: o } : o)) as { value: T; label: string }[];
  const [w, setW] = useState(0);
  const found = opts.findIndex((o) => o.value === value);
  const idx = Math.max(0, found);
  const segW = w > 0 ? (w - 4) / opts.length : 0;
  const x = useSharedValue(idx * segW);
  // La primera medida (y un cambio de ancho, p. ej. al rotar) ubica la
  // píldora sin animar: antes, al abrir la pantalla con la 2.ª o 3.ª opción
  // elegida, la píldora "viajaba" desde la izquierda.
  const segWPrevio = useRef(segW);
  useEffect(() => {
    const destino = idx * segW;
    if (segWPrevio.current !== segW) {
      segWPrevio.current = segW;
      x.value = destino;
      return;
    }
    x.value = withTiming(destino, { duration: duration.base, easing: easing.outQuart });
  }, [idx, segW, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
      style={[st.segTrack, { height, backgroundColor: c.surfaceAlt }, style]}
      accessibilityRole="tablist"
    >
      {segW > 0 && found >= 0 ? (
        <Animated.View style={[st.segThumb, { width: segW, height: height - 4, backgroundColor: c.isDark ? '#636366' : c.surface }, thumb]} />
      ) : null}
      {opts.map((o) => {
        const sel = o.value === value;
        return (
          <Pressable
            key={o.value}
            style={st.segItem}
            onPress={() => { if (!sel) { haptic.selection(); onChange(o.value); } }}
            accessibilityRole="tab"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={o.label}
          >
            <Text style={[st.segText, { color: c.text, fontWeight: sel ? '600' : '500' }]} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ───────────────────────── Varios ───────────────────────── */

/** Interruptor nativo con el tinte de la app. */
export function Toggle({ value, onValueChange, disabled }: { value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <RNSwitch
      value={value}
      disabled={disabled}
      onValueChange={(v) => { haptic.selection(); onValueChange(v); }}
      // Verde del sistema, como Ajustes: el marrón queda para "dónde estás"
      // y el acceso; un interruptor encendido no es una selección de marca.
      trackColor={{ true: c.sys.green, false: c.surfaceAlt }}
      ios_backgroundColor={c.surfaceAlt}
    />
  );
}

/** Barra de avance (rutina, uso del plan). */
export function ProgressBar({ value, color, height = 8, style }: { value: number; color?: string; height?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  const k = useSharedValue(pct);
  useEffect(() => { k.value = withTiming(pct, { duration: duration.base, easing: easing.outQuart }); }, [pct, k]);
  const fill = useAnimatedStyle(() => ({ width: `${k.value * 100}%` }));
  return (
    <View style={[{ height, borderRadius: height / 2, backgroundColor: c.surfaceAlt, overflow: 'hidden' }, style]}>
      <Animated.View style={[{ height, borderRadius: height / 2, backgroundColor: color ?? c.brand }, fill]} />
    </View>
  );
}

/** Badge rojo con número blanco (11/700). */
export function CountBadge({ count, style }: { count: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  if (!count) return null;
  return (
    // `pointerEvents="none"`: va montado encima de un botón (la campana); sin
    // esto, el toque que cae sobre el número no le llega al botón.
    <View pointerEvents="none" style={[st.badge, { backgroundColor: c.sys.red }, style]}>
      <Text style={st.badgeText}>{count > 9 ? '9+' : String(count)}</Text>
    </View>
  );
}

/** Píldora chica (estado/etiqueta), p. ej. "Pronto", "1 pendiente". */
export function Pill({ label, color, bg, style }: { label: string; color?: string; bg?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[st.pill, { backgroundColor: bg ?? c.surfaceAlt }, style]}>
      <Text style={[ios.caption, { fontWeight: '600', color: color ?? c.textMuted }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/**
 * Chip de vidrio sobre foto (tarjeta de caballo): punto/ícono de estado + texto.
 * tone: ok (verde), danger (rojo), warn (naranja), none.
 */
export function PhotoChip({ label, tone = 'none', style }: { label: string; tone?: 'ok' | 'danger' | 'warn' | 'none'; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  const dot = tone === 'ok' ? c.sys.green : tone === 'danger' ? c.sys.red : tone === 'warn' ? c.sys.orange : undefined;
  return (
    <View style={[st.photoChip, style]}>
      {Platform.OS === 'ios' ? <BlurView intensity={30} tint="light" style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.78)' }]} />
      {dot ? (
        <View style={[st.chipDot, { backgroundColor: dot }]}>
          {tone === 'ok'
            ? <Check size={9} color="#fff" strokeWidth={4} />
            : <Text style={st.chipBang}>!</Text>}
        </View>
      ) : null}
      <Text style={st.photoChipText} numberOfLines={1}>{label}</Text>
    </View>
  );
}

/**
 * Encabezado de hoja (sheet), el mismo en todas: píldora "Cancelar" a la
 * izquierda, título compacto centrado (se achica un poco antes de cortarse) y
 * botón ✓ circular con tinte a la derecha.
 */
export function SheetHeader({
  title, onCancel, onDone, doneDisabled, saving,
}: {
  title: string;
  onCancel: () => void;
  onDone?: () => void;
  doneDisabled?: boolean;
  saving?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={st.sheetHeader}>
      <View style={st.sheetSide}>
        <Pressable
          onPress={() => { haptic.selection(); onCancel(); }}
          style={({ pressed }) => [st.cancelPill, { backgroundColor: c.isDark ? c.elevated : c.surface, opacity: pressed ? 0.6 : 1 }]}
          accessibilityRole="button"
        >
          <Text style={[ios.body, { color: c.text }]}>Cancelar</Text>
        </Pressable>
      </View>
      <Text
        style={[ios.headline, { color: c.text, flex: 1, textAlign: 'center' }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        accessibilityRole="header"
      >
        {title}
      </Text>
      <View style={[st.sheetSide, { alignItems: 'flex-end' }]}>
        {onDone ? (
          <PressableScale
            scaleTo={0.9}
            onPress={() => { if (!doneDisabled && !saving) { haptic.light(); onDone(); } }}
            disabled={doneDisabled || saving}
            accessibilityRole="button"
            accessibilityLabel="Guardar"
            style={[st.doneBtn, { backgroundColor: c.brand, opacity: doneDisabled ? 0.4 : 1 }]}
          >
            {saving ? <ActivityIndicator color={c.onBrand} /> : <Check size={24} color={c.onBrand} strokeWidth={2.8} />}
          </PressableScale>
        ) : null}
      </View>
    </View>
  );
}

/** Título grande para pantallas que dibujan su propio encabezado (sin header nativo). */
export function LargeTitle({ title, subtitle, style }: { title: string; subtitle?: string; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <View style={[{ paddingHorizontal: 20, paddingBottom: 4 }, style]}>
      <Text style={[ios.largeTitle, { color: c.text }]} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>{title}</Text>
      {subtitle ? <Text style={[ios.subhead, { color: c.textMuted, marginTop: 2 }]}>{subtitle}</Text> : null}
    </View>
  );
}

/** Tarjeta blanca radio 26 con padding (contadores, avance). */
export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const { c } = useTheme();
  const base = [{ backgroundColor: c.surface, borderRadius: ui.groupRadius, padding: 16 }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return <PressableScale scaleTo={0.98} onPress={() => { haptic.selection(); onPress(); }} style={base}>{children}</PressableScale>;
}

const st = StyleSheet.create({
  btn: {
    height: ui.button, borderRadius: 999, paddingHorizontal: 22,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  btnSmall: { height: 34, paddingHorizontal: 14, gap: 6 },
  btnSmallText: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  glassShadow: {
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2,
  },
  segTrack: { flexDirection: 'row', borderRadius: 999, padding: 2, alignItems: 'center' },
  segThumb: {
    position: 'absolute', left: 2, top: 2, borderRadius: 999,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 2,
  },
  segItem: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segText: { fontSize: 14 },
  badge: { minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  photoChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start',
    borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5, overflow: 'hidden',
  },
  chipDot: { width: 14, height: 14, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  chipBang: { color: '#fff', fontSize: 10, fontWeight: '800', lineHeight: 12 },
  photoChipText: { fontSize: 13, fontWeight: '600', color: '#000' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, gap: 8 },
  sheetSide: { width: 104 },
  cancelPill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, height: 44, justifyContent: 'center' },
  doneBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
