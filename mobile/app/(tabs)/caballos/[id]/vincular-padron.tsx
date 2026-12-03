import { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, Platform, ActionSheetIOS } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, CheckCircle2, Camera } from 'lucide-react-native';

import { useSubmitClaim, useUploadClaimDocument, type HorseRecord } from '../../../../hooks/use-horse-records';
import { useHorse } from '../../../../hooks/use-horses';
import { ScreenHeader } from '../../../../components/ScreenHeader';
import { CampoFila } from '../../../../components/caballo/CampoFila';
import { Button, IconTile, Row, Section, ios, ui } from '../../../../components/ui';
import { usePieConBarra } from '../../../../lib/barra';
import { AppImage } from '../../../../components/AppImage';
import { EmptyState } from '../../../../components/EmptyState';
import { haptic } from '../../../../lib/haptics';
import { Routes, nav } from '../../../../lib/routes';
import { useTheme } from '../../../../lib/theme';

const SEX_LABEL: Record<string, string> = { macho: 'Macho', hembra: 'Hembra', castrado: 'Castrado' };

const SOURCE_LABELS: Record<string, string> = {
  studbook_ar: 'Stud Book AR',
  sra: 'SRA',
  aqha: 'AQHA',
  allbreed: 'AllBreed',
  pedigreequery: 'PedigreeQuery',
  manual: 'Manual',
};

