import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TextInput, StyleSheet, Linking, ActivityIndicator, Keyboard } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { BlurView } from 'expo-blur';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import Animated, {
  FadeIn, useAnimatedStyle, useSharedValue, withRepeat, withTiming,
} from 'react-native-reanimated';
import { X, QrCode, ScanLine, Lightbulb, ChevronRight, Hash } from 'lucide-react-native';

import { haptic } from '../lib/haptics';
import { Routes, nav } from '../lib/routes';
import { useVolver } from '../lib/volver';
import { getItemAsync, setItemAsync } from '../lib/secure-storage';
import { AUTH_DARK } from '../components/auth-dark';
import { PressableScale } from '../components/PressableScale';
import { space, radius, touch } from '../styles/tokens';
import { ios } from '../components/ui/type';
import { duration, easing } from '../styles/motion';
import api from '../lib/api';
import { useAuth } from '../lib/auth';
import { useHorses } from '../hooks/use-horses';
import { buscarPorNumero, etiquetaNumero } from '../components/campo/campo-util';
import { pedirCarga } from '../components/campo/carga-pendiente';
import { FotoCaballo } from '../components/campo/piezas';

// El QR de cada caballo apunta a la web pública: https://app.handicapp.com.ar/caballo/{public_token}
// Acá extraemos el token y navegamos a la ficha del caballo dentro de la app.
const TOKEN_FROM_URL = /\/caballo\/([a-zA-Z0-9_-]+)\/?$/;

function extraerToken(data: string): string | null {
  const match = data.match(TOKEN_FROM_URL);
  return match ? match[1] : null;
}

/** El último caballo escaneado sobrevive al cierre de la app: volver a entrar
 *  al escáner casi siempre es para volver al mismo caballo. */
const ULTIMO_KEY = 'escaner-ultimo-caballo';
type Ultimo = { id: string; name: string; image_url?: string | null };

const LADO = 248;        // lado del cuadro de mira
const ESQUINA = 46;      // largo del brazo de cada esquina
const RECORRIDO = 210;   // cuánto viaja la línea de barrido dentro del cuadro

/**
 * El escáner no sigue el tema claro/oscuro: es una pantalla de cámara y vive
 * siempre oscura, como la Cámara de iOS. Por eso los colores salen de
 * `AUTH_DARK` (paleta oscura del sistema) y no de `useTheme()`: sobre la imagen
 * de la cámara, el verde profundo de día no se ve.
 */
const VIDRIO = 'rgba(255,255,255,0.16)';   // botón de vidrio sobre la cámara
const PANEL = 'rgba(30,30,32,0.72)';       // panel inferior sobre la cámara

