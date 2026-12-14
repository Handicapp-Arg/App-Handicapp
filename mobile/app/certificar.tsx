import { useEffect, useMemo, useRef, useState } from 'react';
import { SoloParaRol } from '../components/SoloParaRol';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { ScanText } from 'lucide-react-native';

import { SheetHeader, Section, Row, IconTile, ios } from '../components/ui';
import { SelectorCaballo, SinCaballos } from '../components/SelectorCaballo';
import { FotoCaballo } from '../components/campo/piezas';
import { FormularioSanitario, registroNuevoSucio } from '../components/sanidad/FormularioSanitario';
import { tipoMedicoDeParam } from '../components/sanidad/tipos';
import { Avatar } from '../components/Avatar';
import { useToast } from '../components/Toast';
import { useAddMedicalRecord, usePermisosMedicos, MEDICAL_TYPE_LABELS, type CreateMedicalRecordDto } from '../hooks/use-medical';
import { mensajeDelServidor } from '../lib/errores';
import { useHorses } from '../hooks/use-horses';
import { useLibretaFotoDisponible } from '../hooks/use-libreta-foto';
import { Routes } from '../lib/routes';
import { cerrarHojaYAbrir } from '../lib/hojas';
import { todayISO } from '../hooks/use-routines';
import { useAuth } from '../lib/auth';
import { haptic } from '../lib/haptics';
import { useTheme } from '../lib/theme';

/**
 * Hoja "Certificar" del veterinario (el "+" de su barra). Mismo formulario
 * (`FormularioSanitario`), endpoint (`POST /horses/:id/medical` vía
 * `useAddMedicalRecord`) y permisos (`usePermisosMedicos`) que
 * `caballos/[id]/sanidad-nuevo`; solo agrega el paso previo de elegir el
 * caballo y la firma. Acepta `horse_id` para venir con el caballo ya elegido.
 */
function CertificarPantalla() {
  const params = useLocalSearchParams<{ horse_id?: string; type?: string; name?: string }>();
  const horseParam = Array.isArray(params.horse_id) ? params.horse_id[0] : params.horse_id;
  const initialType = tipoMedicoDeParam(params.type);
  const initialName = typeof params.name === 'string' ? params.name : '';

  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
  const { data: horses, isLoading: cargandoCaballos } = useHorses();
  const fotoDisponible = useLibretaFotoDisponible();

  const [horseId, setHorseId] = useState<string>(horseParam ?? '');
  const addMedical = useAddMedicalRecord(horseId);
  const [form, setForm] = useState<CreateMedicalRecordDto>({ type: initialType, name: initialName, date: todayISO() });
  const [error, setError] = useState('');
  const guardado = useRef(false);

  // Si no vino caballo y hay uno solo, queda elegido.
  useEffect(() => {
    if (!horseId && horses?.length === 1) setHorseId(horses[0].id);
  }, [horses, horseId]);

  const horse = useMemo(() => horses?.find((h) => h.id === horseId), [horses, horseId]);
  // Permiso por caballo: la misma regla que la ficha (manda el servidor si la trae).
  const permisos = usePermisosMedicos(user, horse);
  const sinPermiso = !!horse && permisos.listo && !permisos.puedeCargar;
  const isDirty = registroNuevoSucio(form, initialName);
  const canSubmit = !!horseId && !sinPermiso && !!form.name.trim();

  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja o
  // volver con el borde): la pantalla rebota y aparece la pregunta.
  usePreventRemove(isDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert('¿Descartar el registro?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const handleSubmit = async () => {
    if (addMedical.isPending) return;
    if (!horseId) { setError('Elegí el caballo.'); haptic.error(); return; }
    if (sinPermiso) { setError(`No podés cargar en la libreta de ${horse?.name ?? 'este caballo'}.`); haptic.error(); return; }
    if (!form.name.trim()) { setError('Escribí el nombre o producto.'); haptic.error(); return; }
    setError('');
    try {
      await addMedical.mutateAsync({ ...form, name: form.name.trim() });
      haptic.success();
      toast.success(horse ? `Cargado en la libreta de ${horse.name}` : 'Registro agregado');
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudo guardar el registro. Probá de nuevo.'));
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <SheetHeader
        title="Certificar"
        onCancel={() => router.back()}
        onDone={handleSubmit}
        doneDisabled={!canSubmit}
        saving={addMedical.isPending}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 40 }}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {/* Caballo elegido */}
        <View style={s.caballo}>
          <FotoCaballo uri={horse?.image_url} nombre={horse?.name} size={52} />
          <View style={{ flex: 1 }}>
            <Text style={[ios.title2, { color: c.text }]} numberOfLines={1}>
              {horse ? `${MEDICAL_TYPE_LABELS[form.type]} de ${horse.name}` : 'Elegí el caballo'}
            </Text>
            <Text style={[ios.subhead, { color: c.textMuted }]} numberOfLines={1}>
              {horse ? 'Evento sanitario' : 'Tocá su foto abajo'}
            </Text>
          </View>
        </View>

        {/* Fila de fotos para elegir el caballo */}
        {(horses?.length ?? 0) > 1 || !horse ? (
          cargandoCaballos ? (
            <Text style={[ios.subhead, s.aviso, { color: c.textMuted }]}>Cargando caballos…</Text>
          ) : (horses ?? []).length === 0 ? (
            <View style={s.fotos}><SinCaballos /></View>
          ) : (
            <View style={s.fotos}>
              <SelectorCaballo caballos={horses ?? []} elegido={horseId} onElegir={(id) => { setHorseId(id); setError(''); }} size={56} />
            </View>
          )
        ) : null}

        {fotoDisponible && horse ? (
          <Section>
            <Row
              title="Cargar desde foto"
              subtitle="Libreta, certificado o análisis de AIE"
              tinted
              left={<IconTile color={c.sys.blue}><ScanText size={17} color="#FFFFFF" strokeWidth={2.4} /></IconTile>}
              chevron
              onPress={() => {
                haptic.light();
                guardado.current = true;
                // La hoja se cierra y la revisión se abre en la ficha del caballo.
                cerrarHojaYAbrir(navigation as never, router, Routes.caballoSanidadFoto(horse.id));
              }}
            />
          </Section>
        ) : null}

        <FormularioSanitario
          form={form}
          setForm={setForm}
          pieNotas={!user && error ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text> : undefined}
        />

        {user ? (
          <Section
            header="Firma"
            footer={error
              ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
              : sinPermiso ? `No podés cargar en la libreta de ${horse?.name}.`
              : horse ? `Queda en la libreta sanitaria de ${horse.name}.` : undefined}
          >
            <Row
              title={user.name}
              subtitle="Lo cargás como veterinario"
              left={<Avatar name={user.name} avatarColor={(user as { avatar_color?: string | null }).avatar_color} size={36} />}
            />
          </Section>
        ) : null}
      </ScrollView>

    </View>
  );
}

const s = StyleSheet.create({
  caballo: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 4 },
  fotos: { paddingTop: 12 },
  aviso: { paddingHorizontal: 20, paddingTop: 16 },
});

/** Solo para el veterinario: por un enlace, otro rol vuelve a su pestaña inicial. */
export default function Certificar() {
  return <SoloParaRol roles={['veterinario']}><CertificarPantalla /></SoloParaRol>;
}
