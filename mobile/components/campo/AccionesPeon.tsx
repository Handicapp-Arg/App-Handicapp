import { useState } from 'react';
import { TextInput, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Camera, PencilLine, TriangleAlert } from 'lucide-react-native';
import { useCreateEvent } from '../../hooks/use-events';
import { useUploadActivityPhoto } from '../../hooks/use-activity-photos';
import { useNotaRutina, hoyISO } from '../../hooks/use-rutina';
import { useTheme } from '../../lib/theme';
import { haptic } from '../../lib/haptics';
import { useToast } from '../Toast';
import { ActionSheet } from '../ActionSheet';
import { BottomSheet } from '../BottomSheet';
import { Button, IconTile, Row, Section, ios } from '../ui';

const RAZONES = ['Está rengo', 'Tiene una herida', 'No comió', 'Otra cosa'];

/**
 * Acciones del peón en la rutina (las que tenía el Modo Peón): avisar "algo
 * raro" (evento `aviso`), dejar la nota del día y sacar una foto de la tarea
 * (la hora la estampa el servidor). Todas a uno o dos toques.
 */
export function AccionesPeon({ horseId, nota }: { horseId: string; nota: string | null }) {
  const { c } = useTheme();
  const toast = useToast();
  const hoy = hoyISO();
  const createEvent = useCreateEvent();
  const uploadPhoto = useUploadActivityPhoto(horseId);
  const guardarNota = useNotaRutina(horseId, hoy);
  const [raroAbierto, setRaroAbierto] = useState(false);
  const [notaAbierta, setNotaAbierta] = useState(false);
  const [texto, setTexto] = useState('');

  const avisar = (razon: string) => {
    haptic.medium();
    createEvent.mutate(
      { type: 'aviso', description: razon, date: hoy, horse_id: horseId },
      {
        onSuccess: () => { haptic.success(); toast.success('Listo, avisamos al encargado'); },
        onError: () => { haptic.error(); toast.error('No se pudo avisar. Probá de nuevo.'); },
      },
    );
  };

  const abrirNota = () => { setTexto(nota ?? ''); setNotaAbierta(true); };

  const guardar = () => {
    const t = texto.trim();
    if (!t) { setNotaAbierta(false); return; }
    setNotaAbierta(false);
    guardarNota.mutate(t, {
      onSuccess: () => { haptic.success(); toast.success('Nota guardada'); setTexto(''); },
      onError: () => { haptic.error(); toast.error('No se pudo guardar. Probá de nuevo.'); },
    });
  };

  const sacarFoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) { toast.error('Necesitamos permiso para usar la cámara'); return; }
    const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (res.canceled || !res.assets?.[0]?.uri) return;
    toast.info('Subiendo foto…');
    try {
      await uploadPhoto.mutateAsync({ uri: res.assets[0].uri, activity_type: 'otro' });
      haptic.success();
      toast.success('Foto guardada con la hora');
    } catch {
      haptic.error();
      toast.error('No se pudo subir la foto. Probá de nuevo.');
    }
  };

  const titulo = { fontSize: 19, lineHeight: 24, fontWeight: '500' as const };

  return (
    <>
      <Section header="Avisar" separatorIndent={64}>
        <Row
          title="Sacar foto de la tarea"
          subtitle={uploadPhoto.isPending ? 'Subiendo…' : 'Se guarda con la hora'}
          left={<IconTile color={c.sys.blue} size={36}><Camera size={20} color="#fff" strokeWidth={2.2} /></IconTile>}
          onPress={sacarFoto}
          disabled={uploadPhoto.isPending}
          minHeight={72}
          titleStyle={titulo}
          chevron
        />
        <Row
          title="Algo raro"
          subtitle="Avisa al encargado"
          left={<IconTile color={c.sys.orange} size={36}><TriangleAlert size={20} color="#fff" strokeWidth={2.2} /></IconTile>}
          onPress={() => setRaroAbierto(true)}
          disabled={createEvent.isPending}
          minHeight={72}
          titleStyle={titulo}
          chevron
        />
        <Row
          title="Nota del día"
          subtitle={nota ? nota : 'Escribí algo para el encargado'}
          left={<IconTile color={c.sys.gray} size={36}><PencilLine size={20} color="#fff" strokeWidth={2.2} /></IconTile>}
          onPress={abrirNota}
          minHeight={72}
          titleStyle={titulo}
          chevron
        />
      </Section>

      <ActionSheet
        visible={raroAbierto}
        onClose={() => setRaroAbierto(false)}
        title="¿Qué pasó?"
        acciones={RAZONES.map((r) => ({ label: r, onPress: () => avisar(r) }))}
      />

      <BottomSheet visible={notaAbierta} onClose={() => setNotaAbierta(false)} title="Nota del día" avoidKeyboard>
        <View style={{ gap: 12 }}>
          <TextInput
            style={[ios.body, st.input, { backgroundColor: c.surfaceAlt, color: c.text }]}
            value={texto}
            onChangeText={setTexto}
            placeholder="Escribí acá…"
            placeholderTextColor={c.textFaint}
            multiline
            autoFocus
            textAlignVertical="top"
            accessibilityLabel="Nota del día"
          />
          <Button title="Guardar" onPress={guardar} loading={guardarNota.isPending} />
        </View>
      </BottomSheet>
    </>
  );
}

const st = StyleSheet.create({
  input: { borderRadius: 16, padding: 14, minHeight: 120, fontSize: 19, lineHeight: 25 },
});
