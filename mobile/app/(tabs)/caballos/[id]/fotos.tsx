import { useState, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, FlatList, Linking } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ShieldCheck, Images } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useHorse } from '../../../../hooks/use-horses';
import { useEventsByHorse } from '../../../../hooks/use-events';
import { ActionSheet } from '../../../../components/ActionSheet';
import { useActivityPhotos, useUploadActivityPhoto, PHOTO_FILTERS, type ActivityPhoto } from '../../../../hooks/use-activity-photos';
import { haptic } from '../../../../lib/haptics';
import { useToast } from '../../../../components/Toast';
import { fechaHumana, hora } from '../../../../lib/fechas';
import { esFechaReal } from '../../../../components/caballo/fechas';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { useAuth } from '../../../../lib/auth';
import { photoScrim } from '../../../../styles/tokens';
import { usePieConBarra } from '../../../../lib/barra';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { Segmented, ios, ui } from '../../../../components/ui';
import { PressableScale } from '../../../../components/PressableScale';
import { AppImage } from '../../../../components/AppImage';
import { EmptyState } from '../../../../components/EmptyState';
import { ErrorState } from '../../../../components/ErrorState';
import { Skeleton } from '../../../../components/Skeleton';

/* ─── El álbum es una lista virtualizada ───
   Antes la grilla vivía dentro de un ScrollView y se montaban TODAS las fotos
   de una tanda juntas: por foto un Animated.View con entrada, un
   PressableScale, un AppImage remoto y un LinearGradient. Con 50 fotos eso es
   brutal, y la paginación de a 12 era un parche.

   Ahora la grilla es una FlatList: mantiene el mismo diseño (dos columnas
   agrupadas por día) aplanando el contenido en filas — o un rótulo de día, o
   una fila de hasta dos fotos — y así la virtualización solo monta lo que se
   ve. El `Ver más` deja de hacer falta: la lista pagina sola al scrollear. */
type ItemAlbum =
  | { tipo: 'dia'; key: string; label: string }
  | { tipo: 'fila'; key: string; fotos: ActivityPhoto[]; ultimaDelDia: boolean };

/** Cuántas fotos entran por fila de la grilla (dos columnas al 48%). */
const POR_FILA = 2;

