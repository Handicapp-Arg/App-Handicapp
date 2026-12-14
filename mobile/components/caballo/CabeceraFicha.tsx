import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Platform, Alert, ActionSheetIOS, Share } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import QRCode from 'react-native-qrcode-svg';
import {
  Pencil, MoreHorizontal, ArrowLeftRight, Share as ShareIcon, QrCode, Camera,
  DollarSign, CalendarPlus, Trash2, Copy,
} from 'lucide-react-native';

import type { Horse } from '../../../packages/shared/src';
import { useDeleteHorse, useUploadHorseImage, labelSexo } from '../../hooks/use-horses';
import { useMedicalRecords, resolverLibreta, resumenLibreta, type ResumenSanitario } from '../../hooks/use-medical';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { Routes, nav } from '../../lib/routes';
import { textoEdad } from '../../lib/fechas';
import { colors } from '../../lib/colors';
import { useToast } from '../Toast';
import { ActionSheet, type Accion } from '../ActionSheet';
import { BottomSheet } from '../BottomSheet';
import { Button, GlassButton, ios } from '../ui';
import { HorseHero, rutaSeccion, seccionesDelRol, type SeccionCaballo } from './HorseHero';
import { HojaTransferir } from './HojasEquipo';
import { veFinanzasDelCaballo } from './permisos';
import { esFechaReal } from './fechas';

// Base URL del enlace público (QR). Configurable con EXPO_PUBLIC_APP_URL.
export const PUBLIC_BASE = process.env.EXPO_PUBLIC_APP_URL ?? 'https://app.handicapp.com.ar';

const QR_TAMANO = 200;
const QR_LOGO = 44;

const mayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "Macho · 8 años · Tordillo". */
export function subtituloCaballo(horse: Pick<Horse, 'sex' | 'birth_date' | 'color'>): string {
  // Un nacimiento nulo serializado como época 0 daba "56 años".
  const edad = esFechaReal(horse.birth_date) ? textoEdad(horse.birth_date) : null;
  return [
    labelSexo(horse.sex),
    edad,
    horse.color ? mayuscula(horse.color) : null,
  ].filter(Boolean).join(' · ');
}

/** "Campo La Loma": antepone el rótulo salvo que el dato ya lo traiga escrito. */
function conRotulo(rotulo: string, valor: string | null | undefined): string | null {
  const v = valor?.trim();
  if (!v) return null;
  return v.toLowerCase().startsWith(rotulo.toLowerCase()) ? v : `${rotulo} ${v}`;
}

/** "N.º 214 · Campo La Loma · Lote 3": solo lo que esté cargado ('' si no hay nada). */
export function ubicacionCaballo(horse: Pick<Horse, 'internal_number' | 'field_name' | 'lot_name'>): string {
  return [
    horse.internal_number ? `N.º ${horse.internal_number}` : null,
    conRotulo('Campo', horse.field_name),
    conRotulo('Lote', horse.lot_name),
  ].filter(Boolean).join(' · ');
}

type Tono = 'ok' | 'danger' | 'warn' | 'none';

/**
 * Chip de estado sanitario (el mismo criterio que el listado):
 * vencida en rojo, por vencer en naranja, falta cargar en gris, al día en verde.
 */
export function chipSanitario(h: Pick<ResumenSanitario, 'status' | 'name' | 'faltan'> | null | undefined): { label: string; tone: Tono } | null {
  if (!h) return null;
  if (h.status === 'rojo') return { label: h.name ? `${h.name} vencida` : 'Vacuna vencida', tone: 'danger' };
  if (h.status === 'amarillo') return { label: h.name ? `${h.name} por vencer` : 'Vacuna por vencer', tone: 'warn' };
  if (h.status === 'sin_datos') return { label: h.faltan === 1 ? 'Falta 1 vacuna' : `Faltan ${h.faltan} vacunas`, tone: 'none' };
  return { label: 'Al día', tone: 'ok' };
}

