import { useState, useEffect, useRef } from 'react';
import { Text, ScrollView, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation } from 'expo-router';
import { usePreventRemove } from '@react-navigation/native';
import { ScanText } from 'lucide-react-native';

import {
  useAddMedicalRecord, useCorregirMedicalRecord, useMedicalRecords, formDesdeRegistro,
  usePermisosMedicos, type CreateMedicalRecordDto,
} from '../../../../hooks/use-medical';
import { useAuth } from '../../../../lib/auth';
import { parcheDeCorreccion, soloCamposDelTipo } from '../../../../../packages/shared/src/auditoria-medica';
import { useHorse } from '../../../../hooks/use-horses';
import { useLibretaFotoDisponible } from '../../../../hooks/use-libreta-foto';
import { Routes, nav } from '../../../../lib/routes';
import { todayISO } from '../../../../hooks/use-routines';
import { FormularioSanitario, registroNuevoSucio } from '../../../../components/sanidad/FormularioSanitario';
import { tipoMedicoDeParam } from '../../../../components/sanidad/tipos';
import { ScreenHeader, HeaderButton } from '../../../../components/ScreenHeader';
import { useToast } from '../../../../components/Toast';
import { haptic } from '../../../../lib/haptics';
import { useTheme } from '../../../../lib/theme';
import { IconTile, Row, Section, ios } from '../../../../components/ui';
import { mensajeDelServidor } from '../../../../lib/errores';

export default function SanidadNuevoScreen() {
  const params = useLocalSearchParams<{ id: string; type?: string; name?: string; editar?: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  // Corregir: ?editar=<id del registro> abre esta misma pantalla ya completada.
  const editarId = typeof params.editar === 'string' && params.editar ? params.editar : null;
  // Prefill opcional ("Certificar" desde la libreta pasa type=sanidad&name=...).
  const initialType = tipoMedicoDeParam(params.type);
  const initialName = typeof params.name === 'string' ? params.name : '';

  const router = useRouter();
  const navigation = useNavigation();
  const { c } = useTheme();
  const toast = useToast();

  const { data: horse } = useHorse(id);
  const fotoDisponible = useLibretaFotoDisponible();
  const addMedical = useAddMedicalRecord(id);
  const corregir = useCorregirMedicalRecord(id);
  const { data: records } = useMedicalRecords(id);
  const original = editarId ? records?.find((r) => r.id === editarId && !r.voided_at) ?? null : null;
  const today = todayISO();

  const [form, setForm] = useState<CreateMedicalRecordDto>(() => (
    original ? formDesdeRegistro(original) : { type: initialType, name: initialName, date: today }
  ));
  // Si los registros llegan después de montar, se completa una sola vez.
  const completado = useRef(!!original);
  useEffect(() => {
    if (!original || completado.current) return;
    completado.current = true;
    setForm(formDesdeRegistro(original));
  }, [original]);
  const guardando = addMedical.isPending || corregir.isPending;
  const [error, setError] = useState('');
  // Al guardar con éxito salimos con back: el guardia de descarte no debe interceptar.
  const guardado = useRef(false);

  // Quien no puede cargar (o corregir ese registro) y llegó por un enlace vuelve a Sanidad.
  const { user } = useAuth();
  const permisos = usePermisosMedicos(user, horse);
  const registroAEditar = editarId ? records?.find((r) => r.id === editarId) ?? null : null;
  const sinPermiso = permisos.listo && (editarId
    ? !!registroAEditar && !permisos.puedeModificar(registroAEditar)
    : !permisos.puedeCargar);
  useEffect(() => {
    if (!sinPermiso) return;
    guardado.current = true;
    router.replace(Routes.caballoSanidad(id) as never);
  }, [sinPermiso, id, router]);

  const isDirty = original
    ? Object.keys(parcheDeCorreccion(original, soloCamposDelTipo({ ...form }))).length > 0
    : registroNuevoSucio(form, initialName);
  const canSubmit = !!form.name.trim() && !guardando && (!editarId || (!!original && isDirty));

  // `usePreventRemove` frena también el gesto nativo (deslizar la hoja).
  usePreventRemove(isDirty, ({ data }) => {
    if (guardado.current) { navigation.dispatch(data.action); return; }
    Alert.alert(original ? '¿Descartar la corrección?' : '¿Descartar el registro?', 'Vas a perder lo que escribiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const handleSubmit = async () => {
    if (!form.name.trim()) { setError('Escribí el nombre o producto.'); haptic.error(); return; }
    setError('');
    try {
      if (original) await corregir.mutateAsync({ original, form });
      else await addMedical.mutateAsync(form);
      haptic.success();
      toast.success(original ? 'Registro corregido' : 'Registro agregado');
      guardado.current = true;
      router.back();
    } catch (err) {
      haptic.error();
      setError(mensajeDelServidor(err, 'No se pudo guardar el registro. Probá de nuevo.'));
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{ paddingBottom: 48 }}
      showsVerticalScrollIndicator={false}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
    >
      <ScreenHeader
        title={editarId ? 'Corregir registro' : 'Nuevo registro sanitario'}
        subtitle={horse?.name}
        right={<HeaderButton label={guardando ? 'Guardando…' : 'Guardar'} onPress={handleSubmit} disabled={!canSubmit} />}
      />

      {fotoDisponible && !editarId ? (
        <Section footer="La app lee la foto y vos revisás cada registro antes de guardarlo.">
          <Row
            title="Cargar desde foto"
            tinted
            left={<IconTile color={c.sys.blue}><ScanText size={17} color="#fff" strokeWidth={2.3} /></IconTile>}
            chevron
            onPress={() => { haptic.light(); nav.replace(router, Routes.caballoSanidadFoto(id)); }}
          />
        </Section>
      ) : null}

      <FormularioSanitario
        form={form}
        setForm={setForm}
        pieNotas={error
          ? <Text style={[ios.footnote, { color: c.danger }]}>{error}</Text>
          : original ? 'La corrección queda en el historial.' : undefined}
      />

    </ScrollView>
  );
}