export default function FotosScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const pie = usePieConBarra();
  const { c } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const s = useMemo(() => makeStyles(c), [c]);

  const { data: horse, isLoading, isError, refetch } = useHorse(id);
  const { data: fotosSueltas } = useActivityPhotos(id);
  const { data: eventos } = useEventsByHorse(id);
  const uploadActivityPhoto = useUploadActivityPhoto(id);
  const [elegirOrigen, setElegirOrigen] = useState(false);
  // Jinete y peón no ven lo sanitario: ni el filtro "Salud" ni las fotos de
  // eventos de salud (el servidor ya no se las manda; esto cubre uno anterior).
  const deCampo = user?.role === 'jinete' || user?.role === 'peon';
  const filtros = useMemo(() => PHOTO_FILTERS.filter((f) => !deCampo || f.key !== 'salud'), [deCampo]);

  /**
   * El álbum junta TODAS las fotos del caballo: las sacadas o subidas acá, las
   * adjuntas a un evento (salud, entrenamiento, gasto…) y la foto de perfil.
   * Antes solo mostraba las primeras: quien cargaba fotos en una nota de salud
   * o la foto del alta no las encontraba en ningún lado.
   */
  const activityPhotos = useMemo<ActivityPhoto[]>(() => {
    const deEventos: ActivityPhoto[] = (eventos ?? [])
      .filter((ev) => !deCampo || ev.type !== 'salud')
      .flatMap((ev) => (ev.photos ?? [])
      .filter((f) => f.file_type === 'image')
      .map((f) => ({
        id: `ev-${f.id}`,
        url: f.url,
        activity_type: ev.type === 'salud' ? 'veterinario' : ev.type === 'entrenamiento' ? 'entrenamiento' : 'otro',
        caption: ev.description ?? null,
        taken_at: f.created_at,
        photographer: ev.author ? { id: ev.author.id, name: ev.author.name } : undefined,
      })));
    const perfil: ActivityPhoto[] = horse?.image_url
      ? [{ id: 'perfil', url: horse.image_url, activity_type: 'otro', caption: 'Foto de perfil', taken_at: horse.created_at }]
      : [];
    const sueltas = (fotosSueltas ?? []).filter((f) => !deCampo || f.activity_type !== 'veterinario');
    return [...sueltas, ...deEventos, ...perfil]
      .sort((a, b) => (b.taken_at ?? '').localeCompare(a.taken_at ?? ''));
  }, [fotosSueltas, eventos, horse?.image_url, horse?.created_at, deCampo]);
  // El filtro guarda la CLAVE del chip (todas/trabajo/salud/potrero), que
  // agrupa varios tipos guardados; no es un `activity_type` del backend.
  const [filtro, setFiltro] = useState('todas');

  const fotosFiltradas = useMemo(() => {
    const tipos = filtros.find((f) => f.key === filtro)?.tipos ?? null;
    return (activityPhotos ?? []).filter((p) => !tipos || tipos.includes(p.activity_type));
  }, [activityPhotos, filtro, filtros]);

  /** Las fotos se agrupan por día ("Hoy", "Ayer", "vie 5 sep"): así se lee un
   *  diario. El grupo se aplana en rótulo + filas de a dos para que la lista
   *  pueda virtualizar sin perder el agrupado ni el ancho de columna. */
  const items = useMemo(() => {
    const out: ItemAlbum[] = [];
    let labelActual: string | null = null;
    let fila: ActivityPhoto[] = [];

    const cerrarFila = () => {
      if (!fila.length) return;
      out.push({ tipo: 'fila', key: `f-${fila[0].id}`, fotos: fila, ultimaDelDia: false });
      fila = [];
    };

    fotosFiltradas.forEach((p) => {
      const label = (esFechaReal(p.taken_at) && fechaHumana(p.taken_at)) || 'Sin fecha';
      if (label !== labelActual) {
        cerrarFila();
        labelActual = label;
        out.push({ tipo: 'dia', key: `d-${label}-${p.id}`, label });
      }
      fila.push(p);
      if (fila.length === POR_FILA) cerrarFila();
    });
    cerrarFila();
    // La última fila de cada día no lleva margen abajo: ese aire ya lo pone el
    // rótulo del día siguiente, igual que cuando la grilla era un solo wrap.
    out.forEach((it, i) => {
      if (it.tipo === 'fila') it.ultimaDelDia = out[i + 1]?.tipo !== 'fila';
    });
    return out;
  }, [fotosFiltradas]);

  const subir = async (uris: string[]) => {
    let fallidas = 0;
    for (const uri of uris) {
      try {
        // La foto entra como "otro" (valor por defecto del backend): el chip
        // activo agrupa varios tipos y no sirve para decidir.
        await uploadActivityPhoto.mutateAsync({ uri, activity_type: 'otro' });
      } catch {
        fallidas += 1;
      }
    }
    if (fallidas === 0) {
      haptic.success();
      toast.success(uris.length === 1 ? 'Foto agregada' : `${uris.length} fotos agregadas`);
    } else {
      haptic.error();
      toast.error(fallidas === uris.length ? 'No se pudo subir. Probá de nuevo.' : `No se pudieron subir ${fallidas} de ${uris.length}.`);
    }
  };

  const sacarFoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') { toast.error('Necesitamos acceso a la cámara.'); return; }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    if (result.canceled || !result.assets[0]) return;
    await subir([result.assets[0].uri]);
  };

  const elegirDeGaleria = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') { toast.error('Necesitamos acceso a tu galería.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.8,
      // HEIC → JPEG: el backend solo acepta jpeg/png/webp.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (result.canceled || !result.assets.length) return;
    await subir(result.assets.map((a) => a.uri));
  };

  const agregarFoto = () => { haptic.light(); setElegirOrigen(true); };

  const header = (
    <ScreenHeader
      title="Fotos"
      right={horse ? (
        <HeaderButton
          label={uploadActivityPhoto.isPending ? 'Subiendo…' : 'Agregar'}
          icon={Camera}
          disabled={uploadActivityPhoto.isPending}
          onPress={agregarFoto}
        />
      ) : undefined}
    />
  );

  if (isError && !horse) {
    return (
      <View style={s.root}>
        {header}
        <ErrorState onRetry={refetch} />
      </View>
    );
  }

  if (isLoading || !horse) {
    return (
      <ScrollView style={s.root} contentInsetAdjustmentBehavior="automatic" scrollEnabled={false}>
        {header}
        <View style={{ paddingHorizontal: ui.inset, paddingTop: 12 }}>
          <Skeleton height={36} borderRadius={999} />
        </View>
        <View style={[s.grilla, { marginTop: 24 }]}>
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} width="48%" height={168} borderRadius={ui.groupRadius} />)}
        </View>
      </ScrollView>
    );
  }

  const totalFotos = activityPhotos?.length ?? 0;

  return (
    <View style={s.root}>
      {header}
      <FlatList
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        data={items}
        keyExtractor={(it) => it.key}
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: ui.inset, paddingTop: 8, paddingBottom: 4 }}>
            <Segmented
              options={filtros.map((f) => ({ value: f.key, label: f.label }))}
              value={filtro}
              onChange={setFiltro}
            />
            {totalFotos > 0 ? (
              <Text style={[ios.footnote, { color: c.textMuted, marginTop: 10, paddingHorizontal: 4 }]}>
                {horse.name} · {totalFotos} {totalFotos === 1 ? 'foto con sello' : 'fotos con sello'}
              </Text>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          if (item.tipo === 'dia') return <Text style={[ios.subhead, s.diaLabel]}>{item.label}</Text>;
          return (
            // Sin animación de entrada por foto: la lista recicla celdas.
            <View style={[s.grilla, !item.ultimaDelDia && s.grillaFila]}>
              {item.fotos.map((p) => {
                const autor = p.photographer?.name;
                const horaFoto = esFechaReal(p.taken_at) ? hora(p.taken_at) : '';
                return (
                  <View key={p.id} style={s.celda}>
                    <PressableScale
                      scaleTo={0.97}
                      style={s.foto}
                      onPress={() => { haptic.light(); Linking.openURL(p.url); }}
                      accessibilityRole="button"
                      accessibilityLabel={`Ver foto${autor ? ` de ${autor}` : ''}`}
                    >
                      <AppImage source={{ uri: p.url }} style={s.fotoImg} />
                      {(autor || horaFoto) && (
                        <LinearGradient colors={[...photoScrim]} style={s.sello}>
                          {!!autor && <Text style={s.selloAutor} numberOfLines={1}>{autor}</Text>}
                          {!!horaFoto && <Text style={s.selloHora}>{horaFoto}</Text>}
                        </LinearGradient>
                      )}
                    </PressableScale>
                  </View>
                );
              })}
            </View>
          );
        }}
        ListEmptyComponent={
          <View style={{ paddingHorizontal: ui.inset, paddingTop: 32 }}>
            <EmptyState
              icon={Images}
              title={filtro === 'todas' ? 'Sin fotos' : 'Nada en este filtro'}
              message="Cada foto guarda quién la sacó y cuándo."
              actionLabel={filtro === 'todas' ? 'Agregar fotos' : undefined}
              onAction={filtro === 'todas' ? agregarFoto : undefined}
            />
          </View>
        }
        ListFooterComponent={
          items.length ? (
            <View style={s.nota}>
              <ShieldCheck size={15} color={c.textMuted} strokeWidth={2} />
              <Text style={[ios.footnote, { color: c.textMuted }]}>Cada foto guarda quién la sacó y cuándo.</Text>
            </View>
          ) : null
        }
      />
      <ActionSheet
        visible={elegirOrigen}
        onClose={() => setElegirOrigen(false)}
        title="Agregar fotos"
        acciones={[
          { label: 'Sacar foto', onPress: sacarFoto },
          { label: 'Elegir de la galería', onPress: elegirDeGaleria },
        ]}
      />
    </View>
  );
}

const makeStyles = (c: ThemeColors) => StyleSheet.create({
  root: { flex: 1, backgroundColor: c.bg },
  diaLabel: { fontWeight: '600', color: c.text, paddingHorizontal: 20, marginBottom: 8, marginTop: 20 },
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: ui.inset },
  grillaFila: { marginBottom: 12 },
  celda: { width: '48%' },
  foto: { borderRadius: ui.groupRadius, overflow: 'hidden', height: 168, backgroundColor: c.surfaceAlt },
  fotoImg: { width: '100%', height: '100%' },
  sello: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 28, paddingHorizontal: 14, paddingBottom: 12 },
  // Sobre la foto: blanco fijo.
  selloAutor: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: '#fff' },
  selloHora: { fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.85)', fontVariant: ['tabular-nums'] },
  nota: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20, paddingHorizontal: ui.inset },
});
