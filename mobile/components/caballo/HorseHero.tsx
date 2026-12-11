import { type ReactNode } from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, Image as ImageIcon } from 'lucide-react-native';
import { AppImage } from '../AppImage';
import { useTheme } from '../../lib/theme';
import { useAuth } from '../../lib/auth';
import { haptic } from '../../lib/haptics';
import { Routes } from '../../lib/routes';
import { useVolver } from '../../lib/volver';
import { GlassButton, PhotoChip, Segmented } from '../ui';
import { photoScrim } from '../../styles/tokens';
import type { Horse } from '../../../packages/shared/src';
import { veFinanzasDelCaballo } from './permisos';

/** Alto de la foto a sangre (incluye la barra de estado). */
export const HERO_ALTO = 360;

export type SeccionCaballo = 'ficha' | 'historial' | 'sanidad' | 'rutina' | 'finanzas';

const ETIQUETA: Record<SeccionCaballo, string> = {
  ficha: 'Ficha', historial: 'Historial', sanidad: 'Sanidad', rutina: 'Rutina', finanzas: 'Finanzas',
};

/**
 * Secciones de la ficha según el rol:
 * - Jinete: Ficha y sus entrenamientos (el Historial filtrado). Nada de salud.
 * - Peón: solo la rutina del día (con sus notas). Sin segmentado.
 * - Finanzas: solo quien ve plata (propietario, establecimiento y admin; lo
 *   resuelve el servidor por caballo en `puede_ver_finanzas`).
 * - El resto: todo.
 */
export function seccionesDelRol(
  rol: string | null | undefined,
  horse?: Pick<Horse, 'puede_ver_finanzas'> | null,
): SeccionCaballo[] {
  if (rol === 'jinete') return ['ficha', 'historial'];
  // El peón vive en la rutina del día (y sus notas): nada más.
  if (rol === 'peon') return ['rutina'];
  const todas: SeccionCaballo[] = ['ficha', 'historial', 'sanidad', 'rutina', 'finanzas'];
  return veFinanzasDelCaballo(rol, horse) ? todas : todas.filter((s) => s !== 'finanzas');
}

/** Rótulo de la sección: para el jinete, el Historial son sus entrenamientos. */
export function etiquetaSeccion(s: SeccionCaballo, rol: string | null | undefined): string {
  return rol === 'jinete' && s === 'historial' ? 'Entrenamientos' : ETIQUETA[s];
}

/** Ruta de cada sección (son pantallas hermanas del stack de Caballos). */
export function rutaSeccion(horseId: string, s: SeccionCaballo): string {
  return s === 'ficha' ? `/(tabs)/caballos/${horseId}` : `/(tabs)/caballos/${horseId}/${s}`;
}

/**
 * Cabecera de la ficha del caballo (SPEC "Nativo"): foto a sangre con degradé,
 * botón atrás de vidrio, acciones de vidrio a la derecha, chip de estado,
 * nombre 34/700 en blanco, dato en blanco 85 % y botón "Fotos".
 * Debajo, el control segmentado Ficha · Historial · Sanidad · Rutina · Finanzas.
 *
 * La usan las cinco pantallas de la ficha: el segmentado reemplaza la pantalla
 * (sin animación) por la hermana, así cada sección conserva su código y datos.
 */
export function HorseHero({
  horse, subtitle, status, actions, onFotos, seccion,
}: {
  horse: Pick<Horse, 'id' | 'name' | 'image_url' | 'puede_ver_finanzas'>;
  /** "Macho · 8 años · Tordillo". */
  subtitle?: string;
  /** Chip de estado arriba del nombre. */
  status?: { label: string; tone: 'ok' | 'danger' | 'warn' | 'none' } | null;
  /** Botones de vidrio arriba a la derecha (editar, menú "…"). */
  actions?: ReactNode;
  onFotos?: () => void;
  /** Sección activa: muestra el segmentado. Sin esto, solo la foto. */
  seccion?: SeccionCaballo;
}) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { c } = useTheme();
  const { user } = useAuth();
  const secciones = seccionesDelRol(user?.role, horse);

  const volver = useVolver(Routes.tabsCaballos);

  const irA = (s: SeccionCaballo) => {
    if (s === seccion) return;
    router.replace(rutaSeccion(horse.id, s) as never);
  };

  return (
    <View>
      <View style={[st.hero, { height: HERO_ALTO }]}>
        {horse.image_url
          ? <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} accessibilityLabel={`Foto de ${horse.name}`} />
          : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={st.initial}>{horse.name?.[0]?.toUpperCase() ?? '?'}</Text>
            </View>
          )}
        <LinearGradient colors={['rgba(0,0,0,0.28)', 'transparent']} style={[st.topScrim, { height: insets.top + 80 }]} />
        <LinearGradient colors={[...photoScrim]} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0.4 }} end={{ x: 0, y: 1 }} />

        <View style={[st.topBar, { top: insets.top + 6 }]}>
          <GlassButton onPress={volver} accessibilityLabel="Volver" onPhoto>
            <ChevronLeft size={24} color="#000" strokeWidth={2.4} />
          </GlassButton>
          <View style={st.actions}>{actions}</View>
        </View>

        <View style={st.bottom}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {status ? <PhotoChip label={status.label} tone={status.tone} style={{ marginBottom: 8 }} /> : null}
            <Text style={st.name} numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header">{horse.name}</Text>
            {subtitle ? <Text style={st.sub} numberOfLines={1}>{subtitle}</Text> : null}
          </View>
          {onFotos ? (
            <Pressable
              onPress={() => { haptic.light(); onFotos(); }}
              style={st.fotos}
              accessibilityRole="button"
              accessibilityLabel="Ver fotos"
            >
              <ImageIcon size={16} color="#fff" strokeWidth={2.2} />
              <Text style={st.fotosText}>Fotos</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {seccion && secciones.length > 1 ? (
        <Segmented
          style={st.seg}
          options={secciones.map((s) => ({ value: s, label: etiquetaSeccion(s, user?.role) }))}
          value={seccion}
          onChange={irA}
        />
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden', backgroundColor: '#000' },
  topScrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  initial: { color: '#fff', fontSize: 96, fontWeight: '700' },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  bottom: { position: 'absolute', left: 20, right: 16, bottom: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  name: { color: '#fff', fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.9 },
  sub: { color: 'rgba(255,255,255,0.85)', fontSize: 15, lineHeight: 20, fontWeight: '500', marginTop: 2 },
  fotos: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: 'rgba(60,40,30,0.55)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
  fotosText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  seg: { marginHorizontal: 16, marginTop: 16 },
});
