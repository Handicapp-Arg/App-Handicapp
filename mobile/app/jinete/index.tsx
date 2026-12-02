import { useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { LogOut, ChevronRight } from 'lucide-react-native';
import { useHorses } from '../../hooks/use-horses';
import { useAuth } from '../../lib/auth';
import { useTheme, type ThemeColors } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { PressableScale } from '../../components/PressableScale';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { Skeleton } from '../../components/Skeleton';
import { Avatar } from '../../components/Avatar';
import { space, text, weight, radius, shadow } from '../../styles/tokens';
import { diaLargo } from '../../lib/fechas';
import type { Horse } from '../../../packages/shared/src';
import { AppImage } from '../../components/AppImage';

/**
 * Medidas propias del modo de campo (ADR 0001): más grandes que los tokens
 * generales porque la pantalla se usa a caballo, con guantes y sol de frente.
 * Del rediseño toma solo la base; el tamaño de lo que se toca no se achica.
 */
/** Miniatura del caballo en la lista: se reconoce de un vistazo. */
const FOTO_LISTA = 84;
/** Fecha del saludo, entre text.md y text.lg: se lee sin acercar el teléfono. */
const TEXTO_FECHA = 19;
/** Aire vertical del botón Salir, un poco más que touch.button para el dedo con guante. */
const RELLENO_BOTON_CAMPO = space[4] + 2;

function HorseRowSkeleton({ s }: { s: Styles }) {
  return (
    <View style={s.card}>
      <Skeleton width={FOTO_LISTA} height={FOTO_LISTA} borderRadius={radius.full} />
      <View style={s.skeletonLines}>
        <Skeleton height={22} width="60%" />
      </View>
    </View>
  );
}

function HorseCard({ horse, c, s, onPress }: { horse: Horse; c: ThemeColors; s: Styles; onPress: () => void }) {
  return (
    <PressableScale style={s.card} onPress={onPress} scaleTo={0.96}>
      {horse.image_url ? (
        <AppImage source={{ uri: horse.image_url }} style={s.photo} />
      ) : (
        <Avatar name={horse.name} size={FOTO_LISTA} />
      )}
      <Text style={s.cardName} numberOfLines={1}>{horse.name}</Text>
      <View style={s.chevWrap}>
        <ChevronRight size={30} color={c.textFaint} strokeWidth={2.6} />
      </View>
    </PressableScale>
  );
}

export default function JineteHome() {
  const { c } = useTheme();
  const s = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, logout } = useAuth();
  const { data: horses, isLoading, isError, isFetching, refetch } = useHorses();

  const firstName = user?.name?.trim().split(/\s+/)[0] ?? '';

  return (
    <View style={[s.screen, { paddingTop: insets.top + space[4] }]}>
      <View style={s.header}>
        <Text style={s.hello} numberOfLines={2}>¡Hola, {firstName}!</Text>
        <Text style={s.date}>{diaLargo(new Date().toISOString())}</Text>
        <Text style={s.subtitle}>Registrá las montas de tus caballos</Text>
      </View>

      {isLoading ? (
        <View style={s.list}>
          {[1, 2, 3].map((i) => <HorseRowSkeleton key={i} s={s} />)}
        </View>
      ) : isError && (!horses || horses.length === 0) ? (
        <ErrorState onRetry={refetch} />
      ) : !horses || horses.length === 0 ? (
        <EmptyState
          icon="paw-outline"
          title="Todavía no tenés caballos"
          message="Cuando te asignen un caballo, va a aparecer acá."
        />
      ) : (
        <FlatList
          data={horses}
          keyExtractor={(h) => h.id}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={c.brand} />
          }
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.delay(index * 60).duration(320)}>
              <HorseCard
                horse={item}
                c={c}
                s={s}
                onPress={() => { haptic.light(); router.push(`/jinete/${item.id}`); }}
              />
            </Animated.View>
          )}
        />
      )}

      <View style={[s.footer, { paddingBottom: insets.bottom + space[4] }]}>
        <PressableScale
          style={s.exitBtn}
          scaleTo={0.97}
          onPress={() => { haptic.medium(); logout(); }}
          accessibilityRole="button"
          accessibilityLabel="Cerrar sesión"
        >
          <LogOut size={26} color={c.textMuted} strokeWidth={2.4} />
          <Text style={s.exitText}>Salir</Text>
        </PressableScale>
      </View>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  skeletonLines: { flex: 1, marginLeft: space[4], gap: space[2] },
  header: {
    paddingHorizontal: space[5],
    paddingBottom: space[4],
  },
  hello: {
    fontSize: text.display,
    lineHeight: 40,
    fontWeight: weight.extrabold,
    color: c.text,
  },
  date: {
    fontSize: TEXTO_FECHA,
    marginTop: space[1],
    fontWeight: weight.medium,
    color: c.textMuted,
    textTransform: 'capitalize',
  },
  subtitle: {
    fontSize: text.base,
    marginTop: space[2],
    fontWeight: weight.medium,
    color: c.textFaint,
  },
  list: {
    paddingHorizontal: space[5],
    paddingTop: space[2],
    paddingBottom: space[6],
    gap: space[4],
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.surface,
    borderRadius: radius.xl,
    padding: space[3],
    ...(c.isDark ? {} : shadow.sm),
  },
  photo: {
    width: FOTO_LISTA,
    height: FOTO_LISTA,
    borderRadius: radius.full,
    backgroundColor: c.surfaceAlt,
  },
  cardName: {
    flex: 1,
    marginLeft: space[4],
    fontSize: text.xl,
    fontWeight: weight.bold,
    color: c.text,
  },
  chevWrap: { paddingRight: space[2] },
  footer: {
    paddingHorizontal: space[5],
    paddingTop: space[3],
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[3],
    backgroundColor: c.surfaceAlt,
    borderRadius: radius.lg,
    paddingVertical: RELLENO_BOTON_CAMPO,
  },
  exitText: {
    fontSize: text.lg,
    fontWeight: weight.bold,
    color: c.textMuted,
  },
});
