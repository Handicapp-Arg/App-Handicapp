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
import { GlassButton, PhotoChip } from '../ui';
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
 * Cabecera de la ficha del caballo: foto a sangre con degradé, botón atrás de
 * vidrio, acciones de vidrio a la derecha, chip de estado, el nombre en
 * Archivo grande, los datos clave en una línea ("Macho · 8 años · Tordillo"),
 * debajo dónde está en el campo si se cargó, y el botón "Fotos".
 * Debajo, las pestañas Ficha · Historial · Sanidad · Rutina · Finanzas, con la
 * elegida en marrón claro.
 *
 * La usan las cinco pantallas de la ficha: la pestaña reemplaza la pantalla
 * (sin animación) por la hermana, así cada sección conserva su código y datos.
 */
export function HorseHero({
  horse, subtitle, detalle, status, actions, onFotos, seccion,
}: {
  horse: Pick<Horse, 'id' | 'name' | 'image_url' | 'puede_ver_finanzas'>;
  /** "Macho · 8 años · Tordillo". */
  subtitle?: string;
  /** Segunda línea, más tenue: "N.º 214 · Campo La Loma · Lote 3". */
  detalle?: string;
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
          // Sin fundido: cada pestaña (Ficha, Sanidad…) vuelve a montar la cabecera
          // y la foto ya está en caché (la bajó la tarjeta de la lista). Con
          // fundido, cada cambio de pestaña "parpadeaba" desde negro.
          ? <AppImage source={{ uri: horse.image_url }} style={StyleSheet.absoluteFill} transition={0} accessibilityLabel={`Foto de ${horse.name}`} />
          : (
            // Sin foto: grafito fijo (como una foto, no sigue el tema) y la inicial de marca de agua.
            <View style={[StyleSheet.absoluteFill, st.sinFoto]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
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
            <Text style={st.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityRole="header">{horse.name}</Text>
            {subtitle ? <Text style={st.sub} numberOfLines={1}>{subtitle}</Text> : null}
            {detalle ? <Text style={st.detalle} numberOfLines={1}>{detalle}</Text> : null}
          </View>
          {onFotos ? (
            <Pressable
              onPress={() => { haptic.light(); onFotos(); }}
              style={st.fotos}
              hitSlop={6}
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
        <View style={[st.seg, { backgroundColor: c.surfaceAlt }]} accessibilityRole="tablist">
          {secciones.map((s) => {
            const sel = s === seccion;
            const label = etiquetaSeccion(s, user?.role);
            return (
              <Pressable
                key={s}
                style={[st.segItem, sel ? { backgroundColor: c.sel } : null]}
                // La pista mide 36: el margen de toque la lleva a 44.
                hitSlop={{ top: 4, bottom: 4 }}
                onPress={() => { if (!sel) { haptic.selection(); irA(s); } }}
                accessibilityRole="tab"
                accessibilityState={{ selected: sel }}
                accessibilityLabel={label}
              >
                <Text
                  style={[st.segText, { color: sel ? c.onSel : c.text, fontWeight: sel ? '700' : '500' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const st = StyleSheet.create({
  hero: { width: '100%', overflow: 'hidden', backgroundColor: '#000' },
  topScrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  sinFoto: { backgroundColor: '#1C1C1E', alignItems: 'center', justifyContent: 'center' },
  initial: { fontFamily: 'Archivo_800ExtraBold', color: 'rgba(255,255,255,0.12)', fontSize: 220, lineHeight: 230 },
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: 10 },
  bottom: { position: 'absolute', left: 20, right: 16, bottom: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  name: { fontFamily: 'Archivo_800ExtraBold', color: '#fff', fontSize: 40, lineHeight: 46, letterSpacing: -1.4 },
  sub: { color: 'rgba(255,255,255,0.9)', fontSize: 15, lineHeight: 20, fontWeight: '600', marginTop: 2 },
  detalle: { color: 'rgba(255,255,255,0.7)', fontSize: 13, lineHeight: 18, fontWeight: '500', marginTop: 2, fontVariant: ['tabular-nums'] },
  fotos: {
    flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
  fotosText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  // Misma medida que el esqueleto de `EstadosFicha` (36 de alto, margen 16): no salta al cargar.
  seg: { flexDirection: 'row', height: 36, borderRadius: 999, padding: 2, marginHorizontal: 16, marginTop: 16 },
  segItem: { flex: 1, height: 32, borderRadius: 999, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  segText: { fontSize: 14, letterSpacing: -0.1 },
});