export default function VincularPadronScreen() {
  const params = useLocalSearchParams<{ id: string; matches?: string; microchip?: string; birthDate?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const microchip = Array.isArray(params.microchip) ? params.microchip[0] : (params.microchip ?? '');
  const birthDate = Array.isArray(params.birthDate) ? params.birthDate[0] : (params.birthDate ?? '');
  const matchesParam = Array.isArray(params.matches) ? params.matches[0] : params.matches;

  const router = useRouter();
  const pie = usePieConBarra();
  const { c } = useTheme();
  const { data: horse } = useHorse(id);
  const submitClaim = useSubmitClaim();
  const uploadDoc = useUploadClaimDocument();

  const matches: HorseRecord[] = useMemo(() => {
    if (!matchesParam) return [];
    try {
      return JSON.parse(matchesParam) as HorseRecord[];
    } catch {
      return [];
    }
  }, [matchesParam]);

  // Una sola pantalla en vez de la escalera lista → formulario → listo: elegir
  // el registro, adjuntar y enviar son un mismo trámite y se ven de una.
  const [enviado, setEnviado] = useState(false);
  const [elegido, setElegido] = useState<HorseRecord | null>(null);
  const [docUri, setDocUri] = useState<string | null>(null);
  const [registro, setRegistro] = useState('');
  const [error, setError] = useState('');

  const pickDoc = async (source: 'camera' | 'gallery') => {
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') return;
      const result = await ImagePicker.launchCameraAsync({ quality: 0.9, allowsEditing: false });
      if (!result.canceled) setDocUri(result.assets[0].uri);
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') return;
      const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.9, allowsEditing: false });
      if (!result.canceled) setDocUri(result.assets[0].uri);
    }
  };

  const handlePickDoc = () => {
    haptic.light();
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Cancelar', 'Tomar foto', 'Elegir de galería'], cancelButtonIndex: 0, tintColor: c.brand },
        (i) => { if (i === 1) pickDoc('camera'); else if (i === 2) pickDoc('gallery'); },
      );
    } else {
      Alert.alert('Certificado', '¿Cómo querés adjuntarlo?', [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Tomar foto', onPress: () => pickDoc('camera') },
        { text: 'Elegir de galería', onPress: () => pickDoc('gallery') },
      ]);
    }
  };

  const elegir = (record: HorseRecord) => {
    haptic.selection();
    setError('');
    // Volver a tocar el elegido lo suelta: no hace falta un botón de deshacer.
    setElegido((prev) => (prev?.id === record.id ? null : record));
  };

  const enviar = async () => {
    if (!elegido) {
      setError('Elegí primero cuál de los registros es tu caballo.');
      return;
    }
    if (!docUri && !registro.trim()) {
      setError('Subí el certificado o ingresá el número de registro para continuar.');
      return;
    }
    setError('');
    try {
      let document_url: string | undefined;
      let document_public_id: string | undefined;
      if (docUri) {
        const uploaded = await uploadDoc.mutateAsync(docUri);
        document_url = uploaded.url;
        document_public_id = uploaded.public_id;
      }
      await submitClaim.mutateAsync({
        horse_record_id: elegido.id,
        horse_id: id,
        microchip: microchip || undefined,
        claimed_birth_date: birthDate || undefined,
        registration_number: registro.trim() || undefined,
        document_url,
        document_public_id,
      });
      haptic.success();
      setEnviado(true);
    } catch {
      haptic.error();
      setError('No se pudo enviar el reclamo. Intentá de nuevo.');
    }
  };

  const ocupado = uploadDoc.isPending || submitClaim.isPending;
  const irAlCaballo = () => { haptic.light(); nav.replace(router, Routes.caballo(id)); };

  if (enviado) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ paddingBottom: pie }}>
        <ScreenHeader title="Vincular al padrón" />
        <View style={st.listo}>
          <CheckCircle2 size={56} color={c.brand} strokeWidth={1.9} />
          <Text style={[ios.title2, { color: c.text, marginTop: 12 }]}>Reclamo enviado</Text>
          <Text style={[ios.body, { color: c.textMuted, textAlign: 'center' }]}>
            Revisamos la documentación y te avisamos cuando {horse?.name ?? 'tu caballo'} quede vinculado al registro oficial.
          </Text>
          <Button title="Listo" onPress={irAlCaballo} style={{ alignSelf: 'stretch', marginTop: 20 }} />
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader title="Vincular al padrón" />
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: pie }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        keyboardDismissMode="interactive"
      >
        <Text style={[ios.subhead, { color: c.textMuted, paddingHorizontal: 20, paddingTop: 8 }]}>
          Si {horse?.name ?? 'tu caballo'} está inscripto, vinculalo y traés su pedigrí, su fecha y su número oficial.
        </Text>

        {matches.length === 0 ? (
          <View style={{ paddingHorizontal: ui.inset, paddingTop: 24 }}>
            <EmptyState
              icon="search-outline"
              title="Sin coincidencias"
              message="No encontramos ejemplares parecidos en el padrón oficial. Puede estar con otro nombre o sin inscribir."
            />
          </View>
        ) : (
          <>
            <Section header={`Coincidencias con "${horse?.name ?? 'tu caballo'}"`} footer="Tocá el registro que es tu caballo.">
              {matches.map((r) => {
                const on = elegido?.id === r.id;
                const fuente = SOURCE_LABELS[r.registration_source as string] ?? r.registration_source;
                const vitales = [
                  r.birth_year != null ? String(r.birth_year) : null,
                  r.sex ? SEX_LABEL[r.sex] : null,
                  on && r.sire_name ? `Padre ${r.sire_name}` : null,
                  fuente,
                  r.ownership_status === 'pending_claim' ? 'reclamo pendiente' : null,
                ].filter(Boolean).join(' · ');
                return (
                  <Row
                    key={r.id}
                    title={r.name}
                    subtitle={vitales || undefined}
                    titleStyle={on ? { fontWeight: '600' } : undefined}
                    right={on ? <Check size={20} color={c.brand} strokeWidth={2.6} /> : undefined}
                    onPress={() => elegir(r)}
                    accessibilityLabel={`Elegir el registro de ${r.name}`}
                  />
                );
              })}
            </Section>

            {/* La prueba solo se pide cuando ya hay un registro elegido. */}
            {elegido ? (
              <Section header="Prueba" footer="Subí el certificado o escribí el número de registro." separatorIndent={58}>
                <Row
                  title={docUri ? 'Certificado adjunto' : 'Subir el certificado'}
                  subtitle={docUri ? 'Tocá para cambiarlo' : 'Acelera la verificación'}
                  tinted={!docUri}
                  left={docUri
                    ? <AppImage source={{ uri: docUri }} style={st.mini} />
                    : <IconTile color={c.sys.blue}><Camera size={17} color="#fff" strokeWidth={2.2} /></IconTile>}
                  right={docUri ? <Check size={20} color={c.brand} strokeWidth={2.6} /> : undefined}
                  chevron={!docUri}
                  onPress={handlePickDoc}
                />
                <CampoFila
                  label="Registro"
                  value={registro}
                  onChange={setRegistro}
                  placeholder="Número"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={enviar}
                />
              </Section>
            ) : null}
          </>
        )}

        {error ? <Text style={[ios.footnote, { color: c.danger, paddingHorizontal: 36, marginTop: 12 }]}>{error}</Text> : null}

        <View style={{ paddingHorizontal: ui.inset, marginTop: 28, gap: 10 }}>
          {matches.length > 0 ? (
            <>
              <Button title="Vincular este registro" onPress={enviar} loading={ocupado} disabled={!elegido} />
              <Text style={[ios.footnote, { color: c.textMuted, textAlign: 'center' }]}>
                Lo revisa un administrador antes de quedar firme.
              </Text>
            </>
          ) : null}
          <Button title="Omitir por ahora" kind="gray" onPress={irAlCaballo} accessibilityLabel="Omitir la vinculación por ahora" />
        </View>
      </ScrollView>
    </View>
  );
}

const st = StyleSheet.create({
  listo: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 64, gap: 8 },
  mini: { width: 30, height: 30, borderRadius: 8 },
});
