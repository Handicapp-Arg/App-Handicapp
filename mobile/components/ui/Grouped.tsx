import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { View, Text, StyleSheet, Pressable, type StyleProp, type ViewStyle, type TextStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { ios, ui } from './type';

/**
 * Lista agrupada inset (como Ajustes de iOS): margen 16, superficie blanca,
 * radio 26, separadores con sangría hasta el texto.
 *
 *   <Section header="Datos" footer="Texto de ayuda">
 *     <Row title="Nacimiento" value="14 oct 2018" />
 *     <Row title="Documentos" chevron onPress={...} />
 *   </Section>
 */
export function Section({
  header, headerRight, footer, children, style, inset = true, separatorIndent = 16,
}: {
  header?: string;
  /** Acción a la derecha del encabezado (p. ej. "Asignar", "Ver todos"). */
  headerRight?: ReactNode;
  footer?: string | ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** false = la lista va a sangre (sin margen lateral). */
  inset?: boolean;
  /** Sangría del separador: 16 sin ícono, 58 con tile de 30, 64 con avatar de 36. */
  separatorIndent?: number;
}) {
  const { c } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[{ marginHorizontal: inset ? ui.inset : 0, marginTop: 20 }, style]}>
      {(header || headerRight) ? (
        <View style={st.headerRow}>
          {header ? <Text style={[ios.subhead, st.header, { color: c.text }]} accessibilityRole="header">{header}</Text> : <View />}
          {headerRight}
        </View>
      ) : null}
      <View style={[st.group, { backgroundColor: c.surface, borderRadius: inset ? ui.groupRadius : 0 }]}>
        {items.map((child, i) => (
          <Fragment key={(child as any).key ?? i}>
            {child}
            {i < items.length - 1 ? <Separator indent={separatorIndent} /> : null}
          </Fragment>
        ))}
      </View>
      {footer ? (
        typeof footer === 'string'
          ? <Text style={[ios.footnote, st.footer, { color: c.textMuted }]}>{footer}</Text>
          : <View style={st.footerWrap}>{footer}</View>
      ) : null}
    </View>
  );
}

/** Separador de 1 px con sangría (por defecto hasta donde empieza el texto). */
export function Separator({ indent = 16 }: { indent?: number }) {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: indent }} />;
}

/**
 * Encabezado de sección suelto (fuera de una lista). Título 2 + acción.
 * `cifra` va al lado del título, más chica ("Falta hacer  11"); con `alerta`, en rojo.
 */
export function SectionTitle({ title, action, onAction, style, cifra, alerta }: {
  title: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle>;
  cifra?: number; alerta?: boolean;
}) {
  const { c } = useTheme();
  return (
    <View style={[st.sectionTitle, style]}>
      <View style={st.sectionTitleIzq}>
        <Text style={[ios.title2, { color: c.text }]} accessibilityRole="header">{title}</Text>
        {cifra ? <Text style={[ios.title3, st.cifra, { color: alerta ? c.danger : c.textFaint }]}>{cifra}</Text> : null}
      </View>
      {action ? (
        <Pressable onPress={() => { haptic.selection(); onAction?.(); }} hitSlop={10} accessibilityRole="button">
          <Text style={[ios.body, { color: c.brand }]}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export type RowProps = {
  title: string;
  subtitle?: string;
  /** Valor a la derecha en gris (17). */
  value?: string;
  valueStyle?: StyleProp<TextStyle>;
  /** Elemento a la izquierda (tile, avatar, check). */
  left?: ReactNode;
  /** Elemento a la derecha (switch, badge, botón chico). Reemplaza al chevron. */
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  destructive?: boolean;
  /** Texto en tinte (acción, p. ej. "Asignar veterinario"). */
  tinted?: boolean;
  disabled?: boolean;
  minHeight?: number;
  titleStyle?: StyleProp<TextStyle>;
  subtitleStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Fila de lista agrupada: 52 px mínimo (66 con subtítulo), padding 11/16. */
export function Row({
  title, subtitle, value, valueStyle, left, right, chevron, onPress, onLongPress, destructive, tinted,
  disabled, minHeight, titleStyle, subtitleStyle, numberOfLines = 1, accessibilityLabel, style,
}: RowProps) {
  const { c } = useTheme();
  const titleColor = destructive ? c.danger : tinted ? c.brand : c.text;
  const content = (
    <>
      {left ? <View style={st.left}>{left}</View> : null}
      <View style={st.body}>
        <Text style={[ios.body, { color: titleColor }, titleStyle]} numberOfLines={numberOfLines}>{title}</Text>
        {subtitle ? (
          <Text style={[ios.subhead, { color: c.textMuted, marginTop: 1 }, subtitleStyle]} numberOfLines={2}>{subtitle}</Text>
        ) : null}
      </View>
      {value ? <Text style={[ios.body, st.value, { color: c.textMuted }, valueStyle]} numberOfLines={1}>{value}</Text> : null}
      {right}
      {chevron ? <ChevronRight size={18} color={c.chevron} strokeWidth={2.6} style={{ marginLeft: 6 }} /> : null}
    </>
  );
  const base = [st.row, { minHeight: minHeight ?? (subtitle ? ui.rowMinSub : ui.rowMin), opacity: disabled ? 0.45 : 1 }, style];
  if (!onPress && !onLongPress) return <View style={base} accessibilityLabel={accessibilityLabel}>{content}</View>;
  return (
    <Pressable
      onPress={() => { haptic.selection(); onPress?.(); }}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => [...base, pressed && { backgroundColor: c.isDark ? '#2C2C2E' : '#E5E5EA' }]}
    >
      {content}
    </Pressable>
  );
}

const st = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 20, marginBottom: 8 },
  header: { fontWeight: '600' },
  group: { overflow: 'hidden' },
  footer: { paddingHorizontal: 20, marginTop: 8 },
  footerWrap: { paddingHorizontal: 20, marginTop: 8 },
  sectionTitle: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, marginTop: 28, marginBottom: 10 },
  sectionTitleIzq: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1 },
  cifra: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 16 },
  left: { marginRight: 12 },
  body: { flex: 1, minWidth: 0 },
  value: { marginLeft: 8, flexShrink: 1, textAlign: 'right' },
});
