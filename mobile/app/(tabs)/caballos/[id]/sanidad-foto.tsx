import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, ActivityIndicator, Pressable } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera, ImageIcon, ScanText, AlertTriangle, ShieldCheck, Syringe, Pill, FlaskConical, Stethoscope,
  ChevronsUpDown, RotateCcw, type LucideIcon,
} from 'lucide-react-native';

import {
  useLeerLibretaFoto, useConfirmarLibretaFoto, useEstadoIa,
  nivelConfianza, mismoCaballo, TEXTO_CONFIANZA, BYTES_MAX_FOTO,
  type FotoElegida, type LecturaLibretaFoto, type RegistroPropuesto, type NivelConfianza,
} from '../../../../hooks/use-libreta-foto';
import { MEDICAL_TYPE_LABELS, usePermisosMedicos } from '../../../../hooks/use-medical';
import { conVencimientoAutomatico } from '../../../../../packages/shared/src/sanidad';
import { useHorse } from '../../../../hooks/use-horses';
import { useAuth } from '../../../../lib/auth';
import { Routes } from '../../../../lib/routes';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { EmptyState } from '../../../../components/EmptyState';
import { ActionSheet } from '../../../../components/ActionSheet';
import { AppImage } from '../../../../components/AppImage';
import { DatePicker } from '../../../../components/DatePicker';
import { CampoFila } from '../../../../components/gestion/Campos';
import { useToast } from '../../../../components/Toast';
import { haptic } from '../../../../lib/haptics';
import { useTheme, type ThemeColors } from '../../../../lib/theme';
import { Button, IconTile, Row, Section, ios, ui } from '../../../../components/ui';
import { mensajeDelServidor } from '../../../../lib/errores';

/**
 * Libreta por foto (docs/IA-LIBRETA-FOTO.md): la persona saca una foto a la
 * libreta en papel, un certificado o un análisis de AIE; la app propone los
 * registros y acá se revisan, se corrigen o se descartan uno por uno. Nada se
 * guarda hasta tocar "Guardar".
 */

const TIPOS = ['vacuna', 'desparasitacion', 'analisis', 'tratamiento', 'sanidad'] as const;

const tileTipo = (t: string, c: ThemeColors): { color: string; Icon: LucideIcon } => {
  switch (t) {
    case 'vacuna': return { color: c.sys.pink, Icon: Syringe };
    case 'desparasitacion': return { color: c.sys.orange, Icon: Pill };
    case 'analisis': return { color: c.sys.indigo, Icon: FlaskConical };
    case 'tratamiento': return { color: c.sys.red, Icon: Stethoscope };
    default: return { color: c.sys.green, Icon: ShieldCheck };
  }
};

const colorConfianza = (n: NivelConfianza, c: ThemeColors) =>
  n === 'alta' ? c.success : n === 'media' ? c.warning : c.danger;

interface Item {
  clave: string;
  registro: RegistroPropuesto;
  confianza: number;
  avisos: string[];
  descartado: boolean;
}

type Paso = 'elegir' | 'leyendo' | 'revision';

