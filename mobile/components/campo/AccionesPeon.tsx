import { useState } from 'react';
import { Text, TextInput, StyleSheet, View } from 'react-native';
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
import { PressableScale } from '../PressableScale';
import { Button, ios, ui } from '../ui';

const RAZONES = ['Está rengo', 'Tiene una herida', 'No comió'];
/** La última opción no se manda tal cual: abre la hoja para escribir qué pasó. */
const OTRA_COSA = 'Otra cosa';

/**
 * Acciones del peón en la rutina (las que tenía el Modo Peón): avisar "algo
 * raro" (evento `aviso`), dejar la nota del día y sacar una foto de la tarea
 * (la hora la estampa el servidor). Todas a uno o dos toques, como tres botones
 * grandes en fila.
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
  const [otraAbierta, setOtraAbierta] = useState(false);
  const [otraTexto, setOtraTexto] = useState('');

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

  const abrirOtra = () => { setOtraTexto(''); setOtraAbierta(true); };

  const avisarOtra = () => {
    const t = otraTexto.trim();
    if (!t) return;
    setOtraAbierta(false);
    avisar(t);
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

  const botones = [
    { key: 'raro', label: 'Algo raro', ayuda: 'Avisa al encargado', Icon: TriangleAlert, onPress: () => setRaroAbierto(true), ocupado: createEvent.isPending, color: c.warning },
    { key: 'foto', label: uploadPhoto.isPending ? 'Subiendo…' : 'Foto', ayuda: 'Se guarda con la hora', Icon: Camera, onPress: sacarFoto, ocupado: uploadPhoto.isPending, color: c.text },
    { key: 'nota', label: 'Nota', ayuda: nota ? `Nota de hoy: ${nota}` : 'Escribí algo para el encargado', Icon: PencilLine, onPress: abrirNota, ocupado: guardarNota.isPending, color: c.text },
  ];

  return (
    <>
      {/* Tres botones grandes, uno al lado del otro: se tocan con guantes. */}
      <View style={st.botones}>
        {botones.map((b) => (
          <PressableScale
            key={b.key}
            scaleTo={0.96}
            onPress={() => { haptic.light(); b.onPress(); }}
            disabled={b.ocupado}
            accessibilityRole="button"
            accessibilityLabel={`${b.label}. ${b.ayuda}`}
            accessibilityState={{ disabled: b.ocupado, busy: b.ocupado }}
            style={[st.boton, { backgroundColor: c.surface, opacity: b.ocupado ? 0.55 : 1 }]}
          >
            <b.Icon size={30} color={b.color} strokeWidth={2.2} />
            <Text style={[st.botonTexto, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>{b.label}</Text>
          </PressableScale>
        ))}
      </View>
      {nota ? (
        <Text style={[ios.subhead, st.nota, { color: c.textMuted }]} numberOfLines={2}>Nota: {nota}</Text>
      ) : null}

      <ActionSheet
        visible={raroAbierto}
        onClose={() => setRaroAbierto(false)}
        title="¿Qué pasó?"
        acciones={[
          ...RAZONES.map((r) => ({ label: r, onPress: () => avisar(r) })),
          { label: OTRA_COSA, onPress: abrirOtra },
        ]}
      />

      <BottomSheet visible={otraAbierta} onClose={() => setOtraAbierta(false)} title="¿Qué pasó?" avoidKeyboard>
        <View style={{ gap: 12 }}>
          <TextInput
            style={[ios.body, st.input, { backgroundColor: c.surfaceAlt, color: c.text }]}
            value={otraTexto}
            onChangeText={setOtraTexto}
            placeholder="Contale al encargado qué viste…"
            placeholderTextColor={c.textFaint}
            multiline
            autoFocus
            textAlignVertical="top"
            accessibilityLabel="Qué pasó"
          />
          <Button title="Avisar" onPress={avisarOtra} disabled={!otraTexto.trim()} loading={createEvent.isPending} />
        </View>
      </BottomSheet>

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
  botones: { flexDirection: 'row', gap: 10, paddingHorizontal: ui.inset, marginTop: 20 },
  boton: { flex: 1, height: 104, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 6 },
  botonTexto: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.4 },
  nota: { paddingHorizontal: 20, marginTop: 10 },
  input: { borderRadius: 16, padding: 14, minHeight: 120, fontSize: 19, lineHeight: 25 },
});