/**
 * Cabecera común de las secciones de la ficha (Ficha, Historial, Sanidad,
 * Finanzas): `HorseHero` con el chip sanitario, los datos clave (sexo · edad ·
 * pelaje y, si se cargó, N.º · campo · lote), el lápiz de editar y el menú
 * "…" con todas las acciones del caballo (transferir, compartir, QR, foto,
 * gasto, turno, venta, eliminar). Incluye las hojas del QR y de transferir.
 */
export function CabeceraFicha({ horse, seccion }: { horse: Horse; seccion: SeccionCaballo }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { can, user } = useAuth();
  const { c } = useTheme();
  const toast = useToast();
  const { data: medical } = useMedicalRecords(horse.id);
  const deleteHorse = useDeleteHorse();
  const uploadImage = useUploadHorseImage();

  const [menu, setMenu] = useState(false);
  const [qr, setQr] = useState(false);
  const [transferir, setTransferir] = useState(false);

  const deCampo = user?.role === 'jinete' || user?.role === 'peon';
  // Jinete y peón no ven salud: sin chip sanitario.
  const status = useMemo(
    () => (!deCampo && medical ? chipSanitario(resumenLibreta(resolverLibreta(medical))) : null),
    [medical, deCampo],
  );

  // Una sección que no es del rol (llegó por un enlace): a la primera que sí.
  const permitidas = seccionesDelRol(user?.role, horse);
  const destino = user && !permitidas.includes(seccion) ? permitidas[0] : null;
  useEffect(() => {
    if (destino) router.replace(rutaSeccion(horse.id, destino) as never);
  }, [destino, horse.id, router]);

  const base = Routes.caballo(horse.id);
  const puedeEditar = can('horses', 'update');
  const esDuenio = user?.role === 'propietario' && horse.owner_id === user.id;
  // "Agregar gasto": solo quien ve finanzas (propietario, establecimiento y admin).
  const conFinanzas = veFinanzasDelCaballo(user?.role, horse);
  const url = horse.public_token ? `${PUBLIC_BASE}/caballo/${horse.public_token}` : null;

  const compartir = async () => {
    if (!url) return;
    try {
      await Share.share({ message: `Mirá el perfil de ${horse.name} en HandicApp: ${url}`, url });
    } catch {
      // el usuario canceló
    }
  };

  const cambiarFoto = () => {
    const subir = async (origen: 'camera' | 'gallery') => {
      try {
        if (origen === 'camera') {
          const { status: st } = await ImagePicker.requestCameraPermissionsAsync();
          if (st !== 'granted') { toast.error('Necesitamos acceso a la cámara.'); return; }
          const r = await ImagePicker.launchCameraAsync({ allowsEditing: true, quality: 0.85 });
          if (r.canceled || !r.assets[0]) return;
          await uploadImage.mutateAsync({ id: horse.id, uri: r.assets[0].uri });
        } else {
          const { status: st } = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (st !== 'granted') { toast.error('Necesitamos acceso a la galería.'); return; }
          const r = await ImagePicker.launchImageLibraryAsync({ preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible, mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
          if (r.canceled || !r.assets[0]) return;
          await uploadImage.mutateAsync({ id: horse.id, uri: r.assets[0].uri });
        }
        haptic.success();
        toast.success('Foto actualizada');
      } catch {
        haptic.error();
        toast.error('No se pudo subir la foto.');
      }
    };
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Cancelar', 'Tomar foto', 'Elegir de la galería'], cancelButtonIndex: 0, tintColor: c.brand },
        (i) => { if (i === 1) subir('camera'); else if (i === 2) subir('gallery'); },
      );
    } else {
      Alert.alert('Foto del caballo', '¿De dónde sacás la foto?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Tomar foto', onPress: () => subir('camera') },
        { text: 'Elegir de la galería', onPress: () => subir('gallery') },
      ]);
    }
  };

  const eliminar = () => {
    haptic.medium();
    Alert.alert('Eliminar caballo', `¿Eliminás a ${horse.name}? No se puede deshacer.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteHorse.mutateAsync(horse.id);
            haptic.success();
            router.navigate(Routes.tabsCaballos as never);
          } catch {
            haptic.error();
            toast.error('No se pudo eliminar el caballo.');
          }
        },
      },
    ]);
  };

  const acciones: Accion[] = [
    ...(esDuenio ? [{ label: 'Transferir', Icon: ArrowLeftRight, onPress: () => setTransferir(true) }] : []),
    ...(url ? [
      { label: 'Compartir', Icon: ShareIcon, onPress: compartir },
      { label: 'Código QR', Icon: QrCode, onPress: () => setQr(true) },
    ] : []),
    ...(puedeEditar ? [{ label: 'Cambiar foto', Icon: Camera, onPress: cambiarFoto }] : []),
    ...(conFinanzas ? [{
      label: 'Agregar gasto',
      Icon: DollarSign,
      onPress: () => nav.push(router, `/nuevo-evento?horse_id=${horse.id}&tipo=gasto`),
    }] : []),
    {
      label: 'Nuevo turno',
      Icon: CalendarPlus,
      onPress: () => nav.push(router, Routes.agendaNuevoPara(horse.id)),
    },
    ...(can('horses', 'delete') ? [{ label: 'Eliminar caballo', Icon: Trash2, destructiva: true, onPress: eliminar }] : []),
  ];
  // El menú solo aparece para quien gestiona el caballo: al jinete y al peón
  // (sin permisos de edición) les queda la foto limpia, como en el render.
  const conMenu = puedeEditar || can('horses', 'delete') || esDuenio;

  return (
    <>
      <HorseHero
        horse={horse}
        subtitle={subtituloCaballo(horse)}
        detalle={ubicacionCaballo(horse) || undefined}
        status={status}
        seccion={seccion}
        onFotos={() => nav.push(router, `${base}/fotos`)}
        actions={(
          <>
            {puedeEditar ? (
              <GlassButton onPress={() => nav.push(router, Routes.caballoEditar(horse.id))} accessibilityLabel="Editar caballo" onPhoto>
                <Pencil size={19} color="#000" strokeWidth={2.4} />
              </GlassButton>
            ) : null}
            {conMenu ? (
              <GlassButton onPress={() => setMenu(true)} accessibilityLabel="Más acciones" onPhoto>
                <MoreHorizontal size={22} color="#000" strokeWidth={2.6} />
              </GlassButton>
            ) : null}
          </>
        )}
      />

      <ActionSheet visible={menu} onClose={() => setMenu(false)} acciones={acciones} />

      {esDuenio ? (
        <HojaTransferir horseId={horse.id} horseName={horse.name} visible={transferir} onClose={() => setTransferir(false)} />
      ) : null}

      <BottomSheet visible={qr} onClose={() => setQr(false)} title={horse.name}>
        <View style={{ paddingBottom: insets.bottom + 8 }}>
          <View style={st.qrWrap}>
            {/* Blanco y negro fijos: un QR lo lee una cámara, en oscuro no escanea. */}
            <View style={st.qrInner}>
              {url ? (
                <QRCode
                  value={url}
                  size={QR_TAMANO}
                  color="#000000"
                  backgroundColor={colors.white}
                  ecl="H"
                  logo={require('../../assets/isotipo.png')}
                  logoSize={QR_LOGO}
                  logoBackgroundColor={colors.white}
                  logoBorderRadius={QR_LOGO / 2}
                  logoMargin={4}
                />
              ) : null}
            </View>
          </View>
          <Text style={[ios.subhead, { color: c.textMuted, textAlign: 'center', paddingHorizontal: 24 }]}>
            Escaneá para ver el perfil público del caballo.
          </Text>
          <View style={{ gap: 10, marginTop: 18 }}>
            <Button title="Compartir" onPress={compartir} icon={<ShareIcon size={18} color={c.onBrand} strokeWidth={2.2} />} />
            <Button
              title="Copiar enlace"
              kind="gray"
              icon={<Copy size={17} color={c.text} strokeWidth={2.2} />}
              onPress={async () => {
                if (!url) return;
                await Clipboard.setStringAsync(url);
                haptic.success();
                toast.success('Enlace copiado');
              }}
            />
          </View>
        </View>
      </BottomSheet>
    </>
  );
}

const st = StyleSheet.create({
  qrWrap: { alignItems: 'center', paddingTop: 8, paddingBottom: 16 },
  qrInner: { backgroundColor: colors.white, padding: 16, borderRadius: 26 },
});