export default function SanidadFotoScreen() {
  const rawId = useLocalSearchParams<{ id: string }>().id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const { data: horse } = useHorse(id);
  const { data: estado } = useEstadoIa();
  const leer = useLeerLibretaFoto(id);
  const confirmar = useConfirmarLibretaFoto(id);

  const [paso, setPaso] = useState<Paso>('elegir');
  const [foto, setFoto] = useState<FotoElegida | null>(null);
  const [lectura, setLectura] = useState<LecturaLibretaFoto | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [menuTipo, setMenuTipo] = useState<string | null>(null);
  const guardado = useRef(false);

  const incluidos = items.filter((i) => !i.descartado);
  const incompletos = incluidos.filter((i) => !i.registro.name.trim() || !i.registro.date);
  const puedeGuardar = incluidos.length > 0 && incompletos.length === 0 && !confirmar.isPending;
  const esVetAprobado = user?.role === 'veterinario' && user?.vet_license_status === 'approved';

  // Quien no puede cargar en el historial médico y llegó por un enlace vuelve a Sanidad.
  const permisos = usePermisosMedicos(user, horse);
  const sinPermiso = permisos.listo && !permisos.puedeCargar;
  useEffect(() => {
    if (!sinPermiso) return;
    guardado.current = true;
    router.replace(Routes.caballoSanidad(id) as never);
  }, [sinPermiso, id, router]);

  // Con propuestas sin guardar, salir pide confirmación.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as never, (e: any) => {
      if (paso !== 'revision' || incluidos.length === 0 || guardado.current) return;
      e.preventDefault();
      Alert.alert('¿Descartar la lectura?', 'No se guardó ningún registro.', [
        { text: 'Seguir revisando', style: 'cancel' },
        { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
      ]);
    });
    return unsubscribe;
  }, [navigation, paso, incluidos.length]);

  const elegir = async (origen: 'camara' | 'galeria') => {
    setError('');
    try {
      const permiso = origen === 'camara'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permiso.granted) {
        toast.error(origen === 'camara' ? 'Necesitamos acceso a la cámara.' : 'Necesitamos acceso a tus fotos.');
        return;
      }
      // Sin librería de recorte instalada, la foto se achica con la compresión
      // JPEG del propio selector (una foto de iPhone queda en ~1 MB).
      const opciones: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.45, exif: false };
      const res = origen === 'camara'
        ? await ImagePicker.launchCameraAsync(opciones)
        : await ImagePicker.launchImageLibraryAsync(opciones);
      const asset = res.canceled ? null : res.assets[0];
      if (!asset) return;
      if (asset.fileSize && asset.fileSize > BYTES_MAX_FOTO) {
        haptic.error();
        setError('La foto pesa demasiado. Sacala de nuevo un poco más lejos.');
        return;
      }
      const elegida = { uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg' };
      setFoto(elegida);
      setPaso('leyendo');
      const r = await leer.mutateAsync(elegida);
      setLectura(r);
      setItems(r.propuestas.map((p, i) => ({ clave: String(i), ...p, descartado: false })));
      setPaso('revision');
      haptic.success();
    } catch (err) {
      haptic.error();
      setPaso('elegir');
      setError(mensajeDelServidor(err, 'No pudimos leer la foto. Probá de nuevo o cargalo a mano.'));
    }
  };

  const cambiar = (clave: string, cambio: Partial<RegistroPropuesto>) =>
    setItems((prev) => prev.map((i) => (i.clave === clave
      ? { ...i, registro: conVencimientoAutomatico(i.registro, cambio) }
      : i)));
  const alternar = (clave: string) => {
    haptic.selection();
    setItems((prev) => prev.map((i) => (i.clave === clave ? { ...i, descartado: !i.descartado } : i)));
  };

  const guardar = async () => {
    if (!foto || !puedeGuardar) return;
    try {
      const registros = incluidos.map((i) => ({ ...i.registro, name: i.registro.name.trim() }));
      const r = await confirmar.mutateAsync({ foto, registros });
      guardado.current = true;
      haptic.success();
      const n = r.registros.length;
      toast.success(`${n} ${n === 1 ? 'registro cargado' : 'registros cargados'}${r.foto_guardada ? '' : ' (sin la foto)'}`);
      router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudieron guardar los registros. Probá de nuevo.'));
    }
  };

  const otraFoto = () => {
    setPaso('elegir'); setFoto(null); setLectura(null); setItems([]); setError('');
  };

  const avisoCaballo = lectura?.caballo_en_foto && horse && !mismoCaballo(lectura.caballo_en_foto, horse.name)
    ? `La foto dice "${lectura.caballo_en_foto}" y estás cargando a ${horse.name}. Revisá que sea el caballo correcto.`
    : null;
  const avisosGenerales = [avisoCaballo, ...(lectura?.avisos ?? [])].filter(Boolean) as string[];

  const itemTipo = useMemo(() => items.find((i) => i.clave === menuTipo) ?? null, [items, menuTipo]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <ScreenHeader
          title="Cargar desde foto"
          subtitle={horse?.name}
          right={paso === 'revision' && items.length > 0 ? (
            <HeaderButton
              label={confirmar.isPending ? 'Guardando…' : `Guardar${incluidos.length ? ` (${incluidos.length})` : ''}`}
              onPress={guardar}
              disabled={!puedeGuardar}
            />
          ) : undefined}
        />

        {paso === 'elegir' ? (
          <>
            <EmptyState
              icon={ScanText}
              title="Sacale una foto a la libreta"
              message="También sirve un certificado de vacuna o un análisis de AIE. Vas a revisar todo antes de guardar."
            />
            <Section
              footer={error
                ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
                : estado?.restantes_hoy != null ? `Te quedan ${estado.restantes_hoy} fotos hoy.` : undefined}
            >
              <Row
                title="Sacar foto"
                left={<IconTile color={c.sys.blue}><Camera size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
                chevron
                onPress={() => elegir('camara')}
              />
              <Row
                title="Elegir de la galería"
                left={<IconTile color={c.sys.gray}><ImageIcon size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
                chevron
                onPress={() => elegir('galeria')}
              />
            </Section>
            <Text style={[ios.footnote, st.nota, { color: c.textMuted }]}>
              La foto se envía a un servicio de inteligencia artificial para leerla. No se guarda nada hasta que confirmes.
            </Text>
          </>
        ) : null}

        {paso === 'leyendo' ? (
          <View style={st.leyendo}>
            {foto ? <AppImage source={{ uri: foto.uri }} style={[st.fotoGrande, { backgroundColor: c.surfaceAlt }]} contentFit="cover" /> : null}
            <ActivityIndicator color={c.textMuted} style={{ marginTop: 24 }} />
            <Text style={[ios.headline, { color: c.text, marginTop: 12 }]}>Leyendo la libreta…</Text>
            <Text style={[ios.subhead, { color: c.textMuted, marginTop: 4 }]}>Tarda unos segundos.</Text>
          </View>
        ) : null}

        {paso === 'revision' ? (
          <>
            <View style={st.resumen}>
              {foto ? <AppImage source={{ uri: foto.uri }} style={[st.fotoChica, { backgroundColor: c.surfaceAlt }]} /> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[ios.headline, { color: c.text }]}>
                  {items.length === 0 ? 'No encontramos registros' : `${items.length} ${items.length === 1 ? 'registro encontrado' : 'registros encontrados'}`}
                </Text>
                <Text style={[ios.subhead, { color: c.textMuted }]}>Revisá cada uno. Podés corregirlo o descartarlo.</Text>
              </View>
            </View>

            {avisosGenerales.length > 0 ? (
              <Section style={{ marginTop: 16 }}>
                {avisosGenerales.map((a) => (
                  <Row
                    key={a}
                    title={a}
                    numberOfLines={4}
                    left={<AlertTriangle size={20} color={c.warning} strokeWidth={2.2} />}
                  />
                ))}
              </Section>
            ) : null}

            {items.length === 0 ? (
              <EmptyState
                compact
                icon={ScanText}
                title="Nada para cargar"
                message="Probá con una foto más cerca y con buena luz, o cargalo a mano."
                actionLabel="Otra foto"
                onAction={otraFoto}
              />
            ) : items.map((it, n) => {
              const nivel = nivelConfianza(it.confianza);
              const tile = tileTipo(it.registro.type, c);
              const cabecera = (
                <View style={st.cabecera}>
                  <Text style={[ios.subhead, { color: c.text, fontWeight: '600' }]}>Registro {n + 1}</Text>
                  <View style={[st.punto, { backgroundColor: colorConfianza(nivel, c) }]} />
                  <Text style={[ios.subhead, { color: c.textMuted, flex: 1 }]} numberOfLines={1}>
                    {TEXTO_CONFIANZA[nivel]} · {Math.round(it.confianza * 100)}%
                  </Text>
                  <Pressable onPress={() => alternar(it.clave)} hitSlop={8} accessibilityRole="button">
                    <Text style={[ios.subhead, { color: it.descartado ? c.brand : c.textMuted, fontWeight: '600' }]}>
                      {it.descartado ? 'Recuperar' : 'Descartar'}
                    </Text>
                  </Pressable>
                </View>
              );
              if (it.descartado) {
                return (
                  <View key={it.clave} style={st.bloque}>
                    {cabecera}
                    <Section style={{ marginTop: 6, marginHorizontal: 0 }}>
                      <Row
                        title={it.registro.name || 'Sin nombre'}
                        titleStyle={{ color: c.textMuted, textDecorationLine: 'line-through' }}
                        subtitle="Descartado: no se va a guardar"
                        left={<RotateCcw size={18} color={c.textMuted} strokeWidth={2.2} />}
                        onPress={() => alternar(it.clave)}
                      />
                    </Section>
                  </View>
                );
              }
              const faltaFecha = !it.registro.date;
              return (
                <View key={it.clave} style={st.bloque}>
                  {cabecera}
                  <Section
                    style={{ marginTop: 6, marginHorizontal: 0 }}
                    footer={it.avisos.length > 0 ? (
                      <Text style={[ios.footnote, { color: c.warning }]}>{it.avisos.join(' ')}</Text>
                    ) : undefined}
                  >
                    <Row
                      title="Tipo"
                      left={<IconTile color={tile.color}><tile.Icon size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
                      right={(
                        <View style={st.tipoValor}>
                          <Text style={[ios.body, { color: c.textMuted }]}>{MEDICAL_TYPE_LABELS[it.registro.type]}</Text>
                          <ChevronsUpDown size={16} color={c.textMuted} strokeWidth={2.2} />
                        </View>
                      )}
                      onPress={() => setMenuTipo(it.clave)}
                      accessibilityLabel={`Tipo: ${MEDICAL_TYPE_LABELS[it.registro.type]}`}
                    />
                    <CampoFila
                      label="Nombre"
                      value={it.registro.name}
                      onChangeText={(v) => cambiar(it.clave, { name: v })}
                      placeholder="Ej: Influenza equina"
                      alignRight
                    />
                    <DatePicker
                      label={faltaFecha ? 'Fecha (falta)' : 'Fecha'}
                      value={it.registro.date}
                      onChange={(v) => cambiar(it.clave, { date: v })}
                      maxDate={new Date()}
                    />
                    <DatePicker
                      label="Vence"
                      placeholder="Opcional"
                      value={it.registro.next_due ?? ''}
                      onChange={(v) => cambiar(it.clave, { next_due: v || undefined })}
                    />
                    <CampoFila
                      label="Laboratorio"
                      labelWidth={116}
                      value={it.registro.brand ?? ''}
                      onChangeText={(v) => cambiar(it.clave, { brand: v || undefined })}
                      placeholder="Marca o laboratorio"
                      alignRight
                    />
                    <CampoFila
                      label="Lote o serie"
                      labelWidth={116}
                      value={it.registro.batch ?? ''}
                      onChangeText={(v) => cambiar(it.clave, { batch: v || undefined })}
                      placeholder="Opcional"
                      alignRight
                    />
                    <CampoFila
                      label="Notas"
                      value={it.registro.notes ?? ''}
                      onChangeText={(v) => cambiar(it.clave, { notes: v || undefined })}
                      placeholder="Resultado, protocolo…"
                      alignRight
                      multiline
                    />
                  </Section>
                </View>
              );
            })}

            {items.length > 0 ? (
              <>
                <Text style={[ios.footnote, st.nota, { color: error ? c.danger : c.textMuted }]}>
                  {error || (esVetAprobado
                    ? 'Quedan en la libreta firmados por vos, con tu matrícula. La foto queda en los documentos del caballo.'
                    : 'Quedan en la libreta como cargados por vos: no cuentan como firmados por un veterinario. La foto queda en los documentos del caballo.')}
                </Text>
                <View style={st.acciones}>
                  <Button title="Otra foto" kind="gray" onPress={otraFoto} style={{ flex: 1 }} />
                  <Button
                    title={`Guardar${incluidos.length ? ` (${incluidos.length})` : ''}`}
                    onPress={guardar}
                    loading={confirmar.isPending}
                    disabled={!puedeGuardar}
                    style={{ flex: 1 }}
                  />
                </View>
                {incompletos.length > 0 ? (
                  <Text style={[ios.footnote, st.nota, { color: c.warning, marginTop: 8 }]}>
                    Completá la fecha y el nombre de cada registro, o descartalo.
                  </Text>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>

      <ActionSheet
        visible={!!menuTipo}
        onClose={() => setMenuTipo(null)}
        title="Tipo de registro"
        acciones={TIPOS.map((t) => ({
          label: MEDICAL_TYPE_LABELS[t],
          Icon: tileTipo(t, c).Icon,
          onPress: () => { if (itemTipo) cambiar(itemTipo.clave, { type: t }); },
        }))}
      />
    </View>
  );
}

const st = StyleSheet.create({
  nota: { paddingHorizontal: ui.inset + 16, marginTop: 12 },
  leyendo: { alignItems: 'center', paddingTop: 24, paddingHorizontal: 32 },
  fotoGrande: { width: 220, height: 290, borderRadius: 18 },
  resumen: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 8 },
  fotoChica: { width: 56, height: 72, borderRadius: 10 },
  bloque: { marginHorizontal: ui.inset, marginTop: 24 },
  cabecera: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16 },
  punto: { width: 8, height: 8, borderRadius: 4 },
  tipoValor: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  acciones: { flexDirection: 'row', gap: 12, paddingHorizontal: ui.inset, marginTop: 16 },
});