export default function EscanearScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [permission, requestPermission] = useCameraPermissions();
  const [error, setError] = useState('');
  const [linterna, setLinterna] = useState(false);
  const [ultimo, setUltimo] = useState<Ultimo | null>(null);
  const procesadoRef = useRef(false);
  const [resolviendo, setResolviendo] = useState(false);

  // "Ingresar número": busca entre los caballos que el usuario ya ve.
  const { user } = useAuth();
  const { data: horses } = useHorses();
  const [modoNumero, setModoNumero] = useState(false);
  const [numero, setNumero] = useState('');
  const [sinNumero, setSinNumero] = useState(false);
  const hallados = useMemo(() => {
    const r = buscarPorNumero(horses ?? [], numero);
    return (r.exactos.length ? r.exactos : r.parecidos).slice(0, 4);
  }, [horses, numero]);

  // Barrido continuo de arriba a abajo. `true` en el reverse hace que baje y
  // suba con la misma curva, sin el salto que deja reiniciar la animación.
  const barrido = useSharedValue(0);
  useEffect(() => {
    barrido.value = withRepeat(
      withTiming(1, { duration: 2600, easing: easing.inOutCirc }),
      -1,
      true,
    );
  }, []);
  const lineaStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: barrido.value * RECORRIDO }],
  }));

  useEffect(() => {
    getItemAsync(ULTIMO_KEY)
      .then((v) => { if (v) setUltimo(JSON.parse(v) as Ultimo); })
      .catch(() => {});
  }, []);

  // Al volver a enfocar la pantalla (ej. después de un QR inválido) rehabilitamos el escaneo.
  useFocusEffect(
    useCallback(() => {
      procesadoRef.current = false;
      setError('');
    }, [])
  );

  const volver = useVolver(Routes.tabsCaballos);
  const cerrar = () => { haptic.light(); volver(); };

  /**
   * Adónde lleva un caballo encontrado (por QR, por número o "el último"):
   * - Peón, con un caballo suyo: su carga rápida de la rutina, sobre su lista.
   * - Jinete, con un caballo suyo: la carga del entrenamiento.
   * - El resto (y un caballo ajeno): la ficha, como siempre.
   */
  const abrirCaballo = (horseId: string) => {
    const esMio = (horses ?? []).some((h) => h.id === horseId);
    if (esMio && user?.role === 'peon') {
      pedirCarga(horseId);
      volver();
    } else if (esMio && user?.role === 'jinete') {
      nav.replace(router, `/nuevo-entrenamiento?horse_id=${horseId}`);
    } else {
      nav.replace(router, Routes.caballo(horseId));
    }
  };

  const recordar = (id: string, name: string, image_url?: string | null) => {
    void setItemAsync(ULTIMO_KEY, JSON.stringify({ id, name, image_url: image_url ?? null })).catch(() => {});
  };

  const abrirNumero = () => {
    haptic.light();
    procesadoRef.current = true;   // con el teclado abierto no se leen QR
    setError('');
    setNumero('');
    setSinNumero(false);
    setModoNumero(true);
  };

  const cerrarNumero = () => {
    haptic.light();
    Keyboard.dismiss();
    setModoNumero(false);
    procesadoRef.current = false;
  };

  const elegirHallado = (h: { id: string; name: string; image_url?: string | null }) => {
    haptic.success();
    Keyboard.dismiss();
    recordar(h.id, h.name, h.image_url);
    abrirCaballo(h.id);
  };

  /** "Abrir": si hay uno solo, entra directo; si hay varios, se elige de la lista. */
  const confirmarNumero = () => {
    if (hallados.length === 1) { elegirHallado(hallados[0]); return; }
    if (!hallados.length) { haptic.error(); setSinNumero(true); }
  };

  const handleBarcodeScanned = async (result: BarcodeScanningResult) => {
    if (procesadoRef.current) return;

    const token = extraerToken(result.data);
    if (!token) {
      procesadoRef.current = true;
      haptic.error();
      setError('Ese código QR no pertenece a HandicApp');
      return;
    }

    procesadoRef.current = true;
    haptic.success();
    setError('');

    // El QR lleva el `public_token`, pero la ficha se abre por el id interno.
    // El endpoint público traduce uno en otro y no necesita sesión, así que
    // también sirve para un caballo de otra organización.
    setResolviendo(true);
    try {
      const { data } = await api.get(`/horses/public/${token}`);
      const horse = data?.horse ?? data;
      const horseId = horse?.id;
      if (!horseId) throw new Error('sin id');
      if (horse?.name) recordar(horseId, horse.name, horse.image_url);
      abrirCaballo(horseId);
    } catch {
      haptic.error();
      setError('No encontramos ese caballo. Puede que el código ya no sea válido.');
    } finally {
      setResolviendo(false);
    }
  };

  const reintentar = () => {
    haptic.light();
    procesadoRef.current = false;
    setError('');
    setResolviendo(false);
  };

  const alternarLinterna = () => { haptic.selection(); setLinterna((v) => !v); };

  const abrirUltimo = () => {
    if (!ultimo) return;
    haptic.light();
    abrirCaballo(ultimo.id);
  };

  const concedido = !!permission?.granted;
  // Primera vez: se pide el permiso de una (el cartel de iOS ya explica para
  // qué); la pantalla propia queda solo para "denegado" o si el usuario cerró
  // el cartel. Mientras se consulta el estado no se muestra nada (sin parpadeo).
  const pedido = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || pedido.current) return;
    if (permission.status === 'undetermined' && permission.canAskAgain) {
      pedido.current = true;
      void requestPermission();
    }
  }, [permission, requestPermission]);
  const consultando = !permission || (!permission.granted && permission.status === 'undetermined' && !pedido.current);

  return (
    <View style={s.root}>
      <StatusBar style="light" />

      {concedido && !modoNumero && (
        <CameraView
          style={StyleSheet.absoluteFillObject}
          facing="back"
          enableTorch={linterna}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleBarcodeScanned}
        />
      )}

      {/* Velo: baja el contraste de la imagen para que el cuadro y los textos
          se lean sobre cualquier fondo que esté mirando la cámara. */}
      <View style={s.velo} pointerEvents="none" />

      <View style={[s.barra, { paddingTop: insets.top + space[3] }]} pointerEvents="box-none">
        <PressableScale
          style={s.botonVidrio}
          onPress={cerrar}
          accessibilityRole="button"
          accessibilityLabel="Cerrar el escáner"
        >
          <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />
          <X size={20} color={AUTH_DARK.text} strokeWidth={2.1} />
        </PressableScale>

        {concedido && !modoNumero && (
          <PressableScale
            style={[s.botonVidrio, linterna && s.botonVidrioOn]}
            onPress={alternarLinterna}
            accessibilityRole="button"
            accessibilityLabel={linterna ? 'Apagar la luz' : 'Encender la luz'}
            accessibilityState={{ selected: linterna }}
          >
            {!linterna && <BlurView intensity={28} tint="dark" style={StyleSheet.absoluteFill} />}
            <Lightbulb size={20} color={linterna ? AUTH_DARK.bg : AUTH_DARK.text} strokeWidth={1.9} />
          </PressableScale>
        )}
      </View>

      {modoNumero ? (
        <View style={s.numeroCaja}>
          <Text style={s.numeroTitulo} accessibilityRole="header">Número del caballo</Text>
          <TextInput
            value={numero}
            onChangeText={(t) => { setNumero(t); setSinNumero(false); }}
            placeholder="0"
            placeholderTextColor={AUTH_DARK.textFaint}
            keyboardType="number-pad"
            keyboardAppearance="dark"
            autoFocus
            maxLength={12}
            selectionColor={AUTH_DARK.brand}
            style={s.numeroInput}
            accessibilityLabel="Número del caballo"
            onSubmitEditing={confirmarNumero}
          />

          {hallados.map((h) => (
            <PressableScale
              key={h.id}
              scaleTo={0.97}
              style={s.hallado}
              onPress={() => elegirHallado(h)}
              accessibilityRole="button"
              accessibilityLabel={`Abrir ${h.name}, ${etiquetaNumero(h) ?? ''}`}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={s.halladoNombre} numberOfLines={1}>{h.name}</Text>
                <Text style={s.ultimoEtiqueta} numberOfLines={1}>{etiquetaNumero(h)}</Text>
              </View>
              <ChevronRight size={22} color={AUTH_DARK.textMuted} strokeWidth={2.6} />
            </PressableScale>
          ))}

          {numero.trim() && !hallados.length ? (
            <Text style={sinNumero ? s.mensajeError : s.mensajeSub}>Ningún caballo tuyo tiene ese número.</Text>
          ) : null}

          <PressableScale style={s.botonVidrioAncho} onPress={cerrarNumero} accessibilityRole="button" accessibilityLabel="Volver a escanear el QR">
            <QrCode size={22} color={AUTH_DARK.text} strokeWidth={2.2} />
            <Text style={s.botonVidrioTexto}>Escanear QR</Text>
          </PressableScale>
        </View>
      ) : concedido ? (
        <View style={s.centro} pointerEvents="box-none">
          <View style={s.mira}>
            <View style={[s.esquina, s.esquinaTL]} />
            <View style={[s.esquina, s.esquinaTR]} />
            <View style={[s.esquina, s.esquinaBL]} />
            <View style={[s.esquina, s.esquinaBR]} />
            <Animated.View style={[s.linea, lineaStyle]} />
          </View>

          {resolviendo ? (
            <View style={s.mensaje}>
              <ActivityIndicator color={AUTH_DARK.brand} />
              <Text style={s.mensajeTitulo}>Buscando el caballo…</Text>
            </View>
          ) : error ? (
            <View style={s.mensaje}>
              <Text style={s.mensajeError}>{error}</Text>
              <PressableScale style={s.botonClaro} onPress={reintentar} accessibilityRole="button">
                <Text style={s.botonClaroTexto}>Volver a intentar</Text>
              </PressableScale>
            </View>
          ) : (
            <View style={s.mensaje}>
              <Text style={s.mensajeTitulo}>Apuntá al QR del caballo</Text>
              <Text style={s.mensajeSub}>Se abre su ficha, aunque no sea tuyo.</Text>
            </View>
          )}

          {!resolviendo ? (
            <PressableScale
              style={s.botonVidrioAncho}
              onPress={abrirNumero}
              accessibilityRole="button"
              accessibilityLabel="Ingresar el número del caballo"
            >
              <Hash size={22} color={AUTH_DARK.text} strokeWidth={2.4} />
              <Text style={s.botonVidrioTexto}>Ingresar número</Text>
            </PressableScale>
          ) : null}
        </View>
      ) : consultando ? (
        <View style={{ flex: 1 }} />
      ) : (
        <View style={s.permiso}>
          <View style={s.permisoIcono}>
            {permission && !permission.canAskAgain
              ? <QrCode size={38} color={AUTH_DARK.text} strokeWidth={1.5} />
              : <ScanLine size={38} color={AUTH_DARK.text} strokeWidth={1.5} />}
          </View>
          <Text style={s.permisoTitulo}>
            {permission && !permission.canAskAgain ? 'Cámara desactivada' : 'Escanear un QR'}
          </Text>
          <Text style={s.permisoTexto}>
            {permission && !permission.canAskAgain
              ? 'Para leer el código de un caballo, activá el permiso de cámara en Ajustes.'
              : 'HandicApp necesita la cámara para leer el código QR de la ficha de un caballo.'}
          </Text>
          <PressableScale
            style={s.botonClaro}
            onPress={() => (permission && !permission.canAskAgain ? Linking.openSettings() : requestPermission())}
            accessibilityRole="button"
          >
            <Text style={s.botonClaroTexto}>
              {permission && !permission.canAskAgain ? 'Abrir Ajustes' : 'Permitir cámara'}
            </Text>
          </PressableScale>
          <PressableScale
            style={s.botonVidrioAncho}
            onPress={abrirNumero}
            accessibilityRole="button"
            accessibilityLabel="Ingresar el número del caballo"
          >
            <Hash size={22} color={AUTH_DARK.text} strokeWidth={2.4} />
            <Text style={s.botonVidrioTexto}>Ingresar número</Text>
          </PressableScale>
        </View>
      )}

      {concedido && ultimo && !modoNumero && (
        <Animated.View
          entering={FadeIn.duration(duration.enter).easing(easing.outQuart.factory())}
          style={[s.pie, { paddingBottom: insets.bottom + space[5] }]}
        >
          <PressableScale
            style={s.ultimo}
            onPress={abrirUltimo}
            accessibilityRole="button"
            accessibilityLabel={`Abrir la ficha de ${ultimo.name}`}
          >
            {/* Foto de caballo en cuadrado redondeado, como en toda la app. */}
            <FotoCaballo uri={ultimo.image_url} nombre={ultimo.name} size={46} style={{ flexShrink: 0 }} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={s.ultimoEtiqueta}>El último que escaneaste</Text>
              <Text style={s.ultimoNombre} numberOfLines={1}>{ultimo.name}</Text>
            </View>
            <ChevronRight size={18} color={AUTH_DARK.textMuted} strokeWidth={2.6} />
          </PressableScale>
        </Animated.View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: AUTH_DARK.bg },
  velo: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(10,10,8,0.42)' },

  barra: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
  },
  botonVidrio: {
    width: touch.min,
    height: touch.min,
    borderRadius: touch.min / 2,
    backgroundColor: VIDRIO,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  botonVidrioOn: { backgroundColor: AUTH_DARK.text },

  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[6] },

  // Botón ancho de vidrio (64 de alto): "Ingresar número" / "Escanear QR".
  botonVidrioAncho: {
    height: 64, minWidth: 248, paddingHorizontal: space[6], borderRadius: 22,
    backgroundColor: VIDRIO, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[3],
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.35)',
  },
  botonVidrioTexto: { ...ios.title3, color: AUTH_DARK.text },

  // "Ingresar número": arriba, para que el teclado no lo tape.
  numeroCaja: { flex: 1, alignItems: 'stretch', paddingHorizontal: space[5], paddingTop: space[6], gap: space[3] },
  numeroTitulo: { ...ios.title2, color: AUTH_DARK.text, textAlign: 'center' },
  numeroInput: {
    height: 84, borderRadius: 22, backgroundColor: VIDRIO, color: AUTH_DARK.text,
    fontSize: 44, fontWeight: '700', textAlign: 'center', paddingVertical: 0, fontVariant: ['tabular-nums'],
  },
  hallado: {
    minHeight: 72, borderRadius: 22, backgroundColor: PANEL, flexDirection: 'row', alignItems: 'center',
    gap: space[3], paddingHorizontal: space[5], paddingVertical: space[3],
  },
  halladoNombre: { ...ios.title2, color: AUTH_DARK.text },

  mira: { width: LADO, height: LADO },
  esquina: { position: 'absolute', width: ESQUINA, height: ESQUINA, borderColor: AUTH_DARK.brand },
  esquinaTL: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: radius.card },
  esquinaTR: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: radius.card },
  esquinaBL: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: radius.card },
  esquinaBR: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: radius.card },
  linea: {
    position: 'absolute',
    top: space[5],
    left: space[3] + 2,
    right: space[3] + 2,
    height: 2,
    backgroundColor: AUTH_DARK.brand,
    shadowColor: AUTH_DARK.brand,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
  },

  mensaje: { alignItems: 'center', gap: space[2], paddingHorizontal: space[10] },
  mensajeTitulo: { ...ios.headline, color: AUTH_DARK.text, textAlign: 'center' },
  mensajeSub: { ...ios.subhead, color: AUTH_DARK.textMuted, textAlign: 'center' },
  mensajeError: { ...ios.headline, color: AUTH_DARK.danger, textAlign: 'center' },

  botonClaro: {
    marginTop: space[3],
    height: 52,
    paddingHorizontal: space[8],
    borderRadius: 999,
    backgroundColor: AUTH_DARK.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botonClaroTexto: { ...ios.headline, color: AUTH_DARK.bg },

  permiso: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6], gap: space[3] },
  permisoIcono: {
    width: 76, height: 76, borderRadius: 20,
    backgroundColor: VIDRIO, alignItems: 'center', justifyContent: 'center', marginBottom: space[2],
  },
  permisoTitulo: { ...ios.title2, color: AUTH_DARK.text, textAlign: 'center' },
  permisoTexto: { ...ios.body, color: AUTH_DARK.textMuted, textAlign: 'center' },

  pie: { paddingHorizontal: space[4] },
  ultimo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    backgroundColor: PANEL,
    borderRadius: 26,
    padding: space[3] + 2,
    overflow: 'hidden',
  },
  ultimoEtiqueta: { ...ios.footnote, color: AUTH_DARK.textMuted },
  ultimoNombre: { ...ios.headline, color: AUTH_DARK.text, marginTop: 1 },
});
